import { describe, expect, it } from 'vitest'
import {
  buildFlashcardPrompt,
  formatIntervalPreview,
  isWordDue,
  scheduleReview,
  type SrsState,
} from './srs'

const NOW = 1_700_000_000_000
const MIN_MS = 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

describe('scheduleReview (SM-2)', () => {
  const initial: SrsState = {
    dueAt: NOW,
    interval: 0,
    ease: 2.5,
    repetitions: 0,
  }

  it('progresses Good reviews: 1d -> 6d -> interval * ease', () => {
    const r1 = scheduleReview(initial, 'good', NOW)
    expect(r1).toEqual({
      repetitions: 1,
      interval: 1,
      ease: 2.5,
      dueAt: NOW + 1 * DAY_MS,
    })

    const r2 = scheduleReview(r1, 'good', NOW)
    expect(r2).toEqual({
      repetitions: 2,
      interval: 6,
      ease: 2.5,
      dueAt: NOW + 6 * DAY_MS,
    })

    const r3 = scheduleReview(r2, 'good', NOW)
    expect(r3).toEqual({
      repetitions: 3,
      interval: 15,
      ease: 2.5,
      dueAt: NOW + 15 * DAY_MS,
    })
  })

  it('progresses Easy reviews faster and increases ease', () => {
    const r1 = scheduleReview(initial, 'easy', NOW)
    expect(r1).toEqual({
      repetitions: 1,
      interval: 4,
      ease: 2.65,
      dueAt: NOW + 4 * DAY_MS,
    })

    const r2 = scheduleReview(r1, 'easy', NOW)
    expect(r2).toEqual({
      repetitions: 2,
      interval: 8,
      ease: 2.8,
      dueAt: NOW + 8 * DAY_MS,
    })

    const r3 = scheduleReview(r2, 'easy', NOW)
    expect(r3).toEqual({
      repetitions: 3,
      interval: Math.round(8 * 2.8 * 1.3),
      ease: 2.95,
      dueAt: NOW + Math.round(8 * 2.8 * 1.3) * DAY_MS,
    })
  })

  it('resets repetitions on Again and clamps ease at 1.3', () => {
    const learned: SrsState = {
      dueAt: NOW,
      interval: 15,
      ease: 1.4,
      repetitions: 4,
    }
    const lapsed = scheduleReview(learned, 'again', NOW)
    expect(lapsed).toEqual({
      repetitions: 0,
      interval: 0,
      ease: 1.3,
      dueAt: NOW + 10 * MIN_MS,
    })

    const lapsedAgain = scheduleReview(lapsed, 'again', NOW)
    expect(lapsedAgain.ease).toBe(1.3)
  })

  it('formats interval previews and checks due timestamps', () => {
    expect(formatIntervalPreview(initial, 'again')).toBe('10m')
    expect(formatIntervalPreview(initial, 'good')).toBe('1d')
    expect(formatIntervalPreview(initial, 'easy')).toBe('4d')
    expect(isWordDue(NOW - 1, NOW)).toBe(true)
    expect(isWordDue(NOW, NOW)).toBe(true)
    expect(isWordDue(NOW + 1, NOW)).toBe(false)
  })
})

describe('buildFlashcardPrompt', () => {
  it('builds German-specific noun prompts with article + plural', () => {
    const prompt0 = buildFlashcardPrompt({
      german: 'das Gespräch',
      english: 'conversation',
      partOfSpeech: 'noun',
      gender: 'das',
      plural: 'die Gespräche',
      verbForms: null,
      example: 'Das Gespräch war sehr hilfreich.',
      repetitions: 0,
    })
    expect(prompt0.modeLabel).toContain('article & plural')
    expect(prompt0.prompt).toBe('conversation')
    expect(prompt0.answerPrimary).toBe('das Gespräch')

    const prompt1 = buildFlashcardPrompt({
      german: 'das Gespräch',
      english: 'conversation',
      partOfSpeech: 'noun',
      gender: 'das',
      plural: 'die Gespräche',
      verbForms: null,
      example: 'Das Gespräch war sehr hilfreich.',
      repetitions: 1,
    })
    expect(prompt1.modeLabel).toBe('Article & plural')
    expect(prompt1.prompt).toBe('Gespräch')
    expect(prompt1.grammarDetail).toContain('die Gespräche')
  })

  it('builds verb prompts with auxiliary + past participle', () => {
    const prompt1 = buildFlashcardPrompt({
      german: 'versprechen',
      english: 'to promise',
      partOfSpeech: 'verb',
      gender: null,
      plural: null,
      verbForms: 'verspricht · versprach · hat versprochen',
      example: 'Ich habe es dir versprochen.',
      repetitions: 1,
    })
    expect(prompt1.modeLabel).toContain('aux + participle')
    expect(prompt1.prompt).toBe('versprechen')
    expect(prompt1.answerPrimary).toBe(
      'verspricht · versprach · hat versprochen',
    )
  })
})
