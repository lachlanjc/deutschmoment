export interface WordToken {
  text: string
  word: string | null
}

const WORD_SEGMENT_RE = /([\p{L}]+(?:[-’'][\p{L}]+)*)/gu

/**
 * Splits text into alternating clickable word tokens (including German umlauts,
 * Eszett, and hyphenated compounds) and non-word punctuation/whitespace segments.
 */
export function tokenizeClickableWords(text: string): WordToken[] {
  if (!text) return []

  const tokens: WordToken[] = []
  let lastIndex = 0

  for (const match of text.matchAll(WORD_SEGMENT_RE)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      tokens.push({
        text: text.slice(lastIndex, start),
        word: null,
      })
    }
    const wordText = match[0]
    tokens.push({
      text: wordText,
      word: wordText,
    })
    lastIndex = start + wordText.length
  }

  if (lastIndex < text.length) {
    tokens.push({
      text: text.slice(lastIndex),
      word: null,
    })
  }

  return tokens
}
