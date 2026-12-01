import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Stack } from '@astryxdesign/core/Stack'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { ArrowLeft, Book } from '@saman-icons/react/sharp-outline'
import { useEffect } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import { EntryReviewCard } from '../components/EntryReviewCard'
import {
  deleteEntryFn,
  getEntryDetailFn,
  retryEntryProcessingFn,
} from '../server/functions'

export const Route = createFileRoute('/journal/$entryId')({
  loader: ({ params }) => getEntryDetailFn({ data: { entryId: params.entryId } }),
  component: JournalEntryDetailPage,
})

function JournalEntryDetailPage() {
  const { entryId } = Route.useParams()
  const loaderData = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()
  const { openDrawer, setCurrentEntryId } = useDictionary()

  const entry = loaderData?.entry ?? null
  const savedTerms = loaderData?.savedTerms ?? []

  useEffect(() => {
    setCurrentEntryId(entry ? entry.id : null)
    return () => {
      setCurrentEntryId(null)
    }
  }, [entry, setCurrentEntryId])

  const handleRetry = async (id: string) => {
    await retryEntryProcessingFn({ data: { entryId: id } })
    await router.invalidate()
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
            onWordSaved={() => {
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
