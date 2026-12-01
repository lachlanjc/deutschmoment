import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Stack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import { ArrowRotateClockwise, Book } from '@saman-icons/react/sharp-outline'
import {
  createFileRoute,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import { FlashcardSession } from '../components/FlashcardSession'
import { WordsLibrary } from '../components/WordsLibrary'
import { isWordDue, type SrsRating } from '../lib/srs'
import {
  deleteWordFn,
  getWordsFn,
  reviewWordFn,
  type WordItem,
} from '../server/functions'

export const Route = createFileRoute('/words')({
  loader: () => getWordsFn(),
  component: WordsPage,
  errorComponent: WordsErrorView,
})

function WordsErrorView({ error }: ErrorComponentProps) {
  const router = useRouter()
  const message = error instanceof Error ? error.message : String(error)
  return (
    <Banner
      status="error"
      title="Something went wrong"
      description={message || 'Failed to load words'}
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

function WordsPage() {
  const loaderData = Route.useLoaderData()
  const router = useRouter()
  const navigate = useNavigate()
  const { openDrawer, isOpen: drawerOpen } = useDictionary()
  const [activeTab, setActiveTab] = useState<'flashcards' | 'words'>(
    'flashcards',
  )
  const [wordsList, setWordsList] = useState<WordItem[]>(loaderData.words)
  const [loadedAt, setLoadedAt] = useState<number>(loaderData.loadedAt)
  const [error, setError] = useState<string | null>(null)

  const [sessionQueue, setSessionQueue] = useState<string[]>(() =>
    loaderData.words
      .filter((w) => isWordDue(w.dueAt, loaderData.loadedAt))
      .map((w) => w.id),
  )
  const [submittingRating, setSubmittingRating] = useState(false)
  const [reviewedCount, setReviewedCount] = useState(0)

  useEffect(() => {
    setWordsList(loaderData.words)
    setLoadedAt(loaderData.loadedAt)
    setSessionQueue(
      loaderData.words
        .filter((w) => isWordDue(w.dueAt, loaderData.loadedAt))
        .map((w) => w.id),
    )
  }, [loaderData])

  // Refresh word list when dictionary drawer closes in case new words were added
  const prevDrawerOpenRef = useRef(drawerOpen)
  useEffect(() => {
    if (prevDrawerOpenRef.current && !drawerOpen) {
      void router.invalidate()
    }
    prevDrawerOpenRef.current = drawerOpen
  }, [drawerOpen, router])

  const dueCount = useMemo(
    () => wordsList.filter((w) => isWordDue(w.dueAt, loadedAt)).length,
    [loadedAt, wordsList],
  )

  const handleRate = useCallback(
    async (wordId: string, rating: SrsRating): Promise<boolean> => {
      if (submittingRating) return false
      setSubmittingRating(true)
      setError(null)
      try {
        const res = await reviewWordFn({
          data: { wordId, rating },
        })
        setWordsList((prev) =>
          prev.map((w) => (w.id === res.word.id ? res.word : w)),
        )
        setReviewedCount((c) => c + 1)
        setSessionQueue((prev) => {
          const rest = prev.slice(1)
          if (rating === 'again') {
            const insertAt = Math.min(2, rest.length)
            return [
              ...rest.slice(0, insertAt),
              wordId,
              ...rest.slice(insertAt),
            ]
          }
          return rest
        })
        return true
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to record review')
        return false
      } finally {
        setSubmittingRating(false)
      }
    },
    [submittingRating],
  )

  const handlePracticeAhead = useCallback(() => {
    setSessionQueue(wordsList.map((w) => w.id))
  }, [wordsList])

  const handleDeleteWord = useCallback(async (wordId: string) => {
    await deleteWordFn({ data: { wordId } })
    setWordsList((prev) => prev.filter((w) => w.id !== wordId))
    setSessionQueue((prev) => prev.filter((id) => id !== wordId))
  }, [])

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
          <Text type="supporting">Vocabulary & spaced repetition</Text>
          <Heading level={1}>Words & flashcards</Heading>
        </Stack>
        <Button
          label="Look up word"
          variant="secondary"
          size="sm"
          icon={<Book size={15} />}
          onClick={() => openDrawer()}
        />
      </Stack>

      <TabList
        value={activeTab}
        onChange={(v) => setActiveTab(v as 'flashcards' | 'words')}
        hasDivider
        role="tablist"
      >
        <Tab
          value="flashcards"
          label="Flashcards"
          panelId="words-panel-flashcards"
          endContent={
            <Badge
              variant={dueCount > 0 ? 'warning' : 'success'}
              label={dueCount}
            />
          }
        />
        <Tab
          value="words"
          label="All words"
          panelId="words-panel-words"
          endContent={<Badge variant="neutral" label={wordsList.length} />}
        />
      </TabList>

      {error ? (
        <Banner
          status="error"
          title="Something went wrong"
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

      <div
        id={
          activeTab === 'flashcards'
            ? 'words-panel-flashcards'
            : 'words-panel-words'
        }
        role="tabpanel"
      >
        {activeTab === 'flashcards' ? (
          <FlashcardSession
            wordsList={wordsList}
            sessionQueue={sessionQueue}
            reviewedCount={reviewedCount}
            submittingRating={submittingRating}
            isActive={activeTab === 'flashcards'}
            onRate={handleRate}
            onPracticeAhead={handlePracticeAhead}
            onOpenDictionary={() => openDrawer()}
          />
        ) : (
          <WordsLibrary
            words={wordsList}
            now={loadedAt}
            onDeleteWord={handleDeleteWord}
            onOpenEntry={(entryId) =>
              void navigate({
                to: '/journal/$entryId',
                params: { entryId },
              })
            }
          />
        )}
      </div>
    </Stack>
  )
}
