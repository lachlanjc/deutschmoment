import { createServerFn } from '@tanstack/react-start'
import { and, asc, desc, eq, inArray, lte, notInArray, sql } from 'drizzle-orm'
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
import { resolveMistakeSpan } from '../lib/highlight'
import { normalizeMistakeCategory, type MistakeCategory } from '../lib/mistakes'
import { getLocalDateString } from '../lib/recorder'
import { analyzeTranscript, transcribeAudio } from './ai'
import { requireUser } from './auth'
import { deleteAudioObject, getAudioObject } from './r2'
import { getSavedWordTerms, toWordItem } from './word-helpers'

export type ClientMistake = Omit<MistakeRow, 'userEmail' | 'category'> & {
  category: MistakeCategory
}

export type ClientEntry = Omit<EntryRow, 'userEmail'> & {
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

function toClientMistake(row: MistakeRow): ClientMistake {
  const { userEmail: _, category, ...rest } = row
  return {
    ...rest,
    category: normalizeMistakeCategory(category),
  }
}

function toClientEntry(
  row: EntryRow,
  entryMistakes: MistakeRow[],
): ClientEntry {
  const { userEmail: _, ...rest } = row
  return {
    ...rest,
    mistakes: entryMistakes.map(toClientMistake),
  }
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
    const audioObject = await getAudioObject(entry.audioKey)
    if (!audioObject) {
      throw new Error('Audio object not found in storage')
    }
    const bytes = await audioObject.arrayBuffer()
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
    return requireUser()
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

const MistakeIdSchema = z.object({
  mistakeId: z.string().min(1),
})

export const deleteMistakeFn = createServerFn({ method: 'POST' })
  .validator((input: unknown) => MistakeIdSchema.parse(input))
  .handler(async ({ data }) => {
    const user = await requireUser()
    const db = await getDb()
    await db
      .delete(mistakes)
      .where(
        and(
          eq(mistakes.id, data.mistakeId),
          eq(mistakes.userEmail, user.email),
        ),
      )
    return { deleted: true, mistakeId: data.mistakeId }
  })
