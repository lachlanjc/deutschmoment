import { createServerFn } from '@tanstack/react-start'
import { and, asc, desc, eq, inArray, lte, notInArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../db'
import {
  entries,
  mistakes,
  words,
  type EntryRow,
  type MistakeRow,
  type WordRow,
} from '../db/schema'
import { buildLookupCandidates, findCachedWordMatch } from '../lib/dictionary-match'
import type { MicroDrillSession } from '../lib/drill'
import { resolveMistakeSpan } from '../lib/highlight'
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
import { scheduleReview } from '../lib/srs'
import {
  analyzeTranscript,
  generateMicroDrillWithAi,
  lookupWordWithAi,
  transcribeAudio,
} from './ai'
import { requireUser } from './auth'
import { deleteAudioObject, getAudioObject } from './r2'

export interface ClientMistake {
  id: string
  entryId: string
  category: MistakeCategory
  original: string
  correction: string
  explanation: string
  sentenceIndex: number
  startOffset: number
  endOffset: number
}

export interface ClientEntry {
  id: string
  date: string
  audioKey: string
  audioMimeType: string
  status: EntryRow['status']
  transcript: string | null
  correctedText: string | null
  durationSeconds: number
  createdAt: number
  mistakes: ClientMistake[]
}

export interface JournalEntrySummary {
  id: string
  date: string
  status: EntryRow['status']
  durationSeconds: number
  createdAt: number
  mistakeCount: number
  snippet: string
}

export interface WordItem {
  id: string
  lemma: string
  german: string
  english: string
  partOfSpeech: string
  gender: string | null
  plural: string | null
  verbForms: string | null
  example: string | null
  sourceEntryId: string | null
  lookupCount: number
  dueAt: number
  interval: number
  ease: number
  repetitions: number
}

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

function toClientMistake(row: MistakeRow): ClientMistake {
  return {
    id: row.id,
    entryId: row.entryId,
    category: normalizeMistakeCategory(row.category),
    original: row.original,
    correction: row.correction,
    explanation: row.explanation,
    sentenceIndex: row.sentenceIndex,
    startOffset: row.startOffset,
    endOffset: row.endOffset,
  }
}

function toClientEntry(
  row: EntryRow,
  entryMistakes: MistakeRow[],
): ClientEntry {
  return {
    id: row.id,
    date: row.date,
    audioKey: row.audioKey,
    audioMimeType: row.audioMimeType,
    status: row.status,
    transcript: row.transcript,
    correctedText: row.correctedText,
    durationSeconds: row.durationSeconds,
    createdAt: row.createdAt,
    mistakes: entryMistakes.map(toClientMistake),
  }
}

function toWordItem(row: WordRow): WordItem {
  return {
    id: row.id,
    lemma: row.lemma,
    german: row.german,
    english: row.english,
    partOfSpeech: row.partOfSpeech,
    gender: row.gender,
    plural: row.plural,
    verbForms: row.verbForms,
    example: row.example,
    sourceEntryId: row.sourceEntryId,
    lookupCount: row.lookupCount,
    dueAt: row.dueAt,
    interval: row.interval,
    ease: row.ease,
    repetitions: row.repetitions,
  }
}

async function getSavedWordTerms(userEmail: string): Promise<string[]> {
  const db = await getDb()
  const rows = await db
    .select({ lemma: words.lemma, german: words.german })
    .from(words)
    .where(eq(words.userEmail, userEmail))

  const terms = new Set<string>()
  for (const row of rows) {
    terms.add(row.lemma.toLowerCase())
    terms.add(row.german.toLowerCase())
    const bare = row.german
      .replace(/^(der|die|das)\s+/i, '')
      .trim()
      .toLowerCase()
    if (bare) terms.add(bare)
  }
  return Array.from(terms)
}

async function upsertWordRecord(
  userEmail: string,
  lookup: Awaited<ReturnType<typeof lookupWordWithAi>>,
  sourceEntryId?: string | null,
): Promise<{ word: WordItem; isNew: boolean }> {
  const db = await getDb()
  const existing = await db
    .select()
    .from(words)
    .where(and(eq(words.userEmail, userEmail), eq(words.lemma, lookup.lemma)))
    .limit(1)

  if (existing.length > 0) {
    const current = existing[0]
    const nextLookupCount = current.lookupCount + 1
    const nextSourceEntryId = current.sourceEntryId ?? sourceEntryId ?? null

    await db
      .update(words)
      .set({
        lookupCount: nextLookupCount,
        german: lookup.german,
        english: lookup.english,
        partOfSpeech: lookup.partOfSpeech,
        gender: lookup.gender ?? current.gender,
        plural: lookup.plural ?? current.plural,
        verbForms: lookup.verbForms ?? current.verbForms,
        example: lookup.example || current.example,
        sourceEntryId: nextSourceEntryId,
      })
      .where(and(eq(words.id, current.id), eq(words.userEmail, userEmail)))

    return {
      isNew: false,
      word: toWordItem({
        ...current,
        lookupCount: nextLookupCount,
        german: lookup.german,
        english: lookup.english,
        partOfSpeech: lookup.partOfSpeech,
        gender: lookup.gender ?? current.gender,
        plural: lookup.plural ?? current.plural,
        verbForms: lookup.verbForms ?? current.verbForms,
        example: lookup.example || current.example,
        sourceEntryId: nextSourceEntryId,
      }),
    }
  }

  const now = Date.now()
  const newWord: WordRow = {
    id: crypto.randomUUID(),
    userEmail,
    lemma: lookup.lemma,
    german: lookup.german,
    english: lookup.english,
    partOfSpeech: lookup.partOfSpeech,
    gender: lookup.gender,
    plural: lookup.plural,
    verbForms: lookup.verbForms,
    example: lookup.example,
    sourceEntryId: sourceEntryId ?? null,
    lookupCount: 1,
    dueAt: now,
    interval: 0,
    ease: 2.5,
    repetitions: 0,
  }

  await db.insert(words).values(newWord)
  return { word: toWordItem(newWord), isNew: true }
}

async function runTranscription(
  entryId: string,
  userEmail: string,
): Promise<string> {
  const db = await getDb()
  const [entry] = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))
    .limit(1)

  if (!entry) {
    throw new Error('Entry not found')
  }

  await db
    .update(entries)
    .set({ status: 'transcribing' })
    .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))

  try {
    const obj = await getAudioObject(entry.audioKey)
    if (!obj) {
      throw new Error('Recorded audio file is missing in storage')
    }
    const bytes = await obj.arrayBuffer()
    const transcript = await transcribeAudio(bytes, entry.audioMimeType)

    await db
      .update(entries)
      .set({ transcript })
      .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))

    return transcript
  } catch (error) {
    await db
      .update(entries)
      .set({ status: 'failed' })
      .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))
    throw error
  }
}

