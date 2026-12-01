import * as stylex from '@stylexjs/stylex'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@astryxdesign/core/Card'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import {
  ArrowRotateClockwise,
  Microphone,
  Square,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PendingRecording } from '../lib/audio-idb'
import { getDailySpeakingPrompt } from '../lib/prompts'
import {
  MAX_RECORDING_SECONDS,
  formatCountdown,
  getLocalDateString,
  pickSupportedAudioMimeType,
} from '../lib/recorder'
import { useWakeLock } from '../lib/wake-lock'
import type { WordItem } from '../server/words'

const WAVE_BAR_COUNT = 14

const styles = stylex.create({
  studioGrid: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'minmax(0, 1fr)',
      '@media (min-width: 640px)': 'auto minmax(0, 1fr)',
    },
    gap: {
      default: spacingVars['--spacing-4'],
      '@media (min-width: 640px)': spacingVars['--spacing-5'],
    },
    alignItems: 'center',
  },
  recorderPane: {
    display: 'flex',
    flexDirection: {
      default: 'row',
      '@media (min-width: 640px)': 'column',
    },
    alignItems: 'center',
    justifyContent: {
      default: 'flex-start',
      '@media (min-width: 640px)': 'center',
    },
    gap: {
      default: spacingVars['--spacing-4'],
      '@media (min-width: 640px)': spacingVars['--spacing-2'],
    },
    minWidth: {
      default: 0,
      '@media (min-width: 640px)': '132px',
    },
  },
  recorderMeta: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: {
      default: 'flex-start',
      '@media (min-width: 640px)': 'center',
    },
    gap: spacingVars['--spacing-1-5'],
  },
  countdown: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.65rem',
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    color: colorVars['--color-text-primary'],
    lineHeight: 1.1,
  },
  countdownActive: {
    color: colorVars['--color-accent'],
  },
  recordBtnOuter: {
    width: '72px',
    height: '72px',
    flexShrink: 0,
    borderRadius: radiusVars['--radius-full'],
    borderWidth: '2.5px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-accent'],
    backgroundColor: 'transparent',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: '4px',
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
    borderRadius: '14px',
    width: '60%',
    height: '60%',
  },
  waveform: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: {
      default: 'flex-start',
      '@media (min-width: 640px)': 'center',
    },
    gap: '3px',
    height: '20px',
  },
  waveBar: {
    width: '3px',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
    transitionProperty: 'height',
    transitionDuration: '80ms',
  },
  promptPane: {
    minWidth: 0,
    borderTopWidth: {
      default: '1px',
      '@media (min-width: 640px)': 0,
    },
    borderTopStyle: 'solid',
    borderTopColor: colorVars['--color-border'],
    paddingTop: {
      default: spacingVars['--spacing-3'],
      '@media (min-width: 640px)': 0,
    },
    borderLeftWidth: {
      default: 0,
      '@media (min-width: 640px)': '1px',
    },
    borderLeftStyle: 'solid',
    borderLeftColor: colorVars['--color-border'],
    paddingLeft: {
      default: 0,
      '@media (min-width: 640px)': spacingVars['--spacing-5'],
    },
  },
  promptGerman: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.05rem',
    lineHeight: 1.45,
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

interface RecordingStudioCardProps {
  date: string
  warmUpWords: WordItem[]
  isUploading: boolean
  onRecordingComplete: (recording: PendingRecording) => void
  onSelectWord: (german: string) => void
}

export function RecordingStudioCard({
  date,
  warmUpWords,
  isUploading,
  onRecordingComplete,
  onSelectWord,
}: RecordingStudioCardProps) {
  const [promptOffset, setPromptOffset] = useState(0)
  const [isRecording, setIsRecording] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [recorderError, setRecorderError] = useState<string | null>(null)
  const [levels, setLevels] = useState<number[]>(() =>
    Array(WAVE_BAR_COUNT).fill(0.15),
  )

  useWakeLock(isRecording || isUploading)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const timerRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const startedAtRef = useRef<number>(0)
  const mimeTypeRef = useRef<string>('audio/webm')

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
    setLevels(Array(WAVE_BAR_COUNT).fill(0.15))
  }, [])

  useEffect(() => {
    return () => {
      cleanupAudioGraph()
    }
  }, [cleanupAudioGraph])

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

        onRecordingComplete(pending)
      }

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
            for (let i = 0; i < WAVE_BAR_COUNT; i++) {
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
  }, [cleanupAudioGraph, onRecordingComplete, stopRecording])

  const dailyPrompt = getDailySpeakingPrompt(date, promptOffset)
  const remainingSeconds = Math.max(0, MAX_RECORDING_SECONDS - elapsedSeconds)

  return (
    <Card elevation="low">
      <Stack gap={3}>
        <div {...stylex.props(styles.studioGrid)}>
          <div {...stylex.props(styles.recorderPane)}>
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
                  <Square size={18} fill="currentColor" />
                ) : (
                  <Microphone size={24} />
                )}
              </span>
            </button>

            <div {...stylex.props(styles.recorderMeta)}>
              <div
                {...stylex.props(
                  styles.countdown,
                  isRecording && styles.countdownActive,
                )}
                aria-live="off"
              >
                {formatCountdown(remainingSeconds)}
              </div>

              <div {...stylex.props(styles.waveform)} aria-hidden="true">
                {levels.map((level, idx) => (
                  <span
                    key={idx}
                    {...stylex.props(styles.waveBar)}
                    style={{
                      height: `${Math.round(level * 18)}px`,
                      opacity: isRecording ? 0.95 : 0.25,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div {...stylex.props(styles.promptPane)}>
            <Stack gap={2}>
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
                      onClick={() => onSelectWord(word.german)}
                      {...stylex.props(styles.warmUpChip)}
                    >
                      {word.german}
                    </button>
                  ))}
                </Stack>
              ) : null}
            </Stack>
          </div>
        </div>

        {recorderError ? (
          <Banner
            status="error"
            title="Microphone error"
            description={recorderError}
          />
        ) : null}
      </Stack>
    </Card>
  )
}
