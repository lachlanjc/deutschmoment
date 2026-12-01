import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '../db'
import { entries, mistakes, words, type WordRow } from '../db/schema'
import {
  buildLookupCandidates,
  findCachedWordMatch,
} from '../lib/dictionary-match'
import { scheduleReview } from '../lib/srs'
import { lookupWordWithAi } from './ai'
import { requireUser } from './auth'

export type WordItem = Omit<WordRow, 'userEmail'>

export function toWordItem(row: WordRow): WordItem {
  const { userEmail: _, ...rest } = row
  return rest
}

export async function getSavedWordTerms(userEmail: string): Promise<string[]> {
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

const LookupWordSchema = z.object({
  query: z.string().trim().min(1).max(160),
  sourceEntryId: z.string().min(1).nullable().optional(),
  refresh: z.boolean().optional(),
})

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

    return lookupAndUpsertWord(
      user.email,
      data.query,
      validSourceEntryId,
      data.refresh,
    )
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
