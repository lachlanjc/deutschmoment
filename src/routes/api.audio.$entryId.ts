import { createFileRoute } from '@tanstack/react-router'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../db'
import { entries } from '../db/schema'
import { requireUser, UnauthorizedError } from '../server/auth'
import { getAudioObject, headAudioObject } from '../server/r2'

function parseByteRange(
  rangeHeader: string | null,
  totalSize?: number,
): { offset: number; end: number; length: number } | null {
  if (!rangeHeader) return null
  const match = /^bytes=(\d+)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) return null

  const offset = Number.parseInt(match[1], 10)
  if (!Number.isFinite(offset) || offset < 0) return null

  if (match[2]) {
    const requestedEnd = Number.parseInt(match[2], 10)
    if (!Number.isFinite(requestedEnd) || requestedEnd < offset) return null
    const end =
      totalSize !== undefined
        ? Math.min(requestedEnd, totalSize - 1)
        : requestedEnd
    return { offset, end, length: end - offset + 1 }
  }

  if (totalSize !== undefined) {
    if (offset >= totalSize) return null
    const end = totalSize - 1
    return { offset, end, length: end - offset + 1 }
  }

  return null
}

export const Route = createFileRoute('/api/audio/$entryId')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const user = await requireUser(request)
          const db = await getDb()

          const [entry] = await db
            .select()
            .from(entries)
            .where(
              and(
                eq(entries.id, params.entryId),
                eq(entries.userEmail, user.email),
              ),
            )
            .limit(1)

          if (!entry) {
            return new Response('Not found', { status: 404 })
          }

          const rangeHeader = request.headers.get('range')

          if (rangeHeader) {
            const headObj = await headAudioObject(entry.audioKey)
            if (!headObj) {
              return new Response('Audio object not found', { status: 404 })
            }
            const totalSize = headObj.size
            const contentType =
              headObj.httpMetadata?.contentType ||
              entry.audioMimeType ||
              'audio/webm'
            const parsed = parseByteRange(rangeHeader, totalSize)
            if (parsed) {
              const rangedObject = await getAudioObject(entry.audioKey, {
                offset: parsed.offset,
                length: parsed.length,
              })
              if (rangedObject) {
                return new Response(
                  rangedObject.body ?? (await rangedObject.arrayBuffer()),
                  {
                    status: 206,
                    headers: {
                      'Content-Type': contentType,
                      'Content-Length': String(parsed.length),
                      'Content-Range': `bytes ${parsed.offset}-${parsed.end}/${totalSize}`,
                      'Accept-Ranges': 'bytes',
                      'Cache-Control': 'private, max-age=3600',
                    },
                  },
                )
              }
            }
          }

          const fullObject = await getAudioObject(entry.audioKey)
          if (!fullObject) {
            return new Response('Audio object not found', { status: 404 })
          }

          const contentType =
            fullObject.httpMetadata?.contentType ||
            entry.audioMimeType ||
            'audio/webm'
          const totalSize = fullObject.size

          return new Response(
            fullObject.body ?? (await fullObject.arrayBuffer()),
            {
              status: 200,
              headers: {
                'Content-Type': contentType,
                'Content-Length': String(totalSize),
                'Accept-Ranges': 'bytes',
                'Cache-Control': 'private, max-age=3600',
              },
            },
          )
        } catch (error) {
          if (error instanceof UnauthorizedError) {
            return new Response(error.message, { status: 401 })
          }
          const message =
            error instanceof Error ? error.message : 'Failed to stream audio'
          return new Response(message, { status: 500 })
        }
      },
    },
  },
})
