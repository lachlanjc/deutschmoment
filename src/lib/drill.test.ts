import { describe, expect, it } from 'vitest'
import { checkDrillAnswer } from './drill'

describe('checkDrillAnswer', () => {
  it('matches case-insensitively and ignores extra whitespace or trailing punctuation', () => {
    expect(checkDrillAnswer('  im   Büro. ', 'im Büro')).toBe(true)
    expect(checkDrillAnswer('DESHALB', 'deshalb')).toBe(true)
    expect(checkDrillAnswer('hat gesprochen!', 'hat gesprochen')).toBe(true)
  })

  it('rejects empty input and mismatches including missing umlauts', () => {
    expect(checkDrillAnswer('', 'über')).toBe(false)
    expect(checkDrillAnswer('   ', 'über')).toBe(false)
    expect(checkDrillAnswer('uber', 'über')).toBe(false)
    expect(checkDrillAnswer('der Haus', 'das Haus')).toBe(false)
  })
})
