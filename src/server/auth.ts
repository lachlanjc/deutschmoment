import { createRemoteJWKSet, jwtVerify } from 'jose'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { getServerEnv } from './env'

export interface AuthenticatedUser {
  email: string
  isLocalDev: boolean
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function getJwks(teamDomain: string) {
  const normalized = teamDomain.replace(/\/+$/, '')
  let jwks = jwksCache.get(normalized)
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${normalized}/cdn-cgi/access/certs`))
    jwksCache.set(normalized, jwks)
  }
  return jwks
}

function readCookieValue(
  cookieHeader: string | null,
  name: string,
): string | null {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=')
    if (k === name) {
      return decodeURIComponent(rest.join('='))
    }
  }
  return null
}

function isLocalhostHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false
  const hostname = hostHeader.split(':')[0]?.toLowerCase()
  return (
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
  )
}

export class UnauthorizedError extends Error {
  readonly status = 401
  constructor(message: string) {
    super(message)
    this.name = 'UnauthorizedError'
  }
}

export async function requireUser(
  request?: Request,
): Promise<AuthenticatedUser> {
  const headers = request ? request.headers : getRequestHeaders()
  const env = await getServerEnv()

  const headerEmail =
    headers.get('cf-access-authenticated-user-email')?.trim() || null
  const jwtAssertion =
    headers.get('cf-access-jwt-assertion')?.trim() ||
    readCookieValue(headers.get('cookie'), 'CF_Authorization')

  if (env.CF_ACCESS_TEAM_DOMAIN) {
    if (!jwtAssertion) {
      throw new UnauthorizedError('Missing Cloudflare Access JWT assertion')
    }
    const issuer = env.CF_ACCESS_TEAM_DOMAIN.replace(/\/+$/, '')
    const verifyOptions: Parameters<typeof jwtVerify>[2] = { issuer }
    if (env.CF_ACCESS_AUD) {
      verifyOptions.audience = env.CF_ACCESS_AUD
    }

    const { payload } = await jwtVerify(
      jwtAssertion,
      getJwks(issuer),
      verifyOptions,
    )
    const tokenEmail =
      typeof payload.email === 'string' ? payload.email.trim() : null
    if (!tokenEmail) {
      throw new UnauthorizedError(
        'Cloudflare Access token did not include an email claim',
      )
    }
    if (headerEmail && headerEmail.toLowerCase() !== tokenEmail.toLowerCase()) {
      throw new UnauthorizedError('Cloudflare Access email header mismatch')
    }
    return { email: tokenEmail.toLowerCase(), isLocalDev: false }
  }

  // If Cloudflare Access header is present without team domain configured (e.g. preview without AUD)
  if (headerEmail) {
    return { email: headerEmail.toLowerCase(), isLocalDev: false }
  }

  // Local development fallback strictly scoped to localhost or Vite dev when Access is not configured
  const host = headers.get('host') || headers.get('x-forwarded-host')
  if (isLocalhostHost(host) || import.meta.env?.DEV) {
    return {
      email: (env.DEV_USER_EMAIL ?? 'local@deutschmoment.dev').toLowerCase(),
      isLocalDev: true,
    }
  }

  throw new UnauthorizedError('Authentication required via Cloudflare Access')
}
