import { eq } from 'drizzle-orm'
import { getDb } from '../db'
import { words, type WordRow } from '../db/schema'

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
