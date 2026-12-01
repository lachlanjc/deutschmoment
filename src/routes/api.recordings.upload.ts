import { createFileRoute } from '@tanstack/react-router'
import { getDb } from '../db'
import { entries } from '../db/schema'
import { extensionForAudioMime, getLocalDateString } from '../lib/recorder'
import { requireUser, UnauthorizedError } from '../server/auth'
import { putAudioObject } from '../server/r2'

export const Route = createFileRoute('/api/recordings/upload')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const user = await requireUser(request)
          const formData = await request.formData()

          const audio = formData.get('audio')
          if (!audio || typeof audio === 'string') {
            return Response.json(
              { error: 'Missing audio file' },
              { status: 400 },
            )
          }

          const rawDate = formData.get('date')
          const date =
            typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? rawDate
              : getLocalDateString()

          const rawDuration = formData.get('durationSeconds')
          const parsedDuration =
            typeof rawDuration === 'string'
              ? Number.parseInt(rawDuration, 10)
              : 0
          const durationSeconds = Number.isFinite(parsedDuration)
            ? Math.max(0, Math.min(300, parsedDuration))
            : 0

          const rawMime = formData.get('mimeType')
          const audioMimeType =
            typeof rawMime === 'string' && rawMime.trim().length > 0
              ? rawMime.trim()
              : audio.type || 'audio/webm'

          const entryId = crypto.randomUUID()
          const ext = extensionForAudioMime(audioMimeType)
          const audioKey = `${user.email}/${entryId}.${ext}`
          const createdAt = Date.now()

          const bytes = await audio.arrayBuffer()
          if (bytes.byteLength === 0) {
            return Response.json(
              { error: 'Recorded audio is empty' },
              { status: 400 },
            )
          }

          await putAudioObject(audioKey, bytes, audioMimeType)

          const db = await getDb()
          await db.insert(entries).values({
            id: entryId,
            userEmail: user.email,
            date,
            audioKey,
            audioMimeType,
            status: 'uploaded',
            transcript: null,
            correctedText: null,
            durationSeconds,
            createdAt,
          })

          return Response.json({
            entry: {
              id: entryId,
              userEmail: user.email,
              date,
              audioKey,
              audioMimeType,
              status: 'uploaded' as const,
              transcript: null,
              correctedText: null,
              durationSeconds,
              createdAt,
              mistakes: [],
            },
          })
        } catch (error) {
          if (error instanceof UnauthorizedError) {
            return Response.json({ error: error.message }, { status: 401 })
          }
          const message =
            error instanceof Error ? error.message : 'Upload failed'
          return Response.json({ error: message }, { status: 500 })
        }
      },
    },
  },
})
