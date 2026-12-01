import { describe, expect, it } from 'vitest'
import { tokenizeClickableWords } from './word-tokens'

describe('tokenizeClickableWords', () => {
  it('returns empty array for empty input', () => {
    expect(tokenizeClickableWords('')).toEqual([])
  })

  it('tokenizes German umlauts, Eszett, and punctuation cleanly', () => {
    const input = 'Das Wörterbuch liegt auf der Straße.'
    const tokens = tokenizeClickableWords(input)

    expect(tokens.map((t) => t.text).join('')).toBe(input)
    expect(tokens.filter((t) => t.word !== null).map((t) => t.word)).toEqual([
      'Das',
      'Wörterbuch',
      'liegt',
      'auf',
      'der',
      'Straße',
    ])
    expect(tokens[tokens.length - 1]).toEqual({ text: '.', word: null })
  })

  it('keeps hyphenated German compounds together as single words', () => {
    const input = 'Ich habe eine E-Mail in der U-Bahn geschrieben!'
    const tokens = tokenizeClickableWords(input)

    expect(tokens.map((t) => t.text).join('')).toBe(input)
    const words = tokens.filter((t) => t.word !== null).map((t) => t.word)
    expect(words).toContain('E-Mail')
    expect(words).toContain('U-Bahn')
  })
})
