import { GoogleGenAI, Type } from '@google/genai'
import { z } from 'zod'
import type { MicroDrillItem } from '../lib/drill'
import {
  MISTAKE_CATEGORIES,
  MISTAKE_CATEGORY_META,
  normalizeMistakeCategory,
  type MistakeCategory,
} from '../lib/mistakes'
import { getServerEnv } from './env'

const TRANSCRIBE_AND_CORRECT_MODEL = 'gemini-3.8-flash'
const DICTIONARY_MODEL = 'gemini-3.5-flash-lite'

async function getAiClient(): Promise<GoogleGenAI> {
  const env = await getServerEnv()
  if (!env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured.')
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY })
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  const parts: string[] = []
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    parts.push(String.fromCharCode(...chunk))
  }
  return btoa(parts.join(''))
}

function sanitizeAudioMimeType(mimeType: string): string {
  const base = mimeType.split(';')[0]?.trim().toLowerCase()
  return base || 'audio/webm'
}

export async function transcribeAudio(
  audioBytes: ArrayBuffer,
  audioMimeType: string,
): Promise<string> {
  const ai = await getAiClient()
  const base64 = arrayBufferToBase64(audioBytes)
  const mimeType = sanitizeAudioMimeType(audioMimeType)

  const response = await ai.models.generateContent({
    model: TRANSCRIBE_AND_CORRECT_MODEL,
    contents: [
      {
        text: [
          'Transcribe this German speaking journal entry STRICTLY VERBATIM.',
          'CRITICAL RULES:',
          '1. Preserve every grammatical mistake exactly as spoken — do NOT silently fix wrong articles (e.g. "der Haus"), wrong cases, wrong verb conjugations, wrong word order, or wrong tenses.',
          '2. If the speaker switches to English for a word or phrase, transcribe those English words verbatim as spoken. However, when a word is a German/English cognate spoken in a German sentence (e.g. "Projekt", "Musik", "Computer"), use German spelling.',
          '3. Add natural punctuation (periods, commas, question marks) and German capitalization where standard, without altering the spoken words or grammar.',
          '4. Output ONLY the verbatim transcript text with no preamble or commentary.',
        ].join('\n'),
      },
      {
        inlineData: {
          mimeType,
          data: base64,
        },
      },
    ],
  })

  const text = response.text?.trim()
  if (!text) {
    throw new Error('Gemini returned an empty transcript')
  }
  return text
}

const CorrectionMistakeSchema = z.object({
  category: z.string(),
  original: z.string(),
  correction: z.string(),
  explanation: z.string(),
  sentence_index: z.number().int().min(0).default(0),
  start_offset: z.number().int().min(0).default(0),
  end_offset: z.number().int().min(0).default(0),
})

const CorrectionResponseSchema = z.object({
  corrected_text: z.string().min(1),
  mistakes: z.array(CorrectionMistakeSchema).default([]),
})

export interface AnalyzedMistake {
  category: MistakeCategory
  original: string
  correction: string
  explanation: string
  sentenceIndex: number
  startOffset: number
  endOffset: number
}

export interface CorrectionAnalysisResult {
  correctedText: string
  mistakes: AnalyzedMistake[]
}

