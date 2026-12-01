import { useCallback, useEffect, useRef, useState } from 'react'

export interface SpeechVoiceLike {
  lang: string
  localService?: boolean
}

/**
 * Strips a trailing parenthetical English translation from an example sentence,
 * e.g. "Ich übe jeden Tag. (I practice every day.)" -> "Ich übe jeden Tag."
 */
export function stripEnglishGloss(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  return trimmed.replace(/\s*\([^()]*\)\s*$/, '').trim()
}

/**
 * Picks the best available German voice, preferring local de-DE voices first.
 */
export function pickGermanVoice<T extends SpeechVoiceLike>(
  voices: ReadonlyArray<T>,
): T | null {
  const germanVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith('de'),
  )
  if (germanVoices.length === 0) return null

  return (
    germanVoices.find(
      (v) => v.lang.toLowerCase() === 'de-de' && v.localService === true,
    ) ??
    germanVoices.find((v) => v.lang.toLowerCase() === 'de-de') ??
    germanVoices.find((v) => v.localService === true) ??
    germanVoices[0]
  )
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

export function stopGermanSpeech(): void {
  if (!isSpeechSynthesisSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // Ignore browser speech synthesis cancellation quirks
  }
}

export function speakGerman(
  text: string,
  options: {
    rate?: number
    onStart?: () => void
    onEnd?: () => void
  } = {},
): boolean {
  if (!isSpeechSynthesisSupported()) return false
  const cleaned = text.trim()
  if (!cleaned) return false

  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(cleaned)
    utterance.lang = 'de-DE'
    utterance.rate = options.rate ?? 0.95

    const voices = window.speechSynthesis.getVoices()
    const germanVoice = pickGermanVoice(voices)
    if (germanVoice) {
      utterance.voice = germanVoice
    }

    utterance.onstart = () => {
      options.onStart?.()
    }
    utterance.onend = () => {
      options.onEnd?.()
    }
    utterance.onerror = () => {
      options.onEnd?.()
    }

    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}

export function useGermanSpeech() {
  const [isSupported, setIsSupported] = useState(false)
  const [speakingText, setSpeakingText] = useState<string | null>(null)
  const utteranceIdRef = useRef(0)

  useEffect(() => {
    setIsSupported(isSpeechSynthesisSupported())
    return () => {
      utteranceIdRef.current += 1
      stopGermanSpeech()
    }
  }, [])

  const stop = useCallback(() => {
    utteranceIdRef.current += 1
    stopGermanSpeech()
    setSpeakingText(null)
  }, [])

  const speak = useCallback(
    (text: string) => {
      const cleaned = text.trim()
      if (!cleaned) return
      if (speakingText === cleaned) {
        stop()
        return
      }
      const nextId = utteranceIdRef.current + 1
      utteranceIdRef.current = nextId
      const started = speakGerman(cleaned, {
        onStart: () => {
          if (utteranceIdRef.current === nextId) {
            setSpeakingText(cleaned)
          }
        },
        onEnd: () => {
          if (utteranceIdRef.current === nextId) {
            setSpeakingText(null)
          }
        },
      })
      setSpeakingText(started ? cleaned : null)
    },
    [speakingText, stop],
  )

  return {
    isSupported,
    speakingText,
    speak,
    stop,
  }
}
