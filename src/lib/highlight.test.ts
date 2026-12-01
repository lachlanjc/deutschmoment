import { describe, expect, it } from 'vitest'
import {
  buildHighlightedSegments,
  resolveMistakeSpan,
  type HighlightableMistake,
} from './highlight'

function makeMistake(
  partial: Partial<HighlightableMistake> & { id: string },
): HighlightableMistake {
  return {
    category: 'noun_gender',
    original: 'die Haus',
    correction: 'das Haus',
    explanation: 'Haus is neuter (das Haus).',
    sentenceIndex: 0,
    startOffset: 0,
    endOffset: 0,
    ...partial,
  }
}

describe('resolveMistakeSpan', () => {
  it('uses exact hint offsets when they match the needle', () => {
    const text = 'Ich gehe in das Haus und bleibe dort.'
    const span = resolveMistakeSpan(text, 'das Haus', 12, 20)
    expect(span).toEqual({ start: 12, end: 20 })
  })

  it('falls back to nearest occurrence when offsets drift with umlauts or ß', () => {
    const text =
      'Gestern bin ich zur Straße gegangen und habe das große Buch gelesen.'
    const target = 'das große Buch'
    const actualStart = text.indexOf(target)
    const span = resolveMistakeSpan(
      text,
      target,
      actualStart - 3,
      actualStart - 3 + target.length,
    )
    expect(span).toEqual({
      start: actualStart,
      end: actualStart + target.length,
    })
  })

  it('avoids overlapping already-occupied spans when the same phrase repeats', () => {
    const text = 'Ich mag das Haus, weil das Haus schön ist.'
    const first = resolveMistakeSpan(text, 'das Haus', 0, 0, [])
    expect(first).toEqual({ start: 8, end: 16 })
    const second = resolveMistakeSpan(text, 'das Haus', 20, 28, [first!])
    expect(second).toEqual({ start: 23, end: 31 })
  })

  it('returns null when needle is missing', () => {
    expect(resolveMistakeSpan('Hallo Welt', 'Tschüss', 0, 7)).toBeNull()
  })
})

describe('buildHighlightedSegments', () => {
  it('splits corrected text cleanly around multiple non-overlapping mistakes', () => {
    const text = 'Heute bin ich mit dem Zug nach München gefahren.'
    const m1 = makeMistake({
      id: 'm1',
      category: 'case',
      original: 'mit der Zug',
      correction: 'mit dem Zug',
      startOffset: 14,
      endOffset: 25,
    })
    const m2 = makeMistake({
      id: 'm2',
      category: 'tense',
      original: 'fahre',
      correction: 'bin ... gefahren',
      startOffset: 0,
      endOffset: 0,
    })
    // m2 won't match 'bin ... gefahren' literally; add a literal match m3
    const m3 = makeMistake({
      id: 'm3',
      category: 'spelling',
      original: 'münchen',
      correction: 'München',
      startOffset: 31,
      endOffset: 38,
    })

    const segments = buildHighlightedSegments(text, [m1, m2, m3], 'correction')
    expect(segments.map((s) => s.text).join('')).toBe(text)
    expect(segments.filter((s) => s.mistake).map((s) => s.mistake?.id)).toEqual(
      ['m1', 'm3'],
    )
  })

  it('highlights original mistakes in verbatim transcript', () => {
    const transcript = 'Ich habe gekauft ein Buch für mein Schwester.'
    const m1 = makeMistake({
      id: 'm1',
      category: 'word_order',
      original: 'habe gekauft ein Buch',
      correction: 'habe ein Buch gekauft',
    })
    const m2 = makeMistake({
      id: 'm2',
      category: 'noun_gender',
      original: 'mein Schwester',
      correction: 'meine Schwester',
    })

    const segments = buildHighlightedSegments(transcript, [m1, m2], 'original')
    expect(segments.map((s) => s.text).join('')).toBe(transcript)
    expect(segments.filter((s) => s.mistake).map((s) => s.text)).toEqual([
      'habe gekauft ein Buch',
      'mein Schwester',
    ])
  })
})
