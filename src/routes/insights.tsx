import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import { createFileRoute, useNavigate, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import {
  ArrowRight,
  BarChart,
  CheckCircle,
  Fire,
  Microphone,
  ArrowRotateClockwise,
  Sparkles,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { badgeVariantForCategory } from '../components/EntryReviewCard'
import { checkDrillAnswer, type MicroDrillSession } from '../lib/drill'
import { MISTAKE_CATEGORY_META, type MistakeCategory } from '../lib/mistakes'
import { formatDuration, getLocalDateString } from '../lib/recorder'
import { useGermanSpeech } from '../lib/tts'
import {
  generateMicroDrillFn,
  getInsightsFn,
  type InsightsData,
} from '../server/functions'

const styles = stylex.create({
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: spacingVars['--spacing-3'],
    '@media (min-width: 768px)': {
      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    },
  },
  statValue: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '2rem',
    fontWeight: 600,
    lineHeight: 1.15,
    color: colorVars['--color-text-primary'],
  },
  stripGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(14, minmax(0, 1fr))',
    gap: '6px',
    '@media (min-width: 768px)': {
      gridTemplateColumns: 'repeat(28, minmax(0, 1fr))',
    },
  },
  stripCell: {
    aspectRatio: '1 / 1',
    borderRadius: '5px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-border'],
    backgroundColor: colorVars['--color-background-muted'],
  },
  stripCellActive: {
    backgroundColor: colorVars['--color-accent'],
    borderColor: colorVars['--color-accent'],
  },
  stripCellMulti: {
    backgroundColor: colorVars['--color-success'],
    borderColor: colorVars['--color-success'],
  },
  barTrack: {
    width: '100%',
    height: '8px',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-background-muted'],
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
  },
  exampleRow: {
    paddingBlock: spacingVars['--spacing-2'],
    paddingInline: spacingVars['--spacing-3'],
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: colorVars['--color-background-muted'],
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  originalText: {
    textDecoration: 'line-through',
    color: colorVars['--color-text-error'],
    fontFamily: 'var(--font-family-serif)',
  },
  correctedText: {
    fontWeight: 600,
    color: colorVars['--color-text-success'],
    fontFamily: 'var(--font-family-serif)',
  },
  legendSwatch: {
    width: '10px',
    height: '10px',
    borderRadius: radiusVars['--radius-full'],
    display: 'inline-block',
  },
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

const SERIES_COLORS = [
  'var(--color-accent)',
  'var(--color-info)',
  'var(--color-warning)',
  'var(--color-success)',
]

export const Route = createFileRoute('/insights')({
  loader: () => getInsightsFn({ data: { todayDate: getLocalDateString() } }),
  component: InsightsPage,
  errorComponent: InsightsErrorView,
})

function InsightsErrorView({ error }: ErrorComponentProps) {
  const router = useRouter()
  const message = error instanceof Error ? error.message : String(error)
  return (
    <Banner
      status="error"
      title="Could not load insights"
      description={message || 'Failed to load insights'}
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

function InsightsPage() {
  const loaderData = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()
  const [data, setData] = useState<InsightsData>(loaderData)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setData(loaderData)
  }, [loaderData])

  useEffect(() => {
    const clientToday = getLocalDateString()
    if (clientToday !== loaderData.todayDate) {
      void getInsightsFn({ data: { todayDate: clientToday } })
        .then((res) => setData(res))
        .catch((err) =>
          setError(
            err instanceof Error ? err.message : 'Failed to load insights',
          ),
        )
    }
  }, [loaderData.todayDate])

  const topTrendCategories = useMemo<MistakeCategory[]>(() => {
    if (!data) return []
    return data.categoryTotals
      .filter((c) => c.count > 0)
      .slice(0, 4)
      .map((c) => c.category)
  }, [data])

  const maxWeeklyCount = useMemo(() => {
    if (!data || topTrendCategories.length === 0) return 1
    let max = 1
    for (const bucket of data.weeklyTrends) {
      for (const cat of topTrendCategories) {
        if ((bucket.counts[cat] ?? 0) > max) {
          max = bucket.counts[cat]
        }
      }
    }
    return max
  }, [data, topTrendCategories])

  const maxCategoryCount = useMemo(() => {
    if (!data || data.categoryTotals.length === 0) return 1
    return Math.max(1, data.categoryTotals[0].count)
  }, [data])

  const drillCategories = useMemo(
    () => data.categoryTotals.filter((c) => c.count > 0).slice(0, 4),
    [data.categoryTotals],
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
    <Stack gap={5}>
      <Stack gap={1}>
        <Text type="supporting">Patterns & progress</Text>
        <Heading level={1}>Insights</Heading>
      </Stack>

      {error ? (
        <Banner
          status="error"
          title="Could not load insights"
          description={error}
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
      ) : null}

      {data.totalEntries === 0 ? (
        <EmptyState
          icon={<BarChart size={28} />}
          title="No insights yet"
          description="Record a couple of journal entries and look up words to unlock streaks, mistake trends, and personal examples."
          actions={
            <Button
              label="Record today’s entry"
              variant="primary"
              icon={<Microphone size={16} />}
              onClick={() => void navigate({ to: '/' })}
            />
          }
        />
      ) : (
        <Stack gap={5}>
          <div {...stylex.props(styles.statsGrid)}>
            <Card elevation="low">
              <Stack gap={1}>
                <Stack direction="horizontal" gap={1.5} align="center">
                  <Fire size={16} />
                  <Text type="supporting">Current streak</Text>
                </Stack>
                <div {...stylex.props(styles.statValue)}>
                  {data.streaks.currentStreak}d
                </div>
              </Stack>
            </Card>
            <Card elevation="low">
              <Stack gap={1}>
                <Text type="supporting">Days recorded</Text>
                <div {...stylex.props(styles.statValue)}>
                  {data.streaks.daysRecorded}
                </div>
              </Stack>
            </Card>
            <Card elevation="low">
              <Stack gap={1}>
                <Text type="supporting">Longest streak</Text>
                <div {...stylex.props(styles.statValue)}>
                  {data.streaks.longestStreak}d
                </div>
              </Stack>
            </Card>
            <Card elevation="low">
              <Stack gap={1}>
                <Text type="supporting">Time spoken</Text>
                <div {...stylex.props(styles.statValue)}>
                  {formatDuration(data.totalSecondsSpoken)}
                </div>
              </Stack>
            </Card>
          </div>

          <Card elevation="low">
            <Stack gap={3}>
              <Stack
                direction="horizontal"
                justify="between"
                align="center"
                wrap="wrap"
                gap={2}
              >
                <Heading level={3}>Last 28 days</Heading>
                <Text type="supporting">
                  {data.totalEntries} total recordings
                </Text>
              </Stack>
              <div {...stylex.props(styles.stripGrid)}>
                {data.activityStrip.map((day) => (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.count} ${day.count === 1 ? 'recording' : 'recordings'}`}
                    {...stylex.props(
                      styles.stripCell,
                      day.count === 1 && styles.stripCellActive,
                      day.count > 1 && styles.stripCellMulti,
                    )}
                  />
                ))}
              </div>
            </Stack>
          </Card>

          <Card elevation="low">
            <Stack gap={4}>
              <Stack
                direction="horizontal"
                justify="between"
                align="center"
                wrap="wrap"
                gap={2}
              >
                <Heading level={2}>Mistake types over time</Heading>
                <Stack direction="horizontal" gap={3} wrap="wrap">
                  {topTrendCategories.map((cat, idx) => (
                    <Stack
                      key={cat}
                      direction="horizontal"
                      gap={1.5}
                      align="center"
                    >
                      <span
                        {...stylex.props(styles.legendSwatch)}
                        style={{
                          backgroundColor:
                            SERIES_COLORS[idx % SERIES_COLORS.length],
                        }}
                      />
                      <Text type="supporting">
                        {MISTAKE_CATEGORY_META[cat].shortLabel}
                      </Text>
                    </Stack>
                  ))}
                </Stack>
              </Stack>

              {topTrendCategories.length === 0 ? (
                <Text type="supporting">
                  No flagged mistakes yet — record and analyze entries to chart
                  trends over time.
                </Text>
              ) : (
                <svg
                  viewBox="0 0 600 190"
                  role="img"
                  aria-label="Weekly mistake categories chart"
                  style={{ width: '100%', height: 'auto', display: 'block' }}
                >
                  {[0, 0.5, 1].map((ratio) => {
                    const y = 20 + (1 - ratio) * 130
                    return (
                      <line
                        key={ratio}
                        x1={32}
                        y1={y}
                        x2={585}
                        y2={y}
                        stroke="var(--color-border)"
                        strokeDasharray="3 3"
                      />
                    )
                  })}

                  {data.weeklyTrends.map((bucket, weekIdx) => {
                    const groupX = 48 + weekIdx * 90
                    const barWidth = 14
                    return (
                      <g key={bucket.weekStart}>
                        {topTrendCategories.map((cat, catIdx) => {
                          const count = bucket.counts[cat] ?? 0
                          const height = (count / maxWeeklyCount) * 126
                          const x = groupX + catIdx * (barWidth + 3)
                          const y = 150 - height
                          return (
                            <rect
                              key={cat}
                              x={x}
                              y={y}
                              width={barWidth}
                              height={Math.max(2, height)}
                              rx={3}
                              fill={
                                SERIES_COLORS[catIdx % SERIES_COLORS.length]
                              }
                              opacity={count === 0 ? 0.2 : 0.92}
                            >
                              <title>
                                {bucket.weekLabel} ·{' '}
                                {MISTAKE_CATEGORY_META[cat].label}: {count}
                              </title>
                            </rect>
                          )
                        })}
                        <text
                          x={
                            groupX +
                            (topTrendCategories.length * (barWidth + 3)) / 2 -
                            2
                          }
                          y={174}
                          textAnchor="middle"
                          fontSize="11"
                          fill="var(--color-text-secondary)"
                        >
                          {bucket.weekLabel}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )}

              <Divider />

              <Stack gap={3}>
                <Text type="label" color="secondary">
                  All categories
                </Text>
                {data.categoryTotals
                  .filter((item) => item.count > 0)
                  .map((item) => (
                    <Stack key={item.category} gap={1}>
                      <Stack
                        direction="horizontal"
                        justify="between"
                        align="center"
                      >
                        <Text weight="medium">
                          {MISTAKE_CATEGORY_META[item.category].label}
                        </Text>
                        <Text type="supporting" hasTabularNumbers>
                          {item.count}
                        </Text>
                      </Stack>
                      <div {...stylex.props(styles.barTrack)}>
                        <div
                          {...stylex.props(styles.barFill)}
                          style={{
                            width: `${Math.round((item.count / maxCategoryCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </Stack>
                  ))}
              </Stack>
            </Stack>
          </Card>

          {drillCategories.length > 0 && activeDrillCategory ? (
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
                      Fill-in-the-blank practice built from your recent
                      mistakes.
                    </Text>
                  </Stack>
                  <Stack direction="horizontal" gap={1.5} wrap="wrap">
                    {drillCategories.map((cat) => (
                      <Button
                        key={cat.category}
                        label={`${MISTAKE_CATEGORY_META[cat.category].shortLabel} (${cat.count})`}
                        size="sm"
                        variant={
                          activeDrillCategory === cat.category
                            ? 'primary'
                            : 'secondary'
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
                      {MISTAKE_CATEGORY_META[
                        activeDrillCategory
                      ].label.toLowerCase()}{' '}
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
                          variant={badgeVariantForCategory(
                            drillSession.category,
                          )}
                          label={
                            MISTAKE_CATEGORY_META[drillSession.category].label
                          }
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
                      <Text type="supporting">
                        Cue: {currentDrillItem.englishCue}
                      </Text>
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
                          status={
                            drillOutcome === 'correct' ? 'success' : 'warning'
                          }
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
                                onClick={() =>
                                  speak(currentDrillItem.fullSentence)
                                }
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
          ) : null}

          {data.categoryTotals.some((c) => c.count > 0) ? (
            <Card elevation="low">
              <Stack gap={4}>
                <Heading level={2}>Top mistake categories & examples</Heading>
                <Stack gap={4}>
                  {data.categoryTotals
                    .filter((c) => c.count > 0)
                    .slice(0, 5)
                    .map((item) => (
                      <Stack key={item.category} gap={2}>
                        <Stack
                          direction="horizontal"
                          justify="between"
                          align="center"
                        >
                          <Badge
                            variant={badgeVariantForCategory(item.category)}
                            label={MISTAKE_CATEGORY_META[item.category].label}
                          />
                          <Text type="supporting">
                            {item.count} occurrences
                          </Text>
                        </Stack>
                        {item.examples.map((ex) => (
                          <div key={ex.id} {...stylex.props(styles.exampleRow)}>
                            <Stack
                              direction="horizontal"
                              gap={2}
                              align="center"
                              wrap="wrap"
                            >
                              <span {...stylex.props(styles.originalText)}>
                                {ex.original}
                              </span>
                              <ArrowRight size={13} />
                              <span {...stylex.props(styles.correctedText)}>
                                {ex.correction}
                              </span>
                            </Stack>
                            <Text type="supporting">{ex.explanation}</Text>
                          </div>
                        ))}
                      </Stack>
                    ))}
                </Stack>
              </Stack>
            </Card>
          ) : null}

          <Card elevation="low">
            <Stack gap={3}>
              <Stack direction="horizontal" justify="between" align="center">
                <Heading level={2}>Most looked-up words</Heading>
                <Button
                  label="Review deck"
                  size="sm"
                  variant="ghost"
                  onClick={() => void navigate({ to: '/words' })}
                />
              </Stack>

              {data.topWords.length === 0 ? (
                <Text type="supporting">
                  Words you look up in the dictionary drawer will appear here
                  ranked by lookup count.
                </Text>
              ) : (
                <Stack gap={2}>
                  {data.topWords.map((word) => (
                    <Stack
                      key={word.id}
                      direction="horizontal"
                      justify="between"
                      align="center"
                      gap={2}
                    >
                      <Stack
                        direction="horizontal"
                        gap={2}
                        align="center"
                        wrap="wrap"
                      >
                        <Text weight="semibold">{word.german}</Text>
                        <Text type="supporting">{word.english}</Text>
                        <Badge variant="neutral" label={word.partOfSpeech} />
                      </Stack>
                      <Badge variant="info" label={`${word.lookupCount}×`} />
                    </Stack>
                  ))}
                </Stack>
              )}
            </Stack>
          </Card>
        </Stack>
      )}
    </Stack>
  )
}