export async function analyzeTranscript(
  transcript: string,
): Promise<CorrectionAnalysisResult> {
  const ai = await getAiClient()

  const response = await ai.models.generateContent({
    model: TRANSCRIBE_AND_CORRECT_MODEL,
    contents: [
      {
        text: [
          'You are a warm, thorough German language tutor reviewing a student’s spoken German journal entry.',
          'Produce:',
          '1. `corrected_text`: a natural, idiomatic German version preserving the speaker’s exact meaning and voice, fixing grammar, articles, cases, word order, tenses, and any English code-switching.',
          '2. `mistakes`: a list of every meaningful mistake between the verbatim transcript and `corrected_text`.',
          'For each mistake:',
          `- \`category\`: MUST be one of: ${MISTAKE_CATEGORIES.join(', ')}.`,
          '- `original`: the exact erroneous span from the verbatim transcript.',
          '- `correction`: the exact corrected span as it appears verbatim inside `corrected_text`.',
          '- `explanation`: a concise, encouraging 1-2 sentence explanation in English.',
          '- `sentence_index`: 0-based sentence index in `corrected_text`.',
          '- `start_offset` and `end_offset`: 0-based character offsets [start, end) of `correction` inside `corrected_text`.',
          '',
          'Verbatim transcript:',
          transcript,
        ].join('\n'),
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          corrected_text: {
            type: Type.STRING,
            description: 'The full corrected German journal text.',
          },
          mistakes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: {
                  type: Type.STRING,
                  enum: [...MISTAKE_CATEGORIES],
                },
                original: { type: Type.STRING },
                correction: { type: Type.STRING },
                explanation: { type: Type.STRING },
                sentence_index: { type: Type.INTEGER },
                start_offset: { type: Type.INTEGER },
                end_offset: { type: Type.INTEGER },
              },
              required: [
                'category',
                'original',
                'correction',
                'explanation',
                'sentence_index',
                'start_offset',
                'end_offset',
              ],
            },
          },
        },
        required: ['corrected_text', 'mistakes'],
      },
    },
  })

  const raw = response.text?.trim()
  if (!raw) {
    throw new Error('Gemini returned an empty correction response')
  }

  const parsed = CorrectionResponseSchema.parse(JSON.parse(raw))
  return {
    correctedText: parsed.corrected_text,
    mistakes: parsed.mistakes.map((m) => ({
      category: normalizeMistakeCategory(m.category),
      original: m.original.trim(),
      correction: m.correction.trim(),
      explanation: m.explanation.trim(),
      sentenceIndex: m.sentence_index,
      startOffset: m.start_offset,
      endOffset: m.end_offset,
    })),
  }
}

const DictionaryResponseSchema = z.object({
  lemma: z.string().min(1),
  german: z.string().min(1),
  english: z.string().min(1),
  part_of_speech: z.string().min(1),
  gender: z.string().nullable().optional(),
  plural: z.string().nullable().optional(),
  verb_forms: z.string().nullable().optional(),
  example: z.string().min(1),
})

export interface DictionaryLookupResult {
  lemma: string
  german: string
  english: string
  partOfSpeech: string
  gender: string | null
  plural: string | null
  verbForms: string | null
  example: string
}

export async function lookupWordWithAi(
  query: string,
): Promise<DictionaryLookupResult> {
  const ai = await getAiClient()

  const response = await ai.models.generateContent({
    model: DICTIONARY_MODEL,
    contents: [
      {
        text: [
          'Look up the following German or English word/phrase for an English-speaking German learner.',
          'Return structured JSON:',
          '- `lemma`: normalized canonical German dictionary headword in lowercase (e.g. "gespräch", "versprechen", "schnell", or for separable verbs "aufstehen"). Strip articles from `lemma`.',
          '- `german`: display German form (include definite article for nouns, e.g. "das Gespräch"; infinitive for verbs; phrase as used).',
          '- `english`: clear concise English translation.',
          '- `part_of_speech`: e.g. "noun", "verb", "adjective", "adverb", "preposition", "phrase".',
          '- `gender`: "der", "die", or "das" for singular nouns, otherwise null.',
          '- `plural`: plural form with article for nouns (e.g. "die Gespräche"), otherwise null.',
          '- `verb_forms`: for verbs, formatted as "3rd-pres · Präteritum · aux + Partizip II" (e.g. "spricht · sprach · hat gesprochen"), otherwise null.',
          '- `example`: one natural German example sentence with an English gloss in parentheses.',
          '',
          `Query: ${query.trim()}`,
        ].join('\n'),
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          lemma: { type: Type.STRING },
          german: { type: Type.STRING },
          english: { type: Type.STRING },
          part_of_speech: { type: Type.STRING },
          gender: { type: Type.STRING, nullable: true },
          plural: { type: Type.STRING, nullable: true },
          verb_forms: { type: Type.STRING, nullable: true },
          example: { type: Type.STRING },
        },
        required: ['lemma', 'german', 'english', 'part_of_speech', 'example'],
      },
    },
  })

  const raw = response.text?.trim()
  if (!raw) {
    throw new Error('Gemini dictionary returned an empty response')
  }

  const parsed = DictionaryResponseSchema.parse(JSON.parse(raw))
  const cleanNullable = (val: string | null | undefined) => {
    if (!val) return null
    const trimmed = val.trim()
    if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed === '—')
      return null
    return trimmed
  }

  return {
    lemma: parsed.lemma.trim().toLowerCase(),
    german: parsed.german.trim(),
    english: parsed.english.trim(),
    partOfSpeech: parsed.part_of_speech.trim().toLowerCase(),
    gender: cleanNullable(parsed.gender),
    plural: cleanNullable(parsed.plural),
    verbForms: cleanNullable(parsed.verb_forms),
    example: parsed.example.trim(),
  }
}