async function runCorrection(
  entryId: string,
  userEmail: string,
): Promise<ClientEntry> {
  const db = await getDb()
  const [entry] = await db
    .select()
    .from(entries)
    .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))
    .limit(1)

  if (!entry) {
    throw new Error('Entry not found')
  }
  if (!entry.transcript) {
    throw new Error('Cannot run corrections before transcription completes')
  }

  await db
    .update(entries)
    .set({ status: 'correcting' })
    .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))

  try {
    const analysis = await analyzeTranscript(entry.transcript)
    const occupied: Array<{ start: number; end: number }> = []
    const anchoredMistakes: MistakeRow[] = analysis.mistakes.map((m) => {
      const span = resolveMistakeSpan(
        analysis.correctedText,
        m.correction,
        m.startOffset,
        m.endOffset,
        occupied,
      )
      if (span) occupied.push(span)
      return {
        id: crypto.randomUUID(),
        entryId,
        userEmail,
        category: m.category,
        original: m.original,
        correction: m.correction,
        explanation: m.explanation,
        sentenceIndex: m.sentenceIndex,
        startOffset: span ? span.start : m.startOffset,
        endOffset: span ? span.end : m.endOffset,
      }
    })

    await db
      .delete(mistakes)
      .where(
        and(eq(mistakes.entryId, entryId), eq(mistakes.userEmail, userEmail)),
      )

    if (anchoredMistakes.length > 0) {
      await db.insert(mistakes).values(anchoredMistakes)
    }

    await db
      .update(entries)
      .set({
        correctedText: analysis.correctedText,
        status: 'ready',
      })
      .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))

    const updated: EntryRow = {
      ...entry,
      correctedText: analysis.correctedText,
      status: 'ready',
    }
    return toClientEntry(updated, anchoredMistakes)
  } catch (error) {
    await db
      .update(entries)
      .set({ status: 'failed' })
      .where(and(eq(entries.id, entryId), eq(entries.userEmail, userEmail)))
    throw error
  }
}

export const getAuthContextFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const user = await requireUser()
    return user
  },
)

const DateInputSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
})

