import { createFileRoute } from '@tanstack/react-router'
import { and, eq } from 'drizzle-orm'
import { getDb } from '../db'
import { entries } from '../db/schema'
import { requireUser, UnauthorizedError } from '../server/auth'
import { getAudioObject } from '../server/r2'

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
          const audioObject = await getAudioObject(
            entry.audioKey,
            rangeHeader ? request.headers : undefined,
          )
          if (!audioObject) {
            return new Response('Audio object not found', { status: 404 })
          }

          const contentType =
            audioObject.httpMetadata?.contentType ||
            entry.audioMimeType ||
            'audio/webm'

          if (rangeHeader && audioObject.range) {
            const offset =
              'suffix' in audioObject.range
                ? Math.max(0, audioObject.size - audioObject.range.suffix)
                : (audioObject.range.offset ?? 0)
            const length =
              'suffix' in audioObject.range
                ? Math.min(audioObject.range.suffix, audioObject.size)
                : (audioObject.range.length ??
                  Math.max(0, audioObject.size - offset))

            if (length > 0) {
              return new Response(audioObject.body as BodyInit, {
                status: 206,
                headers: {
                  'Content-Type': contentType,
                  'Content-Length': String(length),
                  'Content-Range': `bytes ${offset}-${offset + length - 1}/${audioObject.size}`,
                  'Accept-Ranges': 'bytes',
                  'Cache-Control': 'private, max-age=3600',
                },
              })
            }
          }

          return new Response(audioObject.body as BodyInit, {
            status: 200,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(audioObject.size),
              'Accept-Ranges': 'bytes',
              'Cache-Control': 'private, max-age=3600',
            },
          })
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
