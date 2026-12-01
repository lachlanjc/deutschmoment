import { describe, expect, it } from 'vitest'
import { buildLookupCandidates, findCachedWordMatch } from './dictionary-match'

const SAMPLE_WORDS = [
  {
    id: '1',
    lemma: 'wörterbuch',
    german: 'das Wörterbuch',
    english: 'dictionary',
  },
  {
    id: '2',
    lemma: 'backen',
    german: 'backen',
    english: 'to bake',
  },
  {
    id: '3',
    lemma: 'geschwindigkeit',
    german: 'die Geschwindigkeit',
    english: 'speed',
  },
]

describe('buildLookupCandidates', () => {
  it('strips German articles and English infinitive markers', () => {
    expect(buildLookupCandidates('das Wörterbuch')).toEqual([
      'das wörterbuch',
      'wörterbuch',
    ])
    expect(buildLookupCandidates('to bake')).toEqual(['to bake', 'bake'])
    expect(buildLookupCandidates('  Haus  ')).toEqual(['haus'])
  })
})

describe('findCachedWordMatch', () => {
  it('matches German queries with or without articles and preserves umlauts', () => {
    expect(findCachedWordMatch(SAMPLE_WORDS, 'Wörterbuch')?.id).toBe('1')
    expect(findCachedWordMatch(SAMPLE_WORDS, 'das Wörterbuch')?.id).toBe('1')
    expect(findCachedWordMatch(SAMPLE_WORDS, 'Die Geschwindigkeit')?.id).toBe(
      '3',
    )
  })

  it('matches English queries with or without "to"', () => {
    expect(findCachedWordMatch(SAMPLE_WORDS, 'dictionary')?.id).toBe('1')
    expect(findCachedWordMatch(SAMPLE_WORDS, 'bake')?.id).toBe('2')
    expect(findCachedWordMatch(SAMPLE_WORDS, 'to bake')?.id).toBe('2')
  })

  it('returns null when no cached word matches', () => {
    expect(findCachedWordMatch(SAMPLE_WORDS, 'Fenster')).toBeNull()
  })
})
