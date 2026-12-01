import type { MistakeCategory } from './mistakes'

export interface HighlightableMistake {
  id: string
  category: MistakeCategory
  original: string
  correction: string
  explanation: string
  sentenceIndex: number
  startOffset: number
  endOffset: number
}

export interface TextSegment {
  text: string
  mistake?: HighlightableMistake
}

interface ResolvedSpan {
  start: number
  end: number
  mistake: HighlightableMistake
}

/**
 * Finds the best [start, end) range in `text` for a given `needle`, preferring
 * an exact match at `hintStart..hintEnd` and falling back to the nearest occurrence.
 */
export function resolveMistakeSpan(
  text: string,
  needle: string,
  hintStart: number,
  hintEnd: number,
  occupied: Array<{ start: number; end: number }> = [],
): { start: number; end: number } | null {
  if (!text || !needle) return null

  const overlapsOccupied = (s: number, e: number) =>
    occupied.some((o) => s < o.end && e > o.start)

  // 1. Exact slice match at model-provided offsets
  if (
    hintStart >= 0 &&
    hintEnd > hintStart &&
    hintEnd <= text.length &&
    text.slice(hintStart, hintEnd) === needle &&
    !overlapsOccupied(hintStart, hintEnd)
  ) {
    return { start: hintStart, end: hintEnd }
  }

  // 2. Collect all exact occurrences of `needle` (then case-insensitive fallback)
  const candidates: Array<{ start: number; end: number }> = []
  let idx = text.indexOf(needle)
  while (idx !== -1) {
    candidates.push({ start: idx, end: idx + needle.length })
    idx = text.indexOf(needle, idx + 1)
  }

  if (candidates.length === 0) {
    const lowerText = text.toLowerCase()
    const lowerNeedle = needle.toLowerCase()
    let ciIdx = lowerText.indexOf(lowerNeedle)
    while (ciIdx !== -1) {
      candidates.push({ start: ciIdx, end: ciIdx + needle.length })
      ciIdx = lowerText.indexOf(lowerNeedle, ciIdx + 1)
    }
  }

  const available = candidates.filter((c) => !overlapsOccupied(c.start, c.end))
  if (available.length === 0) return null

  const clampedHint = Math.max(
    0,
    Math.min(text.length, Number.isFinite(hintStart) ? hintStart : 0),
  )
  available.sort(
    (a, b) => Math.abs(a.start - clampedHint) - Math.abs(b.start - clampedHint),
  )
  return available[0]
}

/**
 * Splits `text` into non-overlapping segments anchored to mistake spans.
 * When `field === 'correction'`, uses the LLM offsets as hints; when `field === 'original'`,
 * searches for `mistake.original` inside the verbatim transcript.
 */
export function buildHighlightedSegments(
  text: string,
  mistakes: HighlightableMistake[],
  field: 'correction' | 'original',
): TextSegment[] {
  if (!text) return []
  if (mistakes.length === 0) return [{ text }]

  const occupied: Array<{ start: number; end: number }> = []
  const resolved: ResolvedSpan[] = []

  const sortedInputs = [...mistakes].sort(
    (a, b) => a.startOffset - b.startOffset,
  )

  for (const mistake of sortedInputs) {
    const needle =
      field === 'correction' ? mistake.correction : mistake.original
    const hintStart = field === 'correction' ? mistake.startOffset : 0
    const hintEnd = field === 'correction' ? mistake.endOffset : 0
    const span = resolveMistakeSpan(text, needle, hintStart, hintEnd, occupied)
    if (span) {
      occupied.push(span)
      resolved.push({ start: span.start, end: span.end, mistake })
    }
  }

  resolved.sort((a, b) => a.start - b.start)

  const segments: TextSegment[] = []
  let cursor = 0

  for (const span of resolved) {
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start) })
    }
    segments.push({
      text: text.slice(span.start, span.end),
      mistake: span.mistake,
    })
    cursor = span.end
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) })
  }

  return segments
}
