import * as stylex from '@stylexjs/stylex'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Stack } from '@astryxdesign/core/Stack'
import { Trash, Upload } from '@saman-icons/react/sharp-outline'
import { useEffect, useState } from 'react'
import type { PendingRecording } from '../lib/audio-idb'
import { formatDuration } from '../lib/recorder'

const styles = stylex.create({
  pendingAudio: {
    width: '100%',
    height: '36px',
  },
})

interface PendingRecordingsListProps {
  recordings: PendingRecording[]
  uploadingId: string | null
  onRetryUpload: (recording: PendingRecording) => Promise<void>
  onDiscard: (recordingId: string) => Promise<void>
}

export function PendingRecordingsList({
  recordings,
  uploadingId,
  onRetryUpload,
  onDiscard,
}: PendingRecordingsListProps) {
  const [pendingUrls, setPendingUrls] = useState<Record<string, string>>({})
  const [discardTarget, setDiscardTarget] = useState<PendingRecording | null>(
    null,
  )
  const [discarding, setDiscarding] = useState(false)

  useEffect(() => {
    const urls: Record<string, string> = {}
    for (const item of recordings) {
      urls[item.id] = URL.createObjectURL(item.blob)
    }
    setPendingUrls(urls)
    return () => {
      for (const url of Object.values(urls)) {
        URL.revokeObjectURL(url)
      }
    }
  }, [recordings])

  if (recordings.length === 0) {
    return null
  }

  return (
    <>
      <Stack gap={3}>
        {recordings.map((pending) => {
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
                    onClick={() => void onRetryUpload(pending)}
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
            await onDiscard(targetId)
          } finally {
            setDiscarding(false)
            setDiscardTarget(null)
          }
        }}
      />
    </>
  )
}
