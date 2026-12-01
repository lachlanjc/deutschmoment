export const MISTAKE_CATEGORIES = [
  'word_order',
  'verb_conjugation',
  'noun_gender',
  'case',
  'adjective_endings',
  'prepositions',
  'tense',
  'vocabulary',
  'spelling',
  'other',
] as const

export type MistakeCategory = (typeof MISTAKE_CATEGORIES)[number]

export type MistakeTone =
  'terracotta' | 'ochre' | 'cobalt' | 'plum' | 'sage' | 'stone'

export interface MistakeCategoryMeta {
  id: MistakeCategory
  label: string
  shortLabel: string
  description: string
  tone: MistakeTone
}

export const MISTAKE_CATEGORY_META: Record<
  MistakeCategory,
  MistakeCategoryMeta
> = {
  word_order: {
    id: 'word_order',
    label: 'Word order',
    shortLabel: 'Order',
    description:
      'V2 placement, verb-final subordinate clauses, or Time-Manner-Place.',
    tone: 'cobalt',
  },
  verb_conjugation: {
    id: 'verb_conjugation',
    label: 'Verb conjugation',
    shortLabel: 'Conjugation',
    description:
      'Person/number agreement, separable prefixes, or irregular stems.',
    tone: 'terracotta',
  },
  noun_gender: {
    id: 'noun_gender',
    label: 'Noun gender / article',
    shortLabel: 'Gender',
    description: 'der / die / das or ein / eine selection.',
    tone: 'plum',
  },
  case: {
    id: 'case',
    label: 'Case (Akk / Dat / Gen)',
    shortLabel: 'Case',
    description:
      'Nominative, accusative, dative, or genitive endings and pronouns.',
    tone: 'ochre',
  },
  adjective_endings: {
    id: 'adjective_endings',
    label: 'Adjective endings',
    shortLabel: 'Adjectives',
    description: 'Weak, mixed, or strong declension endings on adjectives.',
    tone: 'ochre',
  },
  prepositions: {
    id: 'prepositions',
    label: 'Prepositions',
    shortLabel: 'Prepositions',
    description: 'Preposition choice or two-way Wechselpräpositionen.',
    tone: 'cobalt',
  },
  tense: {
    id: 'tense',
    label: 'Tense',
    shortLabel: 'Tense',
    description: 'Perfekt vs. Präteritum, auxiliary haben/sein, or Futur.',
    tone: 'sage',
  },
  vocabulary: {
    id: 'vocabulary',
    label: 'Vocabulary / word choice',
    shortLabel: 'Vocabulary',
    description:
      'False friends, English code-switching, or idiomatic phrasing.',
    tone: 'terracotta',
  },
  spelling: {
    id: 'spelling',
    label: 'Spelling',
    shortLabel: 'Spelling',
    description: 'Noun capitalization, umlauts, or ß / ss.',
    tone: 'stone',
  },
  other: {
    id: 'other',
    label: 'Other',
    shortLabel: 'Other',
    description: 'Punctuation, register, or miscellaneous phrasing notes.',
    tone: 'stone',
  },
}

export function isMistakeCategory(value: string): value is MistakeCategory {
  return (MISTAKE_CATEGORIES as readonly string[]).includes(value)
}

export function normalizeMistakeCategory(value: string): MistakeCategory {
  if (isMistakeCategory(value)) return value
  return 'other'
}

export function isWordAddableCategory(category: MistakeCategory): boolean {
  return category === 'vocabulary' || category === 'noun_gender'
}
