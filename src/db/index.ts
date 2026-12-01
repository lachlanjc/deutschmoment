import { createClient, type Client } from '@libsql/client/web'
import { drizzle } from 'drizzle-orm/libsql/web'
import type { LibSQLDatabase } from 'drizzle-orm/libsql/driver-core'
import * as schema from './schema'
import { getServerEnv } from '../server/env'

export type AppDatabase = LibSQLDatabase<typeof schema>

let cachedKey: string | null = null
let cachedClient: Client | null = null
let cachedDb: AppDatabase | null = null
let schemaReadyPromise: Promise<void> | null = null

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY NOT NULL,
    user_email TEXT NOT NULL,
    date TEXT NOT NULL,
    audio_key TEXT NOT NULL,
    audio_mime_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'uploaded',
    transcript TEXT,
    corrected_text TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries (user_email, date)`,
  `CREATE TABLE IF NOT EXISTS mistakes (
    id TEXT PRIMARY KEY NOT NULL,
    entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL,
    category TEXT NOT NULL,
    original TEXT NOT NULL,
    correction TEXT NOT NULL,
    explanation TEXT NOT NULL,
    sentence_index INTEGER NOT NULL DEFAULT 0,
    start_offset INTEGER NOT NULL DEFAULT 0,
    end_offset INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_mistakes_user_category ON mistakes (user_email, category)`,
  `CREATE INDEX IF NOT EXISTS idx_mistakes_entry ON mistakes (entry_id)`,
  `CREATE TABLE IF NOT EXISTS words (
    id TEXT PRIMARY KEY NOT NULL,
    user_email TEXT NOT NULL,
    lemma TEXT NOT NULL,
    german TEXT NOT NULL,
    english TEXT NOT NULL,
    part_of_speech TEXT NOT NULL,
    gender TEXT,
    plural TEXT,
    verb_forms TEXT,
    example TEXT,
    source_entry_id TEXT REFERENCES entries(id) ON DELETE SET NULL,
    lookup_count INTEGER NOT NULL DEFAULT 1,
    due_at INTEGER NOT NULL,
    interval INTEGER NOT NULL DEFAULT 0,
    ease REAL NOT NULL DEFAULT 2.5,
    repetitions INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_words_user_due ON words (user_email, due_at)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_words_user_lemma ON words (user_email, lemma)`,
]

function normalizeHttpUrl(url: string): string {
  if (url.startsWith('libsql://')) {
    return `https://${url.slice('libsql://'.length)}`
  }
  return url
}

export async function getDb(): Promise<AppDatabase> {
  const env = await getServerEnv()
  if (!env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is not configured. Add it to .env or Cloudflare secrets.',
    )
  }

  const httpUrl = normalizeHttpUrl(env.DATABASE_URL)
  const key = `${httpUrl}::${env.DATABASE_AUTH_TOKEN ?? ''}`

  if (!cachedDb || !cachedClient || cachedKey !== key) {
    cachedClient = createClient({
      url: httpUrl,
      authToken: env.DATABASE_AUTH_TOKEN,
    })
    cachedDb = drizzle(cachedClient, { schema })
    cachedKey = key
    schemaReadyPromise = null
  }

  if (!schemaReadyPromise) {
    const client = cachedClient
    schemaReadyPromise = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await client.execute(sql)
      }
    })().catch((err) => {
      schemaReadyPromise = null
      throw err
    })
  }

  await schemaReadyPromise
  return cachedDb
}
