import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Stack } from '@astryxdesign/core/Stack'
import { createFileRoute, useNavigate, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import {
  ArrowLeft,
  ArrowRotateClockwise,
  Book,
} from '@saman-icons/react/sharp-outline'
import { useEffect, useState } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import { EntryReviewCard } from '../components/EntryReviewCard'
import {
  deleteEntryFn,
  getEntryDetailFn,
  retryEntryProcessingFn,
  type ClientEntry,
} from '../server/functions'

export const Route = createFileRoute('/journal/$entryId')({
  loader: ({ params }) => getEntryDetailFn({ data: { entryId: params.entryId } }),
  component: JournalEntryDetailPage,
  errorComponent: JournalEntryErrorView,
})

function JournalEntryErrorView({ error }: ErrorComponentProps) {
  const router = useRouter()
  const navigate = useNavigate()
  const message = error instanceof Error ? error.message : String(error)
  return (
    <Stack gap={4}>
      <Button
        label="Back to journal"
        variant="ghost"
        size="sm"
        icon={<ArrowLeft size={15} />}
        onClick={() => void navigate({ to: '/journal' })}
      />
      <Banner
        status="error"
        title="Could not load entry"
        description={message || 'Failed to load entry'}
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
    </Stack>
  )
}

function JournalEntryDetailPage() {
  const { entryId } = Route.useParams()
  const loaderData = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()
  const { openDrawer, setCurrentEntryId } = useDictionary()

  const [entry, setEntry] = useState<ClientEntry | null>(loaderData?.entry ?? null)
  const [savedTerms, setSavedTerms] = useState<string[]>(loaderData?.savedTerms ?? [])

  useEffect(() => {
    setEntry(loaderData?.entry ?? null)
    setSavedTerms(loaderData?.savedTerms ?? [])
  }, [loaderData])

  useEffect(() => {
    setCurrentEntryId(entry ? entry.id : null)
    return () => {
      setCurrentEntryId(null)
    }
  }, [entry, setCurrentEntryId])

  const handleRetry = async (id: string) => {
    const res = await retryEntryProcessingFn({ data: { entryId: id } })
    setEntry(res.entry)
    void router.invalidate()
  }

  const handleDelete = async (id: string) => {
    await deleteEntryFn({ data: { entryId: id } })
    void router.invalidate()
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

      {!entry ? (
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
            onWordSaved={(terms) => {
              setSavedTerms((prev) => Array.from(new Set([...prev, ...terms])))
              void router.invalidate()
            }}
            onRetryProcessing={handleRetry}
            onDeleteEntry={handleDelete}
            defaultExpanded
          />
        </Stack>
      )}
    </Stack>
  )
}
