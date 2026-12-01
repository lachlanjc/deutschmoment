import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { List, ListItem } from '@astryxdesign/core/List'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { colorVars } from '@astryxdesign/core/theme/tokens.stylex'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  CalendarDays,
  ChevronRight,
  Microphone,
} from '@saman-icons/react/sharp-outline'
import { useMemo } from 'react'
import { formatDuration } from '../lib/recorder'
import {
  getJournalEntriesFn,
  type JournalEntrySummary,
} from '../server/entries'

const styles = stylex.create({
  snippet: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.05rem',
    lineHeight: 1.55,
    color: colorVars['--color-text-secondary'],
  },
})

export const Route = createFileRoute('/journal/')({
  loader: () => getJournalEntriesFn(),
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
          variant="neutral"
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
  const { entries } = Route.useLoaderData()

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
        <Text type="supporting" hasTabularNumbers>
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'} across{' '}
          {groupedByDay.length} {groupedByDay.length === 1 ? 'day' : 'days'}
        </Text>
      </Stack>

      {groupedByDay.length === 0 ? (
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
              <Stack gap={1.5}>
                <Stack
                  direction="horizontal"
                  justify="between"
                  align="end"
                  gap={2}
                >
                  <Heading level={2}>{formatDayHeading(date)}</Heading>
                  <Text type="supporting" hasTabularNumbers>
                    {dayEntries.length}{' '}
                    {dayEntries.length === 1 ? 'entry' : 'entries'}
                  </Text>
                </Stack>
                <Divider />
              </Stack>

              <List hasDividers edge="flush" density="spacious">
                {dayEntries.map((entry) => (
                  <ListItem
                    key={entry.id}
                    itemKey={entry.id}
                    href={`/journal/${entry.id}`}
                    align="first-line"
                    label={
                      <Stack
                        direction="horizontal"
                        gap={2}
                        align="center"
                        wrap="wrap"
                      >
                        <Text weight="semibold">
                          {formatTime(entry.createdAt)}
                        </Text>
                        <Text type="supporting" hasTabularNumbers>
                          {formatDuration(entry.durationSeconds)}
                        </Text>
                      </Stack>
                    }
                    description={
                      <span {...stylex.props(styles.snippet)}>
                        {entry.snippet ||
                          'Audio recording — tap to view or process.'}
                      </span>
                    }
                    endContent={
                      <Stack direction="horizontal" gap={2} align="center">
                        {statusBadge(entry)}
                        <ChevronRight size={16} />
                      </Stack>
                    }
                  />
                ))}
              </List>
            </Stack>
          ))}
        </Stack>
      )}
    </Stack>
  )
}
