export interface ServerEnv {
  DATABASE_URL: string
  DATABASE_AUTH_TOKEN?: string
  GEMINI_API_KEY: string
  CF_ACCESS_TEAM_DOMAIN?: string
  CF_ACCESS_AUD?: string
  DEV_USER_EMAIL?: string
}

async function readCloudflareEnv(): Promise<Record<string, unknown>> {
  try {
    const mod = await import('cloudflare:workers')
    if (mod && typeof mod.env === 'object' && mod.env !== null) {
      return mod.env as Record<string, unknown>
    }
  } catch {
    // Running outside Cloudflare Workers runtime (e.g. unit tests)
  }
  return {}
}

function stripOuterQuotes(value: string): string {
  const trimmed = value.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith("'") && trimmed.endsWith("'")) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"')))
  ) {
    return trimmed.slice(1, -1).trim()
  }
  return trimmed
}

function readString(
  cfEnv: Record<string, unknown>,
  procEnv: Record<string, string | undefined>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const cfVal = cfEnv[key]
    if (typeof cfVal === 'string') {
      const cleaned = stripOuterQuotes(cfVal)
      if (cleaned.length > 0) return cleaned
    }
    const pVal = procEnv[key]
    if (typeof pVal === 'string') {
      const cleaned = stripOuterQuotes(pVal)
      if (cleaned.length > 0) return cleaned
    }
  }
  return undefined
}

export async function getServerEnv(): Promise<ServerEnv> {
  const cfEnv = await readCloudflareEnv()
  const procEnv: Record<string, string | undefined> =
    typeof process !== 'undefined' && process.env ? process.env : {}

  const databaseUrl =
    readString(cfEnv, procEnv, 'TURSO_DATABASE_URL', 'DATABASE_URL') ?? ''
  const databaseToken = readString(
    cfEnv,
    procEnv,
    'TURSO_AUTH_TOKEN',
    'DATABASE_AUTH_TOKEN',
    'DATBASE_AUTH_TOKEN',
    'DATABASE_TOKEN',
    'DATBASE_TOKEN',
  )
  const geminiApiKey = readString(cfEnv, procEnv, 'GEMINI_API_KEY') ?? ''
  const cfTeamDomain = readString(cfEnv, procEnv, 'CF_ACCESS_TEAM_DOMAIN')
  const cfAud = readString(cfEnv, procEnv, 'CF_ACCESS_AUD')
  const devUserEmail = readString(cfEnv, procEnv, 'DEV_USER_EMAIL')

  return {
    DATABASE_URL: databaseUrl,
    DATABASE_AUTH_TOKEN: databaseToken,
    GEMINI_API_KEY: geminiApiKey,
    CF_ACCESS_TEAM_DOMAIN: cfTeamDomain,
    CF_ACCESS_AUD: cfAud,
    DEV_USER_EMAIL: devUserEmail,
  }
}

export async function getCloudflareBindings(): Promise<
  Record<string, unknown>
> {
  return readCloudflareEnv()
}
