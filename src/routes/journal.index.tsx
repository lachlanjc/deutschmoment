import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { colorVars, spacingVars } from '@astryxdesign/core/theme/tokens.stylex'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  CalendarDays,
  ChevronRight,
  Microphone,
  ArrowRotateClockwise,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { formatDuration } from '../lib/recorder'
import {
  getJournalEntriesFn,
  type JournalEntrySummary,
} from '../server/functions'

const styles = stylex.create({
  entryLink: {
    textDecoration: 'none',
    color: 'inherit',
    display: 'block',
  },
  snippet: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.05rem',
    lineHeight: 1.55,
    color: colorVars['--color-text-secondary'],
  },
  dayHeadingRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacingVars['--spacing-2'],
    paddingBottom: spacingVars['--spacing-1'],
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: colorVars['--color-border'],
  },
})

export const Route = createFileRoute('/journal/')({
  component: JournalPage,
})

function formatDayHeading(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00`)
  return dt.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatTime(createdAt: number): string {
  return new Date(createdAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function statusBadge(entry: JournalEntrySummary) {
  switch (entry.status) {
    case 'ready':
      return (
        <Badge
          variant="success"
          label={
            entry.mistakeCount === 0
              ? 'Ready · 0 notes'
              : `${entry.mistakeCount} ${entry.mistakeCount === 1 ? 'note' : 'notes'}`
          }
        />
      )
    case 'failed':
      return <Badge variant="error" label="Needs retry" />
    case 'transcribing':
      return <Badge variant="info" label="Transcribing" />
    case 'correcting':
      return <Badge variant="info" label="Correcting" />
    case 'uploaded':
      return <Badge variant="warning" label="Uploaded" />
  }
}

function JournalPage() {
  const navigate = useNavigate()
  const [entries, setEntries] = useState<JournalEntrySummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadJournal = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getJournalEntriesFn()
      setEntries(res.entries)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load journal')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadJournal()
  }, [loadJournal])

  const groupedByDay = useMemo(() => {
    const map = new Map<string, JournalEntrySummary[]>()
    for (const entry of entries) {
      const list = map.get(entry.date) ?? []
      list.push(entry)
      map.set(entry.date, list)
    }
    return Array.from(map.entries())
  }, [entries])

  return (
    <Stack gap={5}>
      <Stack
        direction="horizontal"
        justify="between"
        align="end"
        wrap="wrap"
        gap={2}
      >
        <Stack gap={1}>
          <Text type="supporting">Archive</Text>
          <Heading level={1}>Journal</Heading>
        </Stack>
        <Badge
          variant="neutral"
          label={`${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} across ${groupedByDay.length} ${groupedByDay.length === 1 ? 'day' : 'days'}`}
        />
      </Stack>

      {error ? (
        <Banner
          status="error"
          title="Could not load journal"
          description={error}
          endContent={
            <Button
              label="Retry"
              size="sm"
              variant="secondary"
              icon={<ArrowRotateClockwise size={14} />}
              onClick={() => void loadJournal()}
            />
          }
        />
      ) : null}

      {loading ? (
        <Card variant="muted">
          <Stack direction="horizontal" gap={3} align="center">
            <Spinner size="md" />
            <Text type="supporting">Opening your journal...</Text>
          </Stack>
        </Card>
      ) : groupedByDay.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={28} />}
          title="Your journal is empty"
          description="Record your first 5-minute German journal entry today."
          actions={
            <Button
              label="Go to today"
              variant="primary"
              icon={<Microphone size={16} />}
              onClick={() => void navigate({ to: '/' })}
            />
          }
        />
      ) : (
        <Stack gap={6}>
          {groupedByDay.map(([date, dayEntries]) => (
            <Stack key={date} gap={3}>
              <div {...stylex.props(styles.dayHeadingRow)}>
                <Heading level={2}>{formatDayHeading(date)}</Heading>
                <Text type="supporting">
                  {dayEntries.length}{' '}
                  {dayEntries.length === 1 ? 'entry' : 'entries'}
                </Text>
              </div>

              <Stack gap={3}>
                {dayEntries.map((entry) => (
                  <Link
                    key={entry.id}
                    to="/journal/$entryId"
                    params={{ entryId: entry.id }}
                    {...stylex.props(styles.entryLink)}
                  >
                    <Card elevation="low">
                      <Stack gap={2}>
                        <Stack
                          direction="horizontal"
                          justify="between"
                          align="center"
                          wrap="wrap"
                          gap={2}
                        >
                          <Stack
                            direction="horizontal"
                            gap={2}
                            align="center"
                            wrap="wrap"
                          >
                            <Text weight="semibold">
                              {formatTime(entry.createdAt)}
                            </Text>
                            <Badge
                              variant="neutral"
                              label={formatDuration(entry.durationSeconds)}
                            />
                            {statusBadge(entry)}
                          </Stack>
                          <ChevronRight size={18} />
                        </Stack>
                        <div {...stylex.props(styles.snippet)}>
                          {entry.snippet ||
                            'Audio recording — tap to view or process.'}
                        </div>
                      </Stack>
                    </Card>
                  </Link>
                ))}
              </Stack>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  )
}
