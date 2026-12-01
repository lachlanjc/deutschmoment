import * as stylex from '@stylexjs/stylex'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@astryxdesign/core/Card'
import { Stack } from '@astryxdesign/core/Stack'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import { Microphone, Square } from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PendingRecording } from '../lib/audio-idb'
import {
  MAX_RECORDING_SECONDS,
  formatCountdown,
  getLocalDateString,
  pickSupportedAudioMimeType,
} from '../lib/recorder'
import { useWakeLock } from '../lib/wake-lock'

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
})

interface RecordingStudioCardProps {
  isUploading: boolean
  onRecordingComplete: (recording: PendingRecording) => void
}

export function RecordingStudioCard({
  isUploading,
  onRecordingComplete,
}: RecordingStudioCardProps) {
  const [isRecording, setIsRecording] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [recorderError, setRecorderError] = useState<string | null>(null)
  const [levels, setLevels] = useState<number[]>(() => Array(18).fill(0.15))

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
    setLevels(Array(18).fill(0.15))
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
  }, [cleanupAudioGraph, onRecordingComplete, stopRecording])

  const remainingSeconds = Math.max(0, MAX_RECORDING_SECONDS - elapsedSeconds)

  return (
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
  )
}
