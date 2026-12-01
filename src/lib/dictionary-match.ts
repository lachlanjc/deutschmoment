export interface CacheMatchableWord {
  lemma: string
  german: string
  english: string
}

/**
 * Generates normalized lowercase lookup candidates from a user query,
 * stripping leading German definite/indefinite articles or English "to ".
 */
export function buildLookupCandidates(query: string): string[] {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) return []

  const candidates = new Set<string>([trimmed])

  const withoutArticle = trimmed
    .replace(/^(der|die|das|ein|eine|einen|einem|einer)\s+/i, '')
    .trim()
  if (withoutArticle) candidates.add(withoutArticle)

  const withoutInfinitive = trimmed.replace(/^to\s+/i, '').trim()
  if (withoutInfinitive) candidates.add(withoutInfinitive)

  return Array.from(candidates)
}

/**
 * Finds an exact case-insensitive match among cached words, prioritizing:
 * 1. `lemma`
 * 2. `german` (with or without article)
 * 3. `english` (with or without leading "to ")
 */
export function findCachedWordMatch<T extends CacheMatchableWord>(
  rows: T[],
  query: string,
): T | null {
  const candidates = buildLookupCandidates(query)
  if (candidates.length === 0 || rows.length === 0) return null

  const candidateSet = new Set(candidates)

  for (const row of rows) {
    if (candidateSet.has(row.lemma.trim().toLowerCase())) {
      return row
    }
  }

  for (const row of rows) {
    const germanLower = row.german.trim().toLowerCase()
    const germanBare = germanLower.replace(/^(der|die|das)\s+/i, '').trim()
    if (
      candidateSet.has(germanLower) ||
      (germanBare && candidateSet.has(germanBare))
    ) {
      return row
    }
  }

  for (const row of rows) {
    const englishLower = row.english.trim().toLowerCase()
    const englishBare = englishLower.replace(/^to\s+/i, '').trim()
    if (
      candidateSet.has(englishLower) ||
      (englishBare && candidateSet.has(englishBare))
    ) {
      return row
    }
  }

  return null
}
