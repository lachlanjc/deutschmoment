import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { createFileRoute, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import {
  ArrowRotateClockwise,
  Microphone,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useState } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import { EntryReviewCard } from '../components/EntryReviewCard'
import { PendingRecordingsList } from '../components/PendingRecordingsList'
import { RecordingStudioCard } from '../components/RecordingStudioCard'
import { SpeakingPromptCard } from '../components/SpeakingPromptCard'
import {
  deletePendingRecording,
  listPendingRecordings,
  savePendingRecording,
  updatePendingRecordingError,
  type PendingRecording,
} from '../lib/audio-idb'
import { getLocalDateString } from '../lib/recorder'
import {
  correctEntryFn,
  deleteEntryFn,
  getTodayEntriesFn,
  retryEntryProcessingFn,
  transcribeEntryFn,
  type ClientEntry,
  type WordItem,
} from '../server/functions'

export const Route = createFileRoute('/')({
  loader: () => getTodayEntriesFn({ data: { date: getLocalDateString() } }),
  component: TodayPage,
  errorComponent: TodayErrorView,
})

function TodayErrorView({ error }: ErrorComponentProps) {
  const router = useRouter()
  const message = error instanceof Error ? error.message : String(error)
  return (
    <Banner
      status="error"
      title="Could not load today’s entries"
      description={message || 'Failed to load today’s entries'}
      endContent={
        <Button
          label="Reload"
          size="sm"
          variant="secondary"
          icon={<ArrowRotateClockwise size={14} />}
          onClick={() => void router.invalidate()}
        />
      }
    />
  )
}

function TodayPage() {
  const loaderData = Route.useLoaderData()
  const router = useRouter()
  const { openDrawer, setCurrentEntryId } = useDictionary()
  const [todayDate, setTodayDate] = useState(loaderData.date)

  const [entries, setEntries] = useState<ClientEntry[]>(loaderData.entries)
  const [savedTerms, setSavedTerms] = useState<string[]>(loaderData.savedTerms)
  const [warmUpWords, setWarmUpWords] = useState<WordItem[]>(
    loaderData.warmUpWords,
  )
  const [loadError, setLoadError] = useState<string | null>(null)

  const [pendingRecordings, setPendingRecordings] = useState<
    PendingRecording[]
  >([])
  const [uploadingId, setUploadingId] = useState<string | null>(null)

  useEffect(() => {
    setEntries(loaderData.entries)
    setSavedTerms(loaderData.savedTerms)
    setWarmUpWords(loaderData.warmUpWords)
    setTodayDate(loaderData.date)
  }, [loaderData])

  const loadTodayForDate = useCallback(async (date: string) => {
    setLoadError(null)
    try {
      const res = await getTodayEntriesFn({ data: { date } })
      setEntries(res.entries)
      setSavedTerms(res.savedTerms)
      setWarmUpWords(res.warmUpWords)
      setTodayDate(res.date)
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to load today’s entries',
      )
    }
  }, [])

  const refreshPending = useCallback(async () => {
    try {
      const list = await listPendingRecordings()
      setPendingRecordings(list)
    } catch {
      // IndexedDB unavailable
    }
  }, [])

  useEffect(() => {
    const clientToday = getLocalDateString()
    if (clientToday !== loaderData.date) {
      void loadTodayForDate(clientToday)
    }
    void refreshPending()
  }, [loadTodayForDate, loaderData.date, refreshPending])

  useEffect(() => {
    setCurrentEntryId(entries[0]?.id ?? null)
    return () => {
      setCurrentEntryId(null)
    }
  }, [entries, setCurrentEntryId])

  const runPipelineForEntry = useCallback(
    async (initialEntry: ClientEntry) => {
      setEntries((prev) => [
        initialEntry,
        ...prev.filter((e) => e.id !== initialEntry.id),
      ])
      setCurrentEntryId(initialEntry.id)

      try {
        setEntries((prev) =>
          prev.map((e) =>
            e.id === initialEntry.id ? { ...e, status: 'transcribing' } : e,
          ),
        )
        const { transcript } = await transcribeEntryFn({
          data: { entryId: initialEntry.id },
        })

        setEntries((prev) =>
          prev.map((e) =>
            e.id === initialEntry.id
              ? { ...e, transcript, status: 'correcting' }
              : e,
          ),
        )
        const { entry: readyEntry } = await correctEntryFn({
          data: { entryId: initialEntry.id },
        })
        setEntries((prev) =>
          prev.map((e) => (e.id === readyEntry.id ? readyEntry : e)),
        )
        void router.invalidate()
      } catch {
        setEntries((prev) =>
          prev.map((e) =>
            e.id === initialEntry.id ? { ...e, status: 'failed' } : e,
          ),
        )
      }
    },
    [router, setCurrentEntryId],
  )

  const uploadPendingRecording = useCallback(
    async (recording: PendingRecording) => {
      setUploadingId(recording.id)
      try {
        const formData = new FormData()
        formData.append(
          'audio',
          recording.blob,
          `journal-${recording.id}.audio`,
        )
        formData.append('date', recording.date)
        formData.append('durationSeconds', String(recording.durationSeconds))
        formData.append('mimeType', recording.mimeType)

        const response = await fetch('/api/recordings/upload', {
          method: 'POST',
          body: formData,
        })

        const payload = (await response.json()) as {
          entry?: ClientEntry
          error?: string
        }
        if (!response.ok || !payload.entry) {
          throw new Error(payload.error || `Upload failed (${response.status})`)
        }

        await deletePendingRecording(recording.id)
        setPendingRecordings((prev) =>
          prev.filter((item) => item.id !== recording.id),
        )
        void runPipelineForEntry(payload.entry)
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed'
        await updatePendingRecordingError(recording.id, msg).catch(
          () => undefined,
        )
        await refreshPending()
      } finally {
        setUploadingId(null)
      }
    },
    [refreshPending, runPipelineForEntry],
  )

  const handleRecordingComplete = useCallback(
    (pending: PendingRecording) => {
      void savePendingRecording(pending)
        .then(() => refreshPending())
        .then(() => uploadPendingRecording(pending))
        .catch(() => {
          void uploadPendingRecording(pending)
        })
    },
    [refreshPending, uploadPendingRecording],
  )

  const handleDiscardPending = useCallback(
    async (recordingId: string) => {
      await deletePendingRecording(recordingId)
      await refreshPending()
    },
    [refreshPending],
  )

  const handleRetryEntry = async (entryId: string) => {
    const { entry } = await retryEntryProcessingFn({ data: { entryId } })
    setEntries((prev) => prev.map((e) => (e.id === entry.id ? entry : e)))
    void router.invalidate()
  }

  const handleDeleteEntry = async (entryId: string) => {
    await deleteEntryFn({ data: { entryId } })
    setEntries((prev) => {
      const next = prev.filter((e) => e.id !== entryId)
      setCurrentEntryId(next[0]?.id ?? null)
      return next
    })
    void router.invalidate()
  }

  const handleWordSaved = (terms: string[]) => {
    setSavedTerms((prev) => Array.from(new Set([...prev, ...terms])))
  }

  const formattedToday = new Date(`${todayDate}T12:00:00`).toLocaleDateString(
    undefined,
    {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    },
  )

  return (
    <Stack gap={6}>
      <Stack
        direction="horizontal"
        justify="between"
        align="end"
        wrap="wrap"
        gap={2}
      >
        <Stack gap={1}>
          <Text type="supporting">{formattedToday}</Text>
          <Heading level={1}>Journal</Heading>
        </Stack>
        <Badge
          variant="neutral"
          label={`${entries.length} ${entries.length === 1 ? 'recording' : 'recordings'} today`}
        />
      </Stack>

      <RecordingStudioCard
        isUploading={uploadingId !== null}
        onRecordingComplete={handleRecordingComplete}
      />

      <SpeakingPromptCard
        date={todayDate}
        warmUpWords={warmUpWords}
        onSelectWord={(german) => openDrawer({ initialQuery: german })}
      />

      <PendingRecordingsList
        recordings={pendingRecordings}
        uploadingId={uploadingId}
        onRetryUpload={uploadPendingRecording}
        onDiscard={handleDiscardPending}
      />

      {loadError ? (
        <Banner
          status="error"
          title="Could not load today’s entries"
          description={loadError}
          endContent={
            <Button
              label="Reload"
              size="sm"
              variant="secondary"
              icon={<ArrowRotateClockwise size={14} />}
              onClick={() => void loadTodayForDate(todayDate)}
            />
          }
        />
      ) : null}

      {entries.length === 0 ? (
        <EmptyState
          icon={<Microphone size={28} />}
          title="No entries yet today"
          description="Press record above and talk about your day in German — mistakes and English fillers are totally fine."
        />
      ) : (
        <Stack gap={4}>
          <Heading level={2}>Recorded today</Heading>
          {entries.map((entry, idx) => (
            <EntryReviewCard
              key={entry.id}
              entry={entry}
              savedTerms={savedTerms}
              onWordSaved={handleWordSaved}
              onRetryProcessing={handleRetryEntry}
              onDeleteEntry={handleDeleteEntry}
              defaultExpanded={idx === 0}
            />
          ))}
        </Stack>
      )}
    </Stack>
  )
}
