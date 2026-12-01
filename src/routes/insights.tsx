import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { List, ListItem } from '@astryxdesign/core/List'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { colorVars, radiusVars } from '@astryxdesign/core/theme/tokens.stylex'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowRotateClockwise,
  BarChart,
  Fire,
  Microphone,
  Trash,
} from '@saman-icons/react/sharp-outline'
import { useEffect, useState } from 'react'
import { MicroDrillCard } from '../components/MicroDrillCard'
import { MistakeTrendsCard } from '../components/MistakeTrendsCard'
import { badgeVariantForCategory } from '../components/mistakeBadge'
import { MISTAKE_CATEGORY_META } from '../lib/mistakes'
import { formatDuration, getLocalDateString } from '../lib/recorder'
import { deleteMistakeFn } from '../server/entries'
import { getInsightsFn, type InsightsData } from '../server/insights'

const styles = stylex.create({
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
    borderRadius: radiusVars['--radius-inner'],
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
})

export const Route = createFileRoute('/insights')({
  loader: () => getInsightsFn({ data: { todayDate: getLocalDateString() } }),
  component: InsightsPage,
})

function InsightsPage() {
  const loaderData = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()
  const [clientData, setClientData] = useState<InsightsData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [deletingMistakeId, setDeletingMistakeId] = useState<string | null>(
    null,
  )
  const data = clientData ?? loaderData

  const handleDeleteExample = async (mistakeId: string) => {
    setDeletingMistakeId(mistakeId)
    setError(null)
    try {
      await deleteMistakeFn({ data: { mistakeId } })
      if (clientData) {
        const refreshed = await getInsightsFn({
          data: { todayDate: getLocalDateString() },
        })
        setClientData(refreshed)
      }
      void router.invalidate()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete correction',
      )
    } finally {
      setDeletingMistakeId(null)
    }
  }

  useEffect(() => {
    const clientToday = getLocalDateString()
    if (clientToday === loaderData.todayDate) {
      setClientData(null)
      return
    }
    void getInsightsFn({ data: { todayDate: clientToday } })
      .then((res) => setClientData(res))
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : 'Failed to load insights',
        ),
      )
  }, [loaderData.todayDate])

  const topCategoryItems = data.categoryTotals
    .filter((c) => c.count > 0)
    .slice(0, 5)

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
          <Grid columns={{ minWidth: 150, max: 4 }} gap={3}>
            <Card elevation="low">
              <Stack gap={1}>
                <Stack direction="horizontal" gap={1.5} align="center">
                  <Fire size={16} />
                  <Text type="supporting">Current streak</Text>
                </Stack>
                <Text type="display-2" weight="semibold" hasTabularNumbers>
                  {data.streaks.currentStreak}d
                </Text>
              </Stack>
            </Card>
            <Card elevation="low">
              <Stack gap={1}>
                <Text type="supporting">Days recorded</Text>
                <Text type="display-2" weight="semibold" hasTabularNumbers>
                  {data.streaks.daysRecorded}
                </Text>
              </Stack>
            </Card>
            <Card elevation="low">
              <Stack gap={1}>
                <Text type="supporting">Longest streak</Text>
                <Text type="display-2" weight="semibold" hasTabularNumbers>
                  {data.streaks.longestStreak}d
                </Text>
              </Stack>
            </Card>
            <Card elevation="low">
              <Stack gap={1}>
                <Text type="supporting">Time spoken</Text>
                <Text type="display-2" weight="semibold" hasTabularNumbers>
                  {formatDuration(data.totalSecondsSpoken)}
                </Text>
              </Stack>
            </Card>
          </Grid>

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
                <Text type="supporting" hasTabularNumbers>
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

          <MistakeTrendsCard
            categoryTotals={data.categoryTotals}
            weeklyTrends={data.weeklyTrends}
          />

          <MicroDrillCard categoryTotals={data.categoryTotals} />

          {topCategoryItems.length > 0 ? (
            <Card elevation="low">
              <Stack gap={4}>
                <Heading level={2}>Top mistake categories & examples</Heading>
                <Stack gap={4}>
                  {topCategoryItems.map((item, idx) => (
                    <Stack key={item.category} gap={2}>
                      {idx > 0 ? <Divider /> : null}
                      <Stack
                        direction="horizontal"
                        justify="between"
                        align="center"
                        gap={2}
                      >
                        <Badge
                          variant={badgeVariantForCategory(item.category)}
                          label={MISTAKE_CATEGORY_META[item.category].label}
                        />
                        <Text type="supporting" hasTabularNumbers>
                          {item.count}{' '}
                          {item.count === 1 ? 'occurrence' : 'occurrences'}
                        </Text>
                      </Stack>
                      <List hasDividers edge="flush">
                        {item.examples.map((ex) => (
                          <ListItem
                            key={ex.id}
                            itemKey={ex.id}
                            align="first-line"
                            label={
                              <Stack
                                direction="horizontal"
                                gap={1.5}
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
                            }
                            description={
                              <Text type="supporting">{ex.explanation}</Text>
                            }
                            endContent={
                              <IconButton
                                label="Delete correction"
                                tooltip="Delete correction"
                                size="sm"
                                variant="ghost"
                                icon={<Trash size={14} />}
                                isLoading={deletingMistakeId === ex.id}
                                onClick={() => void handleDeleteExample(ex.id)}
                              />
                            }
                          />
                        ))}
                      </List>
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
                <List hasDividers edge="flush">
                  {data.topWords.map((word) => (
                    <ListItem
                      key={word.id}
                      itemKey={word.id}
                      label={
                        <Stack
                          direction="horizontal"
                          gap={2}
                          align="center"
                          wrap="wrap"
                        >
                          <Text weight="semibold">{word.german}</Text>
                          <Text color="secondary">{word.english}</Text>
                        </Stack>
                      }
                      description={word.partOfSpeech}
                      endContent={
                        <Badge
                          variant="neutral"
                          label={`${word.lookupCount}×`}
                        />
                      }
                    />
                  ))}
                </List>
              )}
            </Stack>
          </Card>
        </Stack>
      )}
    </Stack>
  )
}
