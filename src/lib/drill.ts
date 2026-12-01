import type { MistakeCategory } from './mistakes'

export interface MicroDrillItem {
  id: string
  prompt: string
  englishCue: string
  answer: string
  fullSentence: string
  explanation: string
}

export interface MicroDrillSession {
  category: MistakeCategory
  items: MicroDrillItem[]
}

function normalizeDrillText(value: string): string {
  return value
    .normalize('NFC')
    .trim()
    .replace(/[.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

/**
 * Compares user input against expected German drill answer, ignoring case,
 * outer/extra whitespace, and trailing punctuation while preserving umlauts/ß.
 */
export function checkDrillAnswer(userInput: string, expected: string): boolean {
  const normalizedUser = normalizeDrillText(userInput)
  const normalizedExpected = normalizeDrillText(expected)
  return normalizedUser.length > 0 && normalizedUser === normalizedExpected
}
