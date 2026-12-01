import { defineConfig } from 'drizzle-kit'

function cleanEnv(value?: string): string | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith("'") && trimmed.endsWith("'")) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"')))
  ) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed || undefined
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'turso',
  dbCredentials: {
    url: cleanEnv(process.env.TURSO_DATABASE_URL ?? process.env.DATABASE_URL) ?? '',
    authToken: cleanEnv(
      process.env.TURSO_AUTH_TOKEN ??
        process.env.DATABASE_AUTH_TOKEN ??
        process.env.DATBASE_AUTH_TOKEN ??
        process.env.DATABASE_TOKEN ??
        process.env.DATBASE_TOKEN,
    ),
  },
})
