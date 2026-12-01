import { IconButton } from '@astryxdesign/core/IconButton'
import { VolumeMaximum } from '@saman-icons/react/sharp-outline'
import type { MouseEvent } from 'react'

interface SpeakButtonProps {
  text: string
  label?: string
  size?: 'sm' | 'md'
  iconSize?: number
  speakingText: string | null
  ttsSupported: boolean
  onSpeak: (text: string) => void
  onClick?: (e: MouseEvent) => void
}

/**
 * Shared speak-aloud icon button for German TTS playback.
 */
export function SpeakButton({
  text,
  label = 'Listen',
  size = 'sm',
  iconSize = 16,
  speakingText,
  ttsSupported,
  onSpeak,
  onClick,
}: SpeakButtonProps) {
  if (!ttsSupported) return null

  return (
    <IconButton
      label={label}
      tooltip={label}
      size={size}
      variant={speakingText === text ? 'secondary' : 'ghost'}
      icon={<VolumeMaximum size={iconSize} />}
      onClick={(e) => {
        onClick?.(e)
        onSpeak(text)
      }}
    />
  )
}
