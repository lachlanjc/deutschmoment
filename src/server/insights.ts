import { createServerFn } from '@tanstack/react-start'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../db'
import { entries, mistakes, words } from '../db/schema'
import type { MicroDrillSession } from '../lib/drill'
import {
  computeActivityStrip,
  computeCategoryTrends,
  computeStreaks,
  type ActivityDay,
  type StreakStats,
  type WeeklyCategoryBucket,
} from '../lib/insights'
import {
  MISTAKE_CATEGORIES,
  normalizeMistakeCategory,
  type MistakeCategory,
} from '../lib/mistakes'
import { getLocalDateString } from '../lib/recorder'
import { generateMicroDrillWithAi } from './ai'
import { requireUser } from './auth'
import { toWordItem, type WordItem } from './word-helpers'

export interface InsightsData {
  todayDate: string
  streaks: StreakStats
  totalEntries: number
  totalSecondsSpoken: number
  activityStrip: ActivityDay[]
  weeklyTrends: WeeklyCategoryBucket[]
  categoryTotals: Array<{
    category: MistakeCategory
    count: number
    examples: Array<{
      id: string
      entryId: string
      date: string
      original: string
      correction: string
      explanation: string
    }>
  }>
  topWords: WordItem[]
}

const InsightsInputSchema = z.object({
  todayDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
})

export const getInsightsFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => InsightsInputSchema.parse(input ?? {}))
  .handler(async ({ data }): Promise<InsightsData> => {
    const user = await requireUser()
    const db = await getDb()
    const todayDate = data.todayDate ?? getLocalDateString()

    const entryRows = await db
      .select({
        id: entries.id,
        date: entries.date,
        durationSeconds: entries.durationSeconds,
        createdAt: entries.createdAt,
      })
      .from(entries)
      .where(eq(entries.userEmail, user.email))
      .orderBy(desc(entries.createdAt))

    const entryDateMap = new Map<string, { date: string; createdAt: number }>()
    let totalSecondsSpoken = 0
    for (const row of entryRows) {
      entryDateMap.set(row.id, { date: row.date, createdAt: row.createdAt })
      totalSecondsSpoken += row.durationSeconds
    }

    const entryDates = entryRows.map((e) => e.date)
    const streaks = computeStreaks(entryDates, todayDate)
    const activityStrip = computeActivityStrip(entryDates, todayDate, 28)

    const mistakeRows = await db
      .select()
      .from(mistakes)
      .where(eq(mistakes.userEmail, user.email))

    const mistakesWithDate = mistakeRows
      .map((m) => {
        const meta = entryDateMap.get(m.entryId)
        if (!meta) return null
        return {
          row: m,
          category: normalizeMistakeCategory(m.category),
          date: meta.date,
          createdAt: meta.createdAt,
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)

    mistakesWithDate.sort((a, b) => b.createdAt - a.createdAt)

    const weeklyTrends = computeCategoryTrends(
      mistakesWithDate.map((m) => ({ category: m.category, date: m.date })),
      todayDate,
      6,
    )

    const grouped = new Map<
      MistakeCategory,
      Array<{
        id: string
        entryId: string
        date: string
        original: string
        correction: string
        explanation: string
      }>
    >()
    for (const cat of MISTAKE_CATEGORIES) {
      grouped.set(cat, [])
    }
    for (const m of mistakesWithDate) {
      const list = grouped.get(m.category) ?? []
      list.push({
        id: m.row.id,
        entryId: m.row.entryId,
        date: m.date,
        original: m.row.original,
        correction: m.row.correction,
        explanation: m.row.explanation,
      })
      grouped.set(m.category, list)
    }

    const categoryTotals = MISTAKE_CATEGORIES.map((category) => {
      const items = grouped.get(category) ?? []
      return {
        category,
        count: items.length,
        examples: items.slice(0, 3),
      }
    }).sort((a, b) => b.count - a.count)

    const topWordRows = await db
      .select()
      .from(words)
      .where(eq(words.userEmail, user.email))
      .orderBy(desc(words.lookupCount))
      .limit(12)

    return {
      todayDate,
      streaks,
      totalEntries: entryRows.length,
      totalSecondsSpoken,
      activityStrip,
      weeklyTrends,
      categoryTotals,
      topWords: topWordRows.map(toWordItem),
    }
  })

const GenerateDrillSchema = z.object({
  category: z.enum(MISTAKE_CATEGORIES).optional(),
})

export const generateMicroDrillFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => GenerateDrillSchema.parse(input ?? {}))
  .handler(async ({ data }): Promise<MicroDrillSession> => {
    const user = await requireUser()
    const db = await getDb()

    const [entryRows, mistakeRows] = await Promise.all([
      db
        .select({ id: entries.id, createdAt: entries.createdAt })
        .from(entries)
        .where(eq(entries.userEmail, user.email)),
      db.select().from(mistakes).where(eq(mistakes.userEmail, user.email)),
    ])

    if (mistakeRows.length === 0) {
      throw new Error(
        'Record and analyze at least one entry with corrections before starting a drill.',
      )
    }

    const entryCreatedAt = new Map(entryRows.map((e) => [e.id, e.createdAt]))
    const byCategory = new Map<
      MistakeCategory,
      Array<{
        original: string
        correction: string
        explanation: string
        createdAt: number
      }>
    >()

    for (const row of mistakeRows) {
      const cat = normalizeMistakeCategory(row.category)
      const list = byCategory.get(cat) ?? []
      list.push({
        original: row.original,
        correction: row.correction,
        explanation: row.explanation,
        createdAt: entryCreatedAt.get(row.entryId) ?? 0,
      })
      byCategory.set(cat, list)
    }

    let targetCategory: MistakeCategory | null =
      data.category && (byCategory.get(data.category)?.length ?? 0) > 0
        ? data.category
        : null

    if (!targetCategory) {
      let bestCount = 0
      for (const cat of MISTAKE_CATEGORIES) {
        const count = byCategory.get(cat)?.length ?? 0
        if (count > bestCount) {
          bestCount = count
          targetCategory = cat
        }
      }
    }

    if (!targetCategory) {
      throw new Error(
        'Record and analyze at least one entry with corrections before starting a drill.',
      )
    }

    const examples = (byCategory.get(targetCategory) ?? [])
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 12)
      .map(({ original, correction, explanation }) => ({
        original,
        correction,
        explanation,
      }))

    const items = await generateMicroDrillWithAi(targetCategory, examples)
    return {
      category: targetCategory,
      items,
    }
  })
