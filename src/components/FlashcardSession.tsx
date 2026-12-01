import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import {
  Book,
  BookMarked,
  CheckCircle,
  RotateCounterclockwise,
  Sparkles,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  buildFlashcardPrompt,
  formatIntervalPreview,
  type SrsRating,
} from '../lib/srs'
import { stripEnglishGloss, useGermanSpeech } from '../lib/tts'
import type { WordItem } from '../server/functions'

const styles = stylex.create({
  flashcardButton: {
    width: '100%',
    textAlign: 'center',
    cursor: 'pointer',
    backgroundColor: colorVars['--color-background-card'],
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-border-emphasized'],
    borderRadius: radiusVars['--radius-container'],
    paddingBlock: spacingVars['--spacing-8'],
    paddingInline: spacingVars['--spacing-6'],
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacingVars['--spacing-3'],
    minHeight: '280px',
    color: colorVars['--color-text-primary'],
    transitionProperty: 'border-color, transform',
    transitionDuration: '140ms',
    ':hover': {
      borderColor: colorVars['--color-accent'],
    },
  },
  cardPrompt: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: 'clamp(1.75rem, 4vw, 2.4rem)',
    fontWeight: 600,
    lineHeight: 1.2,
  },
  cardAnswer: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: 'clamp(1.65rem, 3.6vw, 2.2rem)',
    fontWeight: 600,
    lineHeight: 1.25,
    color: colorVars['--color-text-accent'],
  },
  exampleBox: {
    maxWidth: '520px',
    padding: spacingVars['--spacing-3'],
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: colorVars['--color-background-muted'],
  },
})

interface FlashcardSessionProps {
  wordsList: WordItem[]
  sessionQueue: string[]
  reviewedCount: number
  submittingRating: boolean
  isActive: boolean
  onRate: (wordId: string, rating: SrsRating) => Promise<boolean>
  onPracticeAhead: () => void
  onOpenDictionary: () => void
}

