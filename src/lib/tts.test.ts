import { describe, expect, it } from 'vitest'
import { pickGermanVoice, stripEnglishGloss } from './tts'

describe('stripEnglishGloss', () => {
  it('removes trailing parenthetical English translation', () => {
    expect(
      stripEnglishGloss('Ich übe jeden Tag. (I practice every day.)'),
    ).toBe('Ich übe jeden Tag.')
  })

  it('preserves mid-sentence parenthetical text when no trailing gloss exists', () => {
    expect(stripEnglishGloss('Er fährt morgen (am Freitag) nach Berlin.')).toBe(
      'Er fährt morgen (am Freitag) nach Berlin.',
    )
  })

  it('handles empty or plain strings', () => {
    expect(stripEnglishGloss('   ')).toBe('')
    expect(stripEnglishGloss('  das Wörterbuch  ')).toBe('das Wörterbuch')
  })
})

describe('pickGermanVoice', () => {
  it('prefers local de-DE over remote de-DE and other de-* locales', () => {
    const voices = [
      { name: 'EN', lang: 'en-US', localService: true },
      { name: 'Anna Remote', lang: 'de-AT', localService: true },
      { name: 'Petra Cloud', lang: 'de-DE', localService: false },
      { name: 'Viktor Local', lang: 'de-DE', localService: true },
    ]
    expect(pickGermanVoice(voices)?.name).toBe('Viktor Local')
  })

  it('falls back to remote de-DE, then local de-*, then any de-*', () => {
    expect(
      pickGermanVoice([
        { name: 'AT Local', lang: 'de-AT', localService: true },
        { name: 'DE Remote', lang: 'de-DE', localService: false },
      ])?.name,
    ).toBe('DE Remote')

    expect(
      pickGermanVoice([
        { name: 'CH Remote', lang: 'de-CH', localService: false },
        { name: 'AT Local', lang: 'de-AT', localService: true },
      ])?.name,
    ).toBe('AT Local')

    expect(
      pickGermanVoice([{ name: 'EN', lang: 'en-US', localService: true }]),
    ).toBeNull()
  })
})
