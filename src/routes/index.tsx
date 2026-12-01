import * as stylex from '@stylexjs/stylex'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import { createFileRoute, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import {
  Microphone,
  ArrowRotateClockwise,
  Square,
  Trash,
  Upload,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import { EntryReviewCard } from '../components/EntryReviewCard'
import {
  deletePendingRecording,
  listPendingRecordings,
  savePendingRecording,
  updatePendingRecordingError,
  type PendingRecording,
} from '../lib/audio-idb'
import {
  MAX_RECORDING_SECONDS,
  formatCountdown,
  formatDuration,
  getLocalDateString,
  pickSupportedAudioMimeType,
} from '../lib/recorder'
import { getDailySpeakingPrompt } from '../lib/prompts'
import { useWakeLock } from '../lib/wake-lock'
import {
  correctEntryFn,
  deleteEntryFn,
  getTodayEntriesFn,
  retryEntryProcessingFn,
  transcribeEntryFn,
  type ClientEntry,
  type WordItem,
} from '../server/functions'

const styles = stylex.create({
  studioCard: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    gap: spacingVars['--spacing-4'],
    paddingBlock: spacingVars['--spacing-6'],
  },
  countdown: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '2.75rem',
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    color: colorVars['--color-text-primary'],
    lineHeight: 1.1,
  },
  countdownActive: {
    color: colorVars['--color-accent'],
  },
  recordBtnOuter: {
    width: '108px',
    height: '108px',
    borderRadius: radiusVars['--radius-full'],
    borderWidth: '3px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-accent'],
    backgroundColor: 'transparent',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: '6px',
    transitionProperty: 'transform, border-color',
    transitionDuration: '150ms',
    ':hover': {
      transform: 'scale(1.03)',
    },
    ':active': {
      transform: 'scale(0.97)',
    },
  },
  recordBtnInner: {
    width: '100%',
    height: '100%',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
    color: colorVars['--color-on-accent'],
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordBtnInnerActive: {
    borderRadius: '20px',
    width: '60%',
    height: '60%',
  },
  waveform: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '4px',
    height: '36px',
  },
  waveBar: {
    width: '4px',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
    transitionProperty: 'height',
    transitionDuration: '80ms',
  },
  pendingAudio: {
    width: '100%',
    height: '36px',
  },
  promptGerman: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.125rem',
    lineHeight: 1.5,
    color: colorVars['--color-text-primary'],
  },
  warmUpChip: {
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-border'],
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: {
      default: colorVars['--color-background-card'],
      ':hover': colorVars['--color-background-muted'],
    },
    color: colorVars['--color-text-primary'],
    paddingBlock: '2px',
    paddingInline: spacingVars['--spacing-2'],
    fontSize: '0.875rem',
    cursor: 'pointer',
  },
})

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
  const [promptOffset, setPromptOffset] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [pendingRecordings, setPendingRecordings] = useState<
    PendingRecording[]
  >([])
  const [pendingUrls, setPendingUrls] = useState<Record<string, string>>({})
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [discardTarget, setDiscardTarget] = useState<PendingRecording | null>(
    null,
  )
  const [discarding, setDiscarding] = useState(false)

  const [isRecording, setIsRecording] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [recorderError, setRecorderError] = useState<string | null>(null)
  const [levels, setLevels] = useState<number[]>(() => Array(18).fill(0.15))

  useWakeLock(isRecording || uploadingId !== null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const startedAtRef = useRef<number>(0)
  const mimeTypeRef = useRef<string>('audio/webm')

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

  useEffect(() => {
    const urls: Record<string, string> = {}
    for (const item of pendingRecordings) {
      urls[item.id] = URL.createObjectURL(item.blob)
    }
    setPendingUrls(urls)
    return () => {
      for (const url of Object.values(urls)) {
        URL.revokeObjectURL(url)
      }
    }
  }, [pendingRecordings])

  const cleanupAudioGraph = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined)
      audioCtxRef.current = null
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
    setLevels(Array(18).fill(0.15))
  }, [])

  useEffect(() => {
    return () => {
      cleanupAudioGraph()
    }
  }, [cleanupAudioGraph])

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

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop()
    }
    setIsRecording(false)
  }, [])

  const startRecording = useCallback(async () => {
    setRecorderError(null)
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setRecorderError('Audio recording is not supported in this browser.')
      return
    }
    if (typeof MediaRecorder === 'undefined') {
      setRecorderError('MediaRecorder API is unavailable in this browser.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const detectedMime = pickSupportedAudioMimeType()
      mimeTypeRef.current = detectedMime || 'audio/webm'
      const recorder = detectedMime
        ? new MediaRecorder(stream, { mimeType: detectedMime })
        : new MediaRecorder(stream)

      chunksRef.current = []
      mediaRecorderRef.current = recorder
      startedAtRef.current = Date.now()
      setElapsedSeconds(0)
      setIsRecording(true)

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        const finalMime =
          recorder.mimeType || mimeTypeRef.current || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: finalMime })
        const durationSeconds = Math.min(
          MAX_RECORDING_SECONDS,
          Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000)),
        )
        cleanupAudioGraph()

        if (blob.size === 0) {
          setRecorderError(
            'No audio was captured. Check your microphone input.',
          )
          return
        }

        const pending: PendingRecording = {
          id: crypto.randomUUID(),
          blob,
          mimeType: finalMime,
          date: getLocalDateString(),
          durationSeconds,
          createdAt: Date.now(),
        }

        void savePendingRecording(pending)
          .then(() => refreshPending())
          .then(() => uploadPendingRecording(pending))
          .catch(() => {
            void uploadPendingRecording(pending)
          })
      }

      // Live audio visualizer
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext
        if (AudioCtx) {
          const ctx = new AudioCtx()
          audioCtxRef.current = ctx
          const source = ctx.createMediaStreamSource(stream)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 64
          source.connect(analyser)
          const data = new Uint8Array(analyser.frequencyBinCount)

          const tickLevels = () => {
            analyser.getByteFrequencyData(data)
            const bars: number[] = []
            for (let i = 0; i < 18; i++) {
              const val = data[i % data.length] ?? 0
              bars.push(Math.max(0.14, Math.min(1, val / 190)))
            }
            setLevels(bars)
            rafRef.current = window.requestAnimationFrame(tickLevels)
          }
          rafRef.current = window.requestAnimationFrame(tickLevels)
        }
      } catch {
        // Visualizer is optional enhancement
      }

      recorder.start(1000)

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000)
        setElapsedSeconds(secs)
        if (secs >= MAX_RECORDING_SECONDS) {
          stopRecording()
        }
      }, 250)
    } catch (err) {
      cleanupAudioGraph()
      setIsRecording(false)
      setRecorderError(
        err instanceof Error
          ? err.message
          : 'Microphone permission denied. Please allow microphone access to record.',
      )
    }
  }, [cleanupAudioGraph, refreshPending, stopRecording, uploadPendingRecording])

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

  const dailyPrompt = getDailySpeakingPrompt(todayDate, promptOffset)
  const remainingSeconds = Math.max(0, MAX_RECORDING_SECONDS - elapsedSeconds)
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

      <Card elevation="low">
        <div {...stylex.props(styles.studioCard)}>
          <Stack gap={1} align="center">
            <div
              {...stylex.props(
                styles.countdown,
                isRecording && styles.countdownActive,
              )}
              aria-live="off"
            >
              {formatCountdown(remainingSeconds)}
            </div>
          </Stack>

          <button
            type="button"
            aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            onClick={() =>
              isRecording ? stopRecording() : void startRecording()
            }
            {...stylex.props(styles.recordBtnOuter)}
          >
            <span
              {...stylex.props(
                styles.recordBtnInner,
                isRecording && styles.recordBtnInnerActive,
              )}
            >
              {isRecording ? (
                <Square size={24} fill="currentColor" />
              ) : (
                <Microphone size={32} />
              )}
            </span>
          </button>

          <div {...stylex.props(styles.waveform)} aria-hidden="true">
            {levels.map((level, idx) => (
              <span
                key={idx}
                {...stylex.props(styles.waveBar)}
                style={{
                  height: `${Math.round(level * 32)}px`,
                  opacity: isRecording ? 0.95 : 0.25,
                }}
              />
            ))}
          </div>

          {recorderError ? (
            <Banner
              status="error"
              title="Microphone error"
              description={recorderError}
            />
          ) : null}
        </div>
      </Card>

      <Card variant="muted">
        <Stack gap={3}>
          <Stack
            direction="horizontal"
            justify="between"
            align="center"
            gap={2}
          >
            <Text type="label" color="secondary">
              Speaking prompt
            </Text>
            <IconButton
              label="Another prompt"
              tooltip="Another prompt"
              size="sm"
              variant="ghost"
              icon={<ArrowRotateClockwise size={14} />}
              onClick={() => setPromptOffset((n) => n + 1)}
            />
          </Stack>
          <Stack gap={0.5}>
            <div {...stylex.props(styles.promptGerman)}>
              {dailyPrompt.german}
            </div>
            <Text type="supporting">{dailyPrompt.english}</Text>
          </Stack>
          {warmUpWords.length > 0 ? (
            <Stack
              direction="horizontal"
              gap={1.5}
              align="center"
              wrap="wrap"
            >
              <Text type="supporting">Try using today:</Text>
              {warmUpWords.map((word) => (
                <button
                  key={word.id}
                  type="button"
                  onClick={() => openDrawer({ initialQuery: word.german })}
                  {...stylex.props(styles.warmUpChip)}
                >
                  {word.german}
                </button>
              ))}
            </Stack>
          ) : null}
        </Stack>
      </Card>

      {pendingRecordings.length > 0 ? (
        <Stack gap={3}>
          {pendingRecordings.map((pending) => {
            const isUploading = uploadingId === pending.id
            return (
              <Banner
                key={pending.id}
                status={isUploading ? 'info' : 'warning'}
                title={
                  isUploading
                    ? `Uploading recording (${formatDuration(pending.durationSeconds)})...`
                    : `Saved locally (${formatDuration(pending.durationSeconds)}) — ready to upload`
                }
                description={
                  pending.lastError
                    ? `Last upload attempt failed: ${pending.lastError}`
                    : 'Stored safely in your browser until upload completes.'
                }
                collapsible={false}
                endContent={
                  <Stack direction="horizontal" gap={2}>
                    <Button
                      label="Retry upload"
                      size="sm"
                      variant="primary"
                      icon={<Upload size={14} />}
                      isLoading={isUploading}
                      onClick={() => void uploadPendingRecording(pending)}
                    />
                    <Button
                      label="Discard"
                      size="sm"
                      variant="ghost"
                      icon={<Trash size={14} />}
                      isDisabled={isUploading}
                      onClick={() => setDiscardTarget(pending)}
                    />
                  </Stack>
                }
              >
                {pendingUrls[pending.id] ? (
                  <audio
                    controls
                    src={pendingUrls[pending.id]}
                    {...stylex.props(styles.pendingAudio)}
                  />
                ) : null}
              </Banner>
            )
          })}
        </Stack>
      ) : null}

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

      <AlertDialog
        isOpen={discardTarget !== null}
        onOpenChange={(open) => {
          if (!open && !discarding) {
            setDiscardTarget(null)
          }
        }}
        title="Discard local recording?"
        description={
          discardTarget
            ? `This permanently removes the un-uploaded recording (${formatDuration(discardTarget.durationSeconds)}) from your browser.`
            : ''
        }
        cancelLabel="Cancel"
        actionLabel="Discard recording"
        actionVariant="destructive"
        isActionLoading={discarding}
        onAction={async () => {
          if (!discardTarget) return
          const targetId = discardTarget.id
          setDiscarding(true)
          try {
            await deletePendingRecording(targetId)
            await refreshPending()
          } finally {
            setDiscarding(false)
            setDiscardTarget(null)
          }
        }}
      />
    </Stack>
  )
}
