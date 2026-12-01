import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { colorVars } from '@astryxdesign/core/theme/tokens.stylex'
import {
  ArrowRight,
  ArrowRotateClockwise,
  CheckCircle,
  Sparkles,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useMemo, useState, type FormEvent } from 'react'
import { checkDrillAnswer, type MicroDrillSession } from '../lib/drill'
import { MISTAKE_CATEGORY_META, type MistakeCategory } from '../lib/mistakes'
import { useGermanSpeech } from '../lib/tts'
import { generateMicroDrillFn, type InsightsData } from '../server/functions'
import { badgeVariantForCategory } from './mistakeBadge'

const styles = stylex.create({
  drillPrompt: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.25rem',
    lineHeight: 1.55,
    color: colorVars['--color-text-primary'],
  },
  drillBlank: {
    fontWeight: 600,
    color: colorVars['--color-text-accent'],
    paddingInline: '4px',
  },
})

interface MicroDrillCardProps {
  categoryTotals: InsightsData['categoryTotals']
}

export function MicroDrillCard({ categoryTotals }: MicroDrillCardProps) {
  const drillCategories = useMemo(
    () => categoryTotals.filter((c) => c.count > 0).slice(0, 4),
    [categoryTotals],
  )
  const [selectedDrillCategory, setSelectedDrillCategory] =
    useState<MistakeCategory | null>(null)
  const activeDrillCategory =
    selectedDrillCategory &&
    drillCategories.some((c) => c.category === selectedDrillCategory)
      ? selectedDrillCategory
      : (drillCategories[0]?.category ?? null)

  const [drillSession, setDrillSession] = useState<MicroDrillSession | null>(
    null,
  )
  const [drillLoading, setDrillLoading] = useState(false)
  const [drillError, setDrillError] = useState<string | null>(null)
  const [drillIndex, setDrillIndex] = useState(0)
  const [drillInput, setDrillInput] = useState('')
  const [drillOutcome, setDrillOutcome] = useState<
    'pending' | 'correct' | 'incorrect' | 'revealed'
  >('pending')
  const [drillCorrectCount, setDrillCorrectCount] = useState(0)
  const [drillCompleted, setDrillCompleted] = useState(false)

  const {
    isSupported: ttsSupported,
    speakingText,
    speak,
    stop: stopSpeech,
  } = useGermanSpeech()

  if (drillCategories.length === 0 || !activeDrillCategory) {
    return null
  }

  const currentDrillItem =
    drillSession && !drillCompleted
      ? (drillSession.items[drillIndex] ?? null)
      : null

  const startDrill = async (categoryOverride?: MistakeCategory) => {
    const targetCategory = categoryOverride ?? activeDrillCategory
    if (!targetCategory || drillLoading) return
    stopSpeech()
    setSelectedDrillCategory(targetCategory)
    setDrillLoading(true)
    setDrillError(null)
    try {
      const session = await generateMicroDrillFn({
        data: { category: targetCategory },
      })
      setDrillSession(session)
      setDrillIndex(0)
      setDrillInput('')
      setDrillOutcome('pending')
      setDrillCorrectCount(0)
      setDrillCompleted(false)
    } catch (err) {
      setDrillError(
        err instanceof Error ? err.message : 'Failed to generate practice drill',
      )
    } finally {
      setDrillLoading(false)
    }
  }

  const handleSubmitDrill = (e: FormEvent) => {
    e.preventDefault()
    if (!currentDrillItem || drillOutcome !== 'pending') return
    const ok = checkDrillAnswer(drillInput, currentDrillItem.answer)
    setDrillOutcome(ok ? 'correct' : 'incorrect')
    if (ok) {
      setDrillCorrectCount((c) => c + 1)
    }
  }

  const handleRevealDrill = () => {
    if (!currentDrillItem || drillOutcome !== 'pending') return
    setDrillOutcome('revealed')
  }

  const handleNextDrill = () => {
    if (!drillSession) return
    stopSpeech()
    if (drillIndex + 1 < drillSession.items.length) {
      setDrillIndex((idx) => idx + 1)
      setDrillInput('')
      setDrillOutcome('pending')
    } else {
      setDrillCompleted(true)
    }
  }

  return (
    <Card elevation="low">
      <Stack gap={4}>
        <Stack
          direction="horizontal"
          justify="between"
          align="center"
          wrap="wrap"
          gap={2}
        >
          <Stack gap={0.5}>
            <Heading level={2}>Targeted practice drill</Heading>
            <Text type="supporting">
              Fill-in-the-blank practice built from your recent mistakes.
            </Text>
          </Stack>
          <Stack direction="horizontal" gap={1.5} wrap="wrap">
            {drillCategories.map((cat) => (
              <Button
                key={cat.category}
                label={`${MISTAKE_CATEGORY_META[cat.category].shortLabel} (${cat.count})`}
                size="sm"
                variant={
                  activeDrillCategory === cat.category ? 'primary' : 'secondary'
                }
                isDisabled={drillLoading}
                onClick={() => {
                  setSelectedDrillCategory(cat.category)
                  setDrillSession(null)
                  setDrillCompleted(false)
                  setDrillError(null)
                  stopSpeech()
                }}
              />
            ))}
          </Stack>
        </Stack>

        {drillError ? (
          <Banner
            status="error"
            title="Could not generate drill"
            description={drillError}
          />
        ) : null}

        {drillLoading ? (
          <Card variant="muted">
            <Stack direction="horizontal" gap={3} align="center">
              <Spinner size="md" />
              <Text type="supporting">
                Building a 5-sentence drill from your recent mistakes...
              </Text>
            </Stack>
          </Card>
        ) : !drillSession ? (
          <Stack
            direction="horizontal"
            justify="between"
            align="center"
            wrap="wrap"
            gap={3}
          >
            <Text type="body">
              Generate 5 fill-in-the-blank sentences from your recent{' '}
              {MISTAKE_CATEGORY_META[activeDrillCategory].label.toLowerCase()}{' '}
              corrections.
            </Text>
            <Button
              label="Start 5-sentence drill"
              variant="primary"
              icon={<Sparkles size={15} />}
              onClick={() => void startDrill(activeDrillCategory)}
            />
          </Stack>
        ) : drillCompleted ? (
          <Stack gap={3}>
            <Banner
              status="success"
              title={`Drill complete — ${drillCorrectCount} of ${drillSession.items.length} correct`}
              description={`Practiced ${MISTAKE_CATEGORY_META[drillSession.category].label.toLowerCase()} patterns from your recent journal entries.`}
            />
            <Stack direction="horizontal" gap={2} wrap="wrap">
              <Button
                label="Generate new drill"
                variant="primary"
                icon={<Sparkles size={15} />}
                onClick={() => void startDrill(drillSession.category)}
              />
              <Button
                label="Replay same drill"
                variant="secondary"
                icon={<ArrowRotateClockwise size={14} />}
                onClick={() => {
                  stopSpeech()
                  setDrillIndex(0)
                  setDrillInput('')
                  setDrillOutcome('pending')
                  setDrillCorrectCount(0)
                  setDrillCompleted(false)
                }}
              />
            </Stack>
          </Stack>
        ) : currentDrillItem ? (
          <Stack gap={4}>
            <Stack
              direction="horizontal"
              justify="between"
              align="center"
              wrap="wrap"
              gap={2}
            >
              <Stack direction="horizontal" gap={1.5} align="center">
                <Badge
                  variant="neutral"
                  label={`${drillIndex + 1} / ${drillSession.items.length}`}
                />
                <Badge
                  variant={badgeVariantForCategory(drillSession.category)}
                  label={MISTAKE_CATEGORY_META[drillSession.category].label}
                />
              </Stack>
              <Button
                label="Restart"
                size="sm"
                variant="ghost"
                onClick={() => {
                  stopSpeech()
                  setDrillSession(null)
                  setDrillCompleted(false)
                }}
              />
            </Stack>

            <Stack gap={1.5}>
              <div {...stylex.props(styles.drillPrompt)}>
                {currentDrillItem.prompt
                  .split('___')
                  .map((part, partIdx, parts) => (
                    <span key={partIdx}>
                      {part}
                      {partIdx < parts.length - 1 ? (
                        <span {...stylex.props(styles.drillBlank)}>
                          {drillOutcome === 'pending'
                            ? '_____'
                            : currentDrillItem.answer}
                        </span>
                      ) : null}
                    </span>
                  ))}
              </div>
              <Text type="supporting">Cue: {currentDrillItem.englishCue}</Text>
            </Stack>

            {drillOutcome === 'pending' ? (
              <form onSubmit={handleSubmitDrill}>
                <Stack gap={3}>
                  <TextInput
                    label="Your answer"
                    placeholder="Type the missing German word or phrase..."
                    value={drillInput}
                    onChange={setDrillInput}
                    hasAutoFocus
                  />
                  <Stack direction="horizontal" gap={2} wrap="wrap">
                    <Button
                      type="submit"
                      label="Check answer"
                      variant="primary"
                      isDisabled={!drillInput.trim()}
                    />
                    <Button
                      label="Reveal"
                      variant="ghost"
                      onClick={handleRevealDrill}
                    />
                  </Stack>
                </Stack>
              </form>
            ) : (
              <Stack gap={3}>
                <Banner
                  status={drillOutcome === 'correct' ? 'success' : 'warning'}
                  title={
                    drillOutcome === 'correct'
                      ? `Correct: ${currentDrillItem.answer}`
                      : `Expected: ${currentDrillItem.answer}`
                  }
                  description={currentDrillItem.explanation}
                  endContent={
                    ttsSupported ? (
                      <IconButton
                        label="Listen to full sentence"
                        tooltip="Listen (de-DE)"
                        size="sm"
                        variant={
                          speakingText === currentDrillItem.fullSentence
                            ? 'secondary'
                            : 'ghost'
                        }
                        icon={<VolumeUp size={15} />}
                        onClick={() => speak(currentDrillItem.fullSentence)}
                      />
                    ) : undefined
                  }
                >
                  <Text type="body" weight="medium">
                    {currentDrillItem.fullSentence}
                  </Text>
                </Banner>
                <Stack direction="horizontal" gap={2}>
                  <Button
                    label={
                      drillIndex + 1 < drillSession.items.length
                        ? 'Next sentence'
                        : 'Finish drill'
                    }
                    variant="primary"
                    icon={
                      drillIndex + 1 < drillSession.items.length ? (
                        <ArrowRight size={14} />
                      ) : (
                        <CheckCircle size={14} />
                      )
                    }
                    onClick={handleNextDrill}
                  />
                </Stack>
              </Stack>
            )}
          </Stack>
        ) : null}
      </Stack>
    </Card>
  )
}