export const getTodayEntriesFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => DateInputSchema.parse(input ?? {}))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()
    const targetDate = data.date ?? getLocalDateString()

    const entryRows = await db
      .select()
      .from(entries)
      .where(
        and(eq(entries.userEmail, user.email), eq(entries.date, targetDate)),
      )
      .orderBy(desc(entries.createdAt))

    const entryIds = entryRows.map((e) => e.id)
    const mistakeRows =
      entryIds.length > 0
        ? await db
            .select()
            .from(mistakes)
            .where(
              and(
                eq(mistakes.userEmail, user.email),
                inArray(mistakes.entryId, entryIds),
              ),
            )
        : []

    const mistakesByEntry = new Map<string, MistakeRow[]>()
    for (const m of mistakeRows) {
      const list = mistakesByEntry.get(m.entryId) ?? []
      list.push(m)
      mistakesByEntry.set(m.entryId, list)
    }

    const savedTerms = await getSavedWordTerms(user.email)

    const nowMs = Date.now()
    const dueWordRows = await db
      .select()
      .from(words)
      .where(and(eq(words.userEmail, user.email), lte(words.dueAt, nowMs)))
      .orderBy(asc(words.dueAt))
      .limit(3)

    let extraWordRows: WordRow[] = []
    if (dueWordRows.length < 3) {
      const remaining = 3 - dueWordRows.length
      const excludeIds = dueWordRows.map((w) => w.id)
      extraWordRows = await db
        .select()
        .from(words)
        .where(
          excludeIds.length > 0
            ? and(
                eq(words.userEmail, user.email),
                notInArray(words.id, excludeIds),
              )
            : eq(words.userEmail, user.email),
        )
        .orderBy(desc(words.lookupCount))
        .limit(remaining)
    }

    const warmUpWords = [...dueWordRows, ...extraWordRows].map(toWordItem)

    return {
      date: targetDate,
      entries: entryRows.map((e) =>
        toClientEntry(e, mistakesByEntry.get(e.id) ?? []),
      ),
      savedTerms,
      warmUpWords,
    }
  })

export const getJournalEntriesFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const user = await requireUser()
    const db = await getDb()

    const entryRows = await db
      .select()
      .from(entries)
      .where(eq(entries.userEmail, user.email))
      .orderBy(desc(entries.date), desc(entries.createdAt))

    const countRows = await db
      .select({
        entryId: mistakes.entryId,
        count: sql<number>`count(*)`,
      })
      .from(mistakes)
      .where(eq(mistakes.userEmail, user.email))
      .groupBy(mistakes.entryId)

    const countMap = new Map<string, number>()
    for (const row of countRows) {
      countMap.set(row.entryId, Number(row.count))
    }

    const summaries: JournalEntrySummary[] = entryRows.map((row) => {
      const sourceText = row.correctedText || row.transcript || ''
      const snippet =
        sourceText.length > 140
          ? `${sourceText.slice(0, 137).trimEnd()}...`
          : sourceText
      return {
        id: row.id,
        date: row.date,
        status: row.status,
        durationSeconds: row.durationSeconds,
        createdAt: row.createdAt,
        mistakeCount: countMap.get(row.id) ?? 0,
        snippet,
      }
    })

    return { entries: summaries }
  },
)

const EntryIdSchema = z.object({
  entryId: z.string().min(1),
})

export const getEntryDetailFn = createServerFn({ method: 'GET' })
  .validator((input: unknown) => EntryIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()

    const [entry] = await db
      .select()
      .from(entries)
      .where(
        and(eq(entries.id, data.entryId), eq(entries.userEmail, user.email)),
      )
      .limit(1)

    if (!entry) {
      return { entry: null, savedTerms: [] as string[] }
    }

    const entryMistakes = await db
      .select()
      .from(mistakes)
      .where(
        and(eq(mistakes.entryId, entry.id), eq(mistakes.userEmail, user.email)),
      )

    const savedTerms = await getSavedWordTerms(user.email)

    return {
      entry: toClientEntry(entry, entryMistakes),
      savedTerms,
    }
  })

export const transcribeEntryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => EntryIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const transcript = await runTranscription(data.entryId, user.email)
    return { entryId: data.entryId, transcript }
  })

export const correctEntryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => EntryIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const entry = await runCorrection(data.entryId, user.email)
    return { entry }
  })

export const retryEntryProcessingFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => EntryIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()
    const [entry] = await db
      .select()
      .from(entries)
      .where(
        and(eq(entries.id, data.entryId), eq(entries.userEmail, user.email)),
      )
      .limit(1)

    if (!entry) {
      throw new Error('Entry not found')
    }

    if (!entry.transcript) {
      await runTranscription(entry.id, user.email)
    }

    const completed = await runCorrection(entry.id, user.email)
    return { entry: completed }
  })

export const deleteEntryFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => EntryIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()
    const [entry] = await db
      .select()
      .from(entries)
      .where(
        and(eq(entries.id, data.entryId), eq(entries.userEmail, user.email)),
      )
      .limit(1)

    if (!entry) {
      return { deleted: false }
    }

    try {
      await deleteAudioObject(entry.audioKey)
    } catch {
      // Proceed with DB deletion even if object is already missing
    }

    await db
      .delete(entries)
      .where(
        and(eq(entries.id, data.entryId), eq(entries.userEmail, user.email)),
      )

    return { deleted: true }
  })

