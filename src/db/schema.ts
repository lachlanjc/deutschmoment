import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

export const ENTRY_STATUSES = [
  'uploaded',
  'transcribing',
  'correcting',
  'ready',
  'failed',
] as const

export type EntryStatus = (typeof ENTRY_STATUSES)[number]

export const entries = sqliteTable(
  'entries',
  {
    id: text('id').primaryKey(),
    userEmail: text('user_email').notNull(),
    date: text('date').notNull(), // YYYY-MM-DD (multiple entries per day allowed)
    audioKey: text('audio_key').notNull(),
    audioMimeType: text('audio_mime_type').notNull(),
    status: text('status').$type<EntryStatus>().notNull().default('uploaded'),
    transcript: text('transcript'),
    correctedText: text('corrected_text'),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    createdAt: integer('created_at').notNull(),
  },
  (table) => [index('idx_entries_user_date').on(table.userEmail, table.date)],
)

export const mistakes = sqliteTable(
  'mistakes',
  {
    id: text('id').primaryKey(),
    entryId: text('entry_id')
      .notNull()
      .references(() => entries.id, { onDelete: 'cascade' }),
    userEmail: text('user_email').notNull(),
    category: text('category').notNull(),
    original: text('original').notNull(),
    correction: text('correction').notNull(),
    explanation: text('explanation').notNull(),
    sentenceIndex: integer('sentence_index').notNull().default(0),
    startOffset: integer('start_offset').notNull().default(0),
    endOffset: integer('end_offset').notNull().default(0),
  },
  (table) => [
    index('idx_mistakes_user_category').on(table.userEmail, table.category),
    index('idx_mistakes_entry').on(table.entryId),
  ],
)

export const words = sqliteTable(
  'words',
  {
    id: text('id').primaryKey(),
    userEmail: text('user_email').notNull(),
    lemma: text('lemma').notNull(),
    german: text('german').notNull(),
    english: text('english').notNull(),
    partOfSpeech: text('part_of_speech').notNull(),
    gender: text('gender'),
    plural: text('plural'),
    verbForms: text('verb_forms'),
    example: text('example'),
    sourceEntryId: text('source_entry_id').references(() => entries.id, {
      onDelete: 'set null',
    }),
    lookupCount: integer('lookup_count').notNull().default(1),
    dueAt: integer('due_at').notNull(),
    interval: integer('interval').notNull().default(0),
    ease: real('ease').notNull().default(2.5),
    repetitions: integer('repetitions').notNull().default(0),
  },
  (table) => [
    index('idx_words_user_due').on(table.userEmail, table.dueAt),
    uniqueIndex('idx_words_user_lemma').on(table.userEmail, table.lemma),
  ],
)

export type EntryRow = typeof entries.$inferSelect
export type MistakeRow = typeof mistakes.$inferSelect
export type WordRow = typeof words.$inferSelect
