import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeft,
  Book,
  ArrowRotateClockwise,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useState } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import { EntryReviewCard } from '../components/EntryReviewCard'
import {
  deleteEntryFn,
  getEntryDetailFn,
  retryEntryProcessingFn,
  type ClientEntry,
} from '../server/functions'

export const Route = createFileRoute('/journal/$entryId')({
  component: JournalEntryDetailPage,
})

function JournalEntryDetailPage() {
  const { entryId } = Route.useParams()
  const navigate = useNavigate()
  const { openDrawer, setCurrentEntryId } = useDictionary()

  const [entry, setEntry] = useState<ClientEntry | null>(null)
  const [savedTerms, setSavedTerms] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadEntry = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getEntryDetailFn({ data: { entryId } })
      setEntry(res.entry)
      setSavedTerms(res.savedTerms)
      setCurrentEntryId(res.entry ? res.entry.id : null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load entry')
    } finally {
      setLoading(false)
    }
  }, [entryId, setCurrentEntryId])

  useEffect(() => {
    void loadEntry()
    return () => {
      setCurrentEntryId(null)
    }
  }, [loadEntry, setCurrentEntryId])

  const handleRetry = async (id: string) => {
    const res = await retryEntryProcessingFn({ data: { entryId: id } })
    setEntry(res.entry)
  }

  const handleDelete = async (id: string) => {
    await deleteEntryFn({ data: { entryId: id } })
    await navigate({ to: '/journal' })
  }

  const formattedDate = entry
    ? new Date(`${entry.date}T12:00:00`).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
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
        <Button
          label="Back to journal"
          variant="ghost"
          size="sm"
          icon={<ArrowLeft size={15} />}
          onClick={() => void navigate({ to: '/journal' })}
        />

        <Button
          label="Look up word"
          variant="secondary"
          size="sm"
          icon={<Book size={15} />}
          onClick={() => openDrawer({ entryId })}
        />
      </Stack>

      {error ? (
        <Banner
          status="error"
          title="Could not load entry"
          description={error}
          endContent={
            <Button
              label="Reload"
              size="sm"
              variant="secondary"
              icon={<ArrowRotateClockwise size={14} />}
              onClick={() => void loadEntry()}
            />
          }
        />
      ) : null}

      {loading ? (
        <Card variant="muted">
          <Stack direction="horizontal" gap={3} align="center">
            <Spinner size="md" />
            <Text type="supporting">Loading entry...</Text>
          </Stack>
        </Card>
      ) : !entry ? (
        <EmptyState
          title="Entry not found"
          description="This journal entry does not exist or belongs to another account."
          actions={
            <Button
              label="Return to journal"
              variant="primary"
              onClick={() => void navigate({ to: '/journal' })}
            />
          }
        />
      ) : (
        <Stack gap={3}>
          <Heading level={1}>{formattedDate}</Heading>
          <EntryReviewCard
            entry={entry}
            savedTerms={savedTerms}
            onWordSaved={(terms) =>
              setSavedTerms((prev) => Array.from(new Set([...prev, ...terms])))
            }
            onRetryProcessing={handleRetry}
            onDeleteEntry={handleDelete}
            defaultExpanded
          />
        </Stack>
      )}
    </Stack>
  )
}
