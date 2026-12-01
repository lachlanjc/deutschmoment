import { describe, expect, it } from 'vitest'
import {
  computeActivityStrip,
  computeCategoryTrends,
  computeStreaks,
} from './insights'

describe('computeStreaks', () => {
  it('counts unique days and handles multiple entries on the same day', () => {
    const stats = computeStreaks(
      ['2026-11-28', '2026-11-29', '2026-11-29', '2026-11-30', '2026-11-30'],
      '2026-11-30',
    )
    expect(stats).toEqual({
      currentStreak: 3,
      longestStreak: 3,
      daysRecorded: 3,
    })
  })

  it('keeps streak alive if yesterday was recorded but today is not yet', () => {
    const stats = computeStreaks(
      ['2026-11-25', '2026-11-28', '2026-11-29'],
      '2026-11-30',
    )
    expect(stats).toEqual({
      currentStreak: 2,
      longestStreak: 2,
      daysRecorded: 3,
    })
  })

  it('resets current streak when gap is more than 1 day while preserving longest streak', () => {
    const stats = computeStreaks(
      ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-20'],
      '2026-11-30',
    )
    expect(stats).toEqual({
      currentStreak: 0,
      longestStreak: 4,
      daysRecorded: 5,
    })
  })
})

describe('computeActivityStrip & computeCategoryTrends', () => {
  it('produces 28-day activity strip with accurate counts', () => {
    const strip = computeActivityStrip(
      ['2026-11-30', '2026-11-30', '2026-11-28'],
      '2026-11-30',
      28,
    )
    expect(strip).toHaveLength(28)
    expect(strip[strip.length - 1]).toEqual({ date: '2026-11-30', count: 2 })
    expect(strip[strip.length - 3]).toEqual({ date: '2026-11-28', count: 1 })
  })

  it('buckets mistakes into weekly categories', () => {
    const trends = computeCategoryTrends(
      [
        { category: 'noun_gender', date: '2026-11-30' },
        { category: 'noun_gender', date: '2026-11-30' },
        { category: 'word_order', date: '2026-11-24' },
      ],
      '2026-11-30',
      4,
    )
    expect(trends).toHaveLength(4)
    expect(trends[3].counts.noun_gender).toBe(2)
    expect(trends[2].counts.word_order).toBe(1)
  })
})
