import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Blockquote } from '@astryxdesign/core/Blockquote'
import { Button } from '@astryxdesign/core/Button'
import { Center } from '@astryxdesign/core/Center'
import { ClickableCard } from '@astryxdesign/core/ClickableCard'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Kbd } from '@astryxdesign/core/Kbd'
import { Stack, StackItem } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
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
import type { WordItem } from '../server/words'

const styles = stylex.create({
  scene: {
    perspective: '1200px',
  },
  flipper: {
    display: 'grid',
    transformStyle: 'preserve-3d',
    transitionProperty: 'transform',
    transitionDuration: {
      default: '500ms',
      '@media (prefers-reduced-motion: reduce)': '0ms',
    },
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
    transform: 'rotateY(0deg)',
  },
  flipperFlipped: {
    transform: 'rotateY(180deg)',
  },
  face: {
    gridRowStart: 1,
    gridColumnStart: 1,
    backfaceVisibility: 'hidden',
    minWidth: 0,
  },
  faceFront: {
    transform: 'rotateY(0deg)',
  },
  faceBack: {
    transform: 'rotateY(180deg)',
  },
  faceHidden: {
    pointerEvents: 'none',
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
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null)

  const wordById = useMemo(() => {
    const map = new Map<string, WordItem>()
    for (const w of wordsList) map.set(w.id, w)
    return map
  }, [wordsList])

  const currentCard =
    sessionQueue.length > 0 ? (wordById.get(sessionQueue[0]) ?? null) : null
  const isFlipped = currentCard ? flippedCardId === currentCard.id : false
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
  }, [currentCard?.id, stop])

  const toggleFlip = useCallback(() => {
    if (!currentCard) return
    setFlippedCardId((prev) =>
      prev === currentCard.id ? null : currentCard.id,
    )
  }, [currentCard])

  const triggerRate = useCallback(
    async (rating: SrsRating) => {
      if (!currentCard || submittingRating) return
      const succeeded = await onRate(currentCard.id, rating)
      if (succeeded) {
        setFlippedCardId(null)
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
        toggleFlip()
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
  }, [currentCard, isActive, isFlipped, toggleFlip, triggerRate])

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
              setFlippedCardId(null)
              onPracticeAhead()
            }}
          />
        }
      />
    )
  }

  const exampleSpeechText = currentPrompt.example
    ? stripEnglishGloss(currentPrompt.example)
    : ''

  return (
    <Stack gap={4}>
      <Stack
        direction="horizontal"
        justify="between"
        align="center"
        wrap="wrap"
        gap={2}
      >
        <Text type="supporting" hasTabularNumbers>
          {sessionQueue.length} {sessionQueue.length === 1 ? 'card' : 'cards'}{' '}
          remaining · {reviewedCount} reviewed
        </Text>
        <Stack direction="horizontal" gap={2} align="center">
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

      <div {...stylex.props(styles.scene)}>
        <div
          key={currentCard.id}
          {...stylex.props(styles.flipper, isFlipped && styles.flipperFlipped)}
        >
          <div
            aria-hidden={isFlipped}
            inert={isFlipped}
            {...stylex.props(
              styles.face,
              styles.faceFront,
              isFlipped && styles.faceHidden,
            )}
          >
            <ClickableCard
              label="Reveal answer"
              onClick={toggleFlip}
              padding={6}
              elevation="low"
              height="100%"
            >
              <Center minHeight={240} width="100%" height="100%">
                <Stack gap={3} align="center" maxWidth={540} width="100%">
                  <Heading level={2} type="display-2" justify="center">
                    {currentPrompt.prompt}
                  </Heading>
                  {currentPrompt.hint ? (
                    <Text type="supporting" justify="center">
                      {currentPrompt.hint}
                    </Text>
                  ) : null}
                </Stack>
              </Center>
            </ClickableCard>
          </div>

          <div
            aria-hidden={!isFlipped}
            inert={!isFlipped}
            {...stylex.props(
              styles.face,
              styles.faceBack,
              !isFlipped && styles.faceHidden,
            )}
          >
            <ClickableCard
              label="Flip card back to prompt"
              onClick={toggleFlip}
              padding={6}
              elevation="low"
              height="100%"
            >
              <Center minHeight={240} width="100%" height="100%">
                <Stack gap={3} align="center" maxWidth={540} width="100%">
                  <Heading
                    level={2}
                    type="display-2"
                    color="accent"
                    justify="center"
                  >
                    {currentPrompt.answerPrimary}
                  </Heading>
                  <Text type="large" weight="medium" justify="center">
                    {currentPrompt.answerSecondary}
                  </Text>
                  {currentPrompt.grammarDetail ? (
                    <Text type="supporting" justify="center">
                      {currentPrompt.grammarDetail}
                    </Text>
                  ) : null}
                  {currentPrompt.example ? (
                    <Blockquote>
                      <Stack
                        direction="horizontal"
                        align="start"
                        justify="between"
                        gap={2}
                      >
                        <StackItem size="fill">
                          <Text type="body">{currentPrompt.example}</Text>
                        </StackItem>
                        {ttsSupported ? (
                          <IconButton
                            label={
                              speakingText === exampleSpeechText
                                ? 'Stop example'
                                : 'Listen to example'
                            }
                            tooltip="Listen to example (de-DE)"
                            size="sm"
                            variant={
                              speakingText === exampleSpeechText
                                ? 'secondary'
                                : 'ghost'
                            }
                            icon={<VolumeUp size={14} />}
                            onClick={(e) => {
                              e.stopPropagation()
                              speak(exampleSpeechText)
                            }}
                          />
                        ) : null}
                      </Stack>
                    </Blockquote>
                  ) : null}
                </Stack>
              </Center>
            </ClickableCard>
          </div>
        </div>
      </div>

      {isFlipped ? (
        <Stack direction="horizontal" justify="center" gap={2} wrap="wrap">
          <Button
            label={`Again (${formatIntervalPreview(currentCard, 'again')})`}
            variant="destructive"
            size="lg"
            endContent={<Kbd keys="1" />}
            isDisabled={submittingRating}
            onClick={() => void triggerRate('again')}
          />
          <Button
            label={`Good (${formatIntervalPreview(currentCard, 'good')})`}
            variant="primary"
            size="lg"
            endContent={<Kbd keys="2" />}
            isDisabled={submittingRating}
            onClick={() => void triggerRate('good')}
          />
          <Button
            label={`Easy (${formatIntervalPreview(currentCard, 'easy')})`}
            variant="secondary"
            size="lg"
            icon={<Sparkles size={15} />}
            endContent={<Kbd keys="3" />}
            isDisabled={submittingRating}
            onClick={() => void triggerRate('easy')}
          />
        </Stack>
      ) : (
        <Stack direction="horizontal" justify="center">
          <Button
            label="Show answer"
            variant="primary"
            size="lg"
            endContent={<Kbd keys="Space" />}
            onClick={() => setFlippedCardId(currentCard.id)}
          />
        </Stack>
      )}
    </Stack>
  )
}