const MicroDrillItemSchema = z.object({
  prompt: z.string().min(1),
  english_cue: z.string().min(1),
  answer: z.string().min(1),
  full_sentence: z.string().min(1),
  explanation: z.string().min(1),
})

const MicroDrillResponseSchema = z.object({
  items: z.array(MicroDrillItemSchema).min(1).max(5),
})

export async function generateMicroDrillWithAi(
  category: MistakeCategory,
  examples: Array<{
    original: string
    correction: string
    explanation: string
  }>,
): Promise<MicroDrillItem[]> {
  const ai = await getAiClient()
  const meta = MISTAKE_CATEGORY_META[category]

  const formattedExamples = examples
    .map(
      (ex, idx) =>
        `${idx + 1}. "${ex.original}" → "${ex.correction}" (${ex.explanation})`,
    )
    .join('\n')

  const response = await ai.models.generateContent({
    model: TRANSCRIBE_AND_CORRECT_MODEL,
    contents: [
      {
        text: [
          `You are a practical German speaking tutor designing a 5-sentence fill-in-the-blank drill for the category "${meta.label}" (${meta.description}).`,
          'Write 5 everyday, conversational German sentences that specifically practice patterns from this learner’s own recent corrections below (without merely repeating the exact sentences word-for-word).',
          'For each item return:',
          '- `prompt`: a natural German sentence containing exactly one `___` blank where the missing target form belongs.',
          '- `english_cue`: short natural English cue for the whole sentence or missing phrase so the intended meaning is unambiguous.',
          '- `answer`: the exact German word or short phrase that fills `___`.',
          '- `full_sentence`: the complete corrected German sentence with `answer` filled in.',
          '- `explanation`: a concise 1-sentence grammar explanation in English.',
          '',
          'Learner’s recent corrections in this category:',
          formattedExamples,
        ].join('\n'),
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING },
                english_cue: { type: Type.STRING },
                answer: { type: Type.STRING },
                full_sentence: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: [
                'prompt',
                'english_cue',
                'answer',
                'full_sentence',
                'explanation',
              ],
            },
          },
        },
        required: ['items'],
      },
    },
  })

  const raw = response.text?.trim()
  if (!raw) {
    throw new Error('Gemini returned an empty micro-drill response')
  }

  const parsed = MicroDrillResponseSchema.parse(JSON.parse(raw))
  return parsed.items.map((item) => ({
    id: crypto.randomUUID(),
    prompt: item.prompt.trim(),
    englishCue: item.english_cue.trim(),
    answer: item.answer.trim(),
    fullSentence: item.full_sentence.trim(),
    explanation: item.explanation.trim(),
  }))
}
