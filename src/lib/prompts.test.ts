import { describe, expect, it } from 'vitest'
import { DAILY_SPEAKING_PROMPTS, getDailySpeakingPrompt } from './prompts'

describe('getDailySpeakingPrompt', () => {
  it('returns the same prompt deterministically for a given date', () => {
    const a = getDailySpeakingPrompt('2026-12-01')
    const b = getDailySpeakingPrompt('2026-12-01')
    expect(a).toEqual(b)
  })

  it('cycles smoothly through all prompts with positive and negative offsets', () => {
    const first = getDailySpeakingPrompt('2026-12-01', 0)
    const next = getDailySpeakingPrompt('2026-12-01', 1)
    const wrapped = getDailySpeakingPrompt(
      '2026-12-01',
      DAILY_SPEAKING_PROMPTS.length,
    )
    const negative = getDailySpeakingPrompt(
      '2026-12-01',
      -DAILY_SPEAKING_PROMPTS.length,
    )

    expect(next).not.toEqual(first)
    expect(wrapped).toEqual(first)
    expect(negative).toEqual(first)
  })

  it('produces varied prompts across consecutive dates', () => {
    const seen = new Set(
      [
        '2026-12-01',
        '2026-12-02',
        '2026-12-03',
        '2026-12-04',
        '2026-12-05',
      ].map((d) => getDailySpeakingPrompt(d).german),
    )
    expect(seen.size).toBeGreaterThanOrEqual(4)
  })
})
