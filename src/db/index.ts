import { createClient, type Client } from '@libsql/client/web'
import { drizzle } from 'drizzle-orm/libsql/web'
import type { LibSQLDatabase } from 'drizzle-orm/libsql/driver-core'
import * as schema from './schema'
import { getServerEnv } from '../server/env'

export type AppDatabase = LibSQLDatabase<typeof schema>

let cachedKey: string | null = null
let cachedClient: Client | null = null
let cachedDb: AppDatabase | null = null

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
  }

  return cachedDb
}