export function FlashcardSession({
  wordsList,
  sessionQueue,
  reviewedCount,
  submittingRating,
  isActive,
  onRate,
  onPracticeAhead,
  onOpenDictionary,
}: FlashcardSessionProps) {
  const [isFlipped, setIsFlipped] = useState(false)

  const wordById = useMemo(() => {
    const map = new Map<string, WordItem>()
    for (const w of wordsList) map.set(w.id, w)
    return map
  }, [wordsList])

  const currentCard =
    sessionQueue.length > 0 ? (wordById.get(sessionQueue[0]) ?? null) : null
  const currentPrompt = useMemo(
    () => (currentCard ? buildFlashcardPrompt(currentCard) : null),
    [currentCard],
  )

  const {
    isSupported: ttsSupported,
    speakingText,
    speak,
    stop,
  } = useGermanSpeech()

  const cardSpeakText =
    currentCard && currentPrompt
      ? isFlipped
        ? currentCard.german
        : currentPrompt.promptSpeakText
      : null

  useEffect(() => {
    stop()
    setIsFlipped(false)
  }, [currentCard?.id, stop])

  const triggerRate = useCallback(
    async (rating: SrsRating) => {
      if (!currentCard || submittingRating) return
      const succeeded = await onRate(currentCard.id, rating)
      if (succeeded) {
        setIsFlipped(false)
      }
    },
    [currentCard, onRate, submittingRating],
  )

  useEffect(() => {
    if (!isActive || !currentCard) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      )
        return

      if (e.code === 'Space') {
        e.preventDefault()
        setIsFlipped((f) => !f)
      } else if (isFlipped && e.key === '1') {
        void triggerRate('again')
      } else if (isFlipped && e.key === '2') {
        void triggerRate('good')
      } else if (isFlipped && e.key === '3') {
        void triggerRate('easy')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [currentCard, isActive, isFlipped, triggerRate])

  if (wordsList.length === 0) {
    return (
      <EmptyState
        icon={<BookMarked size={28} />}
        title="No flashcards yet"
        description="Look up words in the dictionary or tap 'Add to words' on vocabulary and gender mistakes in your journal."
        actions={
          <Button
            label="Open dictionary"
            variant="primary"
            icon={<Book size={15} />}
            onClick={onOpenDictionary}
          />
        }
      />
    )
  }

  if (!currentCard || !currentPrompt) {
    return (
      <EmptyState
        icon={<CheckCircle size={30} />}
        title="All caught up for today!"
        description={`You have reviewed ${reviewedCount} ${reviewedCount === 1 ? 'card' : 'cards'} this session across ${wordsList.length} saved words.`}
        actions={
          <Button
            label="Practice all cards ahead"
            variant="secondary"
            icon={<RotateCounterclockwise size={15} />}
            onClick={() => {
              setIsFlipped(false)
              onPracticeAhead()
            }}
          />
        }
      />
    )
  }

  return (
    <Stack gap={4}>
      <Stack
        direction="horizontal"
        justify="between"
        align="center"
        wrap="wrap"
        gap={2}
      >
        <Text type="supporting">
          {sessionQueue.length} {sessionQueue.length === 1 ? 'card' : 'cards'}{' '}
          remaining · {reviewedCount} reviewed this session
        </Text>
        <Stack direction="horizontal" gap={1.5} align="center">
          {ttsSupported && cardSpeakText ? (
            <IconButton
              label="Listen to pronunciation"
              tooltip="Listen (de-DE)"
              size="sm"
              variant={speakingText === cardSpeakText ? 'secondary' : 'ghost'}
              icon={<VolumeUp size={15} />}
              onClick={() => speak(cardSpeakText)}
            />
          ) : null}
          <Badge variant="neutral" label={currentPrompt.modeLabel} />
        </Stack>
      </Stack>

      <button
        type="button"
        onClick={() => setIsFlipped((f) => !f)}
        {...stylex.props(styles.flashcardButton)}
      >
        {!isFlipped ? (
          <>
            <Badge
              variant="info"
              label="Front · tap or press Space to reveal"
            />
            <div {...stylex.props(styles.cardPrompt)}>
              {currentPrompt.prompt}
            </div>
            {currentPrompt.hint ? (
              <Text type="supporting">{currentPrompt.hint}</Text>
            ) : null}
          </>
        ) : (
          <>
            <Badge variant="success" label="Answer" />
            <div {...stylex.props(styles.cardAnswer)}>
              {currentPrompt.answerPrimary}
            </div>
            <Text type="large" weight="medium">
              {currentPrompt.answerSecondary}
            </Text>
            {currentPrompt.grammarDetail ? (
              <Badge variant="purple" label={currentPrompt.grammarDetail} />
            ) : null}
            {currentPrompt.example ? (
              <div {...stylex.props(styles.exampleBox)}>
                <Text type="supporting">{currentPrompt.example}</Text>
              </div>
            ) : null}
          </>
        )}
      </button>

      {isFlipped ? (
        <Stack gap={3} align="center">
          {ttsSupported && currentPrompt.example ? (
            <Button
              label={
                speakingText === stripEnglishGloss(currentPrompt.example)
                  ? 'Stop example'
                  : 'Listen to example'
              }
              variant="ghost"
              size="sm"
              icon={<VolumeUp size={14} />}
              onClick={() => speak(stripEnglishGloss(currentPrompt.example!))}
            />
          ) : null}
          <Stack direction="horizontal" justify="center" gap={3} wrap="wrap">
            <Button
              label={`Again (${formatIntervalPreview(currentCard, 'again')})`}
              variant="destructive"
              size="lg"
              isDisabled={submittingRating}
              onClick={() => void triggerRate('again')}
            />
            <Button
              label={`Good (${formatIntervalPreview(currentCard, 'good')})`}
              variant="primary"
              size="lg"
              isDisabled={submittingRating}
              onClick={() => void triggerRate('good')}
            />
            <Button
              label={`Easy (${formatIntervalPreview(currentCard, 'easy')})`}
              variant="secondary"
              size="lg"
              icon={<Sparkles size={15} />}
              isDisabled={submittingRating}
              onClick={() => void triggerRate('easy')}
            />
          </Stack>
        </Stack>
      ) : (
        <Stack direction="horizontal" justify="center">
          <Button
            label="Show answer (Space)"
            variant="primary"
            size="lg"
            onClick={() => setIsFlipped(true)}
          />
        </Stack>
      )}
    </Stack>
  )
}
