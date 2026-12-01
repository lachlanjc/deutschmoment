export type SrsRating = 'again' | 'good' | 'easy'

export interface SrsState {
  dueAt: number
  interval: number
  ease: number
  repetitions: number
}

export interface WordPromptInput {
  german: string
  english: string
  partOfSpeech: string
  gender: string | null
  plural: string | null
  verbForms: string | null
  example: string | null
  repetitions: number
}

export interface FlashcardPrompt {
  modeLabel: string
  prompt: string
  promptSpeakText: string | null
  hint: string | null
  answerPrimary: string
  answerSecondary: string
  grammarDetail: string | null
  example: string | null
}

const TEN_MINUTES_MS = 10 * 60 * 1000
const ONE_DAY_MS = 24 * 60 * 60 * 1000

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * SM-2-style spaced repetition update for "Again / Good / Easy".
 * - `again`: resets repetitions to 0, lowers ease (min 1.3), schedules +10 minutes.
 * - `good`: 1d -> 6d -> round(interval * ease), keeps ease steady (SM-2 q=4).
 * - `easy`: 4d -> 8d -> max(2, round(interval * ease * 1.3)), boosts ease +0.15.
 */
export function scheduleReview(
  state: SrsState,
  rating: SrsRating,
  now: number = Date.now(),
): SrsState {
  const ease = Math.max(1.3, state.ease || 2.5)
  const reps = Math.max(0, state.repetitions || 0)
  const interval = Math.max(0, state.interval || 0)

  if (rating === 'again') {
    return {
      repetitions: 0,
      interval: 0,
      ease: Math.max(1.3, round2(ease - 0.2)),
      dueAt: now + TEN_MINUTES_MS,
    }
  }

  if (rating === 'good') {
    let nextInterval: number
    if (reps === 0) {
      nextInterval = 1
    } else if (reps === 1) {
      nextInterval = 6
    } else {
      nextInterval = Math.max(1, Math.round(interval * ease))
    }
    return {
      repetitions: reps + 1,
      interval: nextInterval,
      ease: round2(ease),
      dueAt: now + nextInterval * ONE_DAY_MS,
    }
  }

  // easy
  let nextInterval: number
  if (reps === 0) {
    nextInterval = 4
  } else if (reps === 1) {
    nextInterval = 8
  } else {
    nextInterval = Math.max(2, Math.round(interval * ease * 1.3))
  }
  return {
    repetitions: reps + 1,
    interval: nextInterval,
    ease: round2(ease + 0.15),
    dueAt: now + nextInterval * ONE_DAY_MS,
  }
}

export function isWordDue(dueAt: number, now: number = Date.now()): boolean {
  return dueAt <= now
}

export function formatIntervalPreview(
  state: SrsState,
  rating: SrsRating,
): string {
  const next = scheduleReview(state, rating, 0)
  if (next.interval === 0) return '10m'
  if (next.interval === 1) return '1d'
  if (next.interval < 30) return `${next.interval}d`
  const months = Math.round((next.interval / 30) * 10) / 10
  return `${months}mo`
}

function stripGermanArticle(german: string): string {
  return german.replace(/^(der|die|das)\s+/i, '').trim()
}

/**
 * Generates German-specific flashcard prompts, alternating directions and grammar drills
 * based on part of speech and repetition count.
 */
export function buildFlashcardPrompt(word: WordPromptInput): FlashcardPrompt {
  const pos = word.partOfSpeech.toLowerCase()
  const isNoun =
    pos.includes('noun') || pos.includes('substantiv') || Boolean(word.gender)
  const isVerb = pos.includes('verb') || Boolean(word.verbForms)
  const phase = word.repetitions % 2

  if (isNoun) {
    const bareNoun = stripGermanArticle(word.german)
    const fullNoun =
      word.gender && !/^(der|die|das)\s+/i.test(word.german)
        ? `${word.gender} ${word.german}`
        : word.german
    const grammarParts: string[] = []
    if (word.gender) grammarParts.push(`Article: ${word.gender}`)
    if (word.plural) grammarParts.push(`Plural: ${word.plural}`)

    if (phase === 0) {
      return {
        modeLabel: 'EN → DE · article & plural',
        prompt: word.english,
        promptSpeakText: null,
        hint: 'Recall the German noun with its article and plural',
        answerPrimary: fullNoun,
        answerSecondary: word.english,
        grammarDetail: grammarParts.join(' · ') || null,
        example: word.example,
      }
    }

    return {
      modeLabel: 'Article & plural',
      prompt: bareNoun,
      promptSpeakText: bareNoun,
      hint: 'Name the gender (der/die/das), plural, and meaning',
      answerPrimary: fullNoun,
      answerSecondary: word.english,
      grammarDetail: grammarParts.join(' · ') || null,
      example: word.example,
    }
  }

  if (isVerb) {
    if (phase === 0) {
      return {
        modeLabel: 'EN → DE · verb',
        prompt: word.english,
        promptSpeakText: null,
        hint: 'Recall the German verb and its Perfekt auxiliary + participle',
        answerPrimary: word.german,
        answerSecondary: word.english,
        grammarDetail: word.verbForms,
        example: word.example,
      }
    }

    return {
      modeLabel: 'Verb forms · aux + participle',
      prompt: word.german,
      promptSpeakText: word.german,
      hint: 'Recall the 3rd-person present, Präteritum, and Perfekt',
      answerPrimary: word.verbForms ?? word.german,
      answerSecondary: word.english,
      grammarDetail: `${word.partOfSpeech}`,
      example: word.example,
    }
  }

  if (phase === 0) {
    return {
      modeLabel: 'EN → DE',
      prompt: word.english,
      promptSpeakText: null,
      hint: word.partOfSpeech ? `Part of speech: ${word.partOfSpeech}` : null,
      answerPrimary: word.german,
      answerSecondary: word.english,
      grammarDetail: word.partOfSpeech || null,
      example: word.example,
    }
  }

  return {
    modeLabel: 'DE → EN',
    prompt: word.german,
    promptSpeakText: word.german,
    hint: word.partOfSpeech ? `Part of speech: ${word.partOfSpeech}` : null,
    answerPrimary: word.english,
    answerSecondary: word.german,
    grammarDetail: word.partOfSpeech || null,
    example: word.example,
  }
}