const LookupWordSchema = z.object({
  query: z.string().trim().min(1).max(160),
  sourceEntryId: z.string().min(1).nullable().optional(),
  refresh: z.boolean().optional(),
})

async function lookupAndUpsertWord(
  userEmail: string,
  query: string,
  sourceEntryId: string | null,
  refresh = false,
): Promise<{ word: WordItem; isNew: boolean; fromCache: boolean }> {
  const db = await getDb()

  if (!refresh) {
    const candidates = buildLookupCandidates(query)
    if (candidates.length > 0) {
      const candidateRows = await db
        .select()
        .from(words)
        .where(
          and(
            eq(words.userEmail, userEmail),
            or(
              inArray(sql`lower(${words.lemma})`, candidates),
              inArray(sql`lower(${words.german})`, candidates),
              inArray(sql`lower(${words.english})`, candidates),
            ),
          ),
        )

      const cached = findCachedWordMatch(candidateRows, query)
      if (cached) {
        const nextLookupCount = cached.lookupCount + 1
        const nextSourceEntryId = cached.sourceEntryId ?? sourceEntryId ?? null

        await db
          .update(words)
          .set({
            lookupCount: nextLookupCount,
            sourceEntryId: nextSourceEntryId,
          })
          .where(and(eq(words.id, cached.id), eq(words.userEmail, userEmail)))

        return {
          word: toWordItem({
            ...cached,
            lookupCount: nextLookupCount,
            sourceEntryId: nextSourceEntryId,
          }),
          isNew: false,
          fromCache: true,
        }
      }
    }
  }

  const lookup = await lookupWordWithAi(query)
  const res = await upsertWordRecord(userEmail, lookup, sourceEntryId)
  return { ...res, fromCache: false }
}

export const lookupWordFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => LookupWordSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()

    let validSourceEntryId: string | null = null
    if (data.sourceEntryId) {
      const [found] = await db
        .select({ id: entries.id })
        .from(entries)
        .where(
          and(
            eq(entries.id, data.sourceEntryId),
            eq(entries.userEmail, user.email),
          ),
        )
        .limit(1)
      validSourceEntryId = found?.id ?? null
    }

    return lookupAndUpsertWord(user.email, data.query, validSourceEntryId, data.refresh)
  })

const AddMistakeToWordsSchema = z.object({
  entryId: z.string().min(1),
  mistakeId: z.string().min(1),
})

export const addMistakeToWordsFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => AddMistakeToWordsSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()

    const [mistake] = await db
      .select()
      .from(mistakes)
      .where(
        and(
          eq(mistakes.id, data.mistakeId),
          eq(mistakes.entryId, data.entryId),
          eq(mistakes.userEmail, user.email),
        ),
      )
      .limit(1)

    if (!mistake) {
      throw new Error('Mistake not found')
    }

    return lookupAndUpsertWord(user.email, mistake.correction, data.entryId)
  })

export const getWordsFn = createServerFn({ method: 'GET' }).handler(
  async () => {
    const user = await requireUser()
    const db = await getDb()
    const rows = await db
      .select()
      .from(words)
      .where(eq(words.userEmail, user.email))
      .orderBy(words.dueAt, desc(words.lookupCount))

    return {
      words: rows.map(toWordItem),
      loadedAt: Date.now(),
    }
  },
)

const ReviewWordSchema = z.object({
  wordId: z.string().min(1),
  rating: z.enum(['again', 'good', 'easy']),
})

export const reviewWordFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => ReviewWordSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()

    const [word] = await db
      .select()
      .from(words)
      .where(and(eq(words.id, data.wordId), eq(words.userEmail, user.email)))
      .limit(1)

    if (!word) {
      throw new Error('Word not found')
    }

    const next = scheduleReview(
      {
        dueAt: word.dueAt,
        interval: word.interval,
        ease: word.ease,
        repetitions: word.repetitions,
      },
      data.rating,
    )

    await db
      .update(words)
      .set({
        dueAt: next.dueAt,
        interval: next.interval,
        ease: next.ease,
        repetitions: next.repetitions,
      })
      .where(and(eq(words.id, word.id), eq(words.userEmail, user.email)))

    return {
      word: toWordItem({
        ...word,
        ...next,
      }),
    }
  })

const WordIdSchema = z.object({
  wordId: z.string().min(1),
})

export const deleteWordFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => WordIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()

    await db
      .delete(words)
      .where(and(eq(words.id, data.wordId), eq(words.userEmail, user.email)))

    return { deleted: true }
  })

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
