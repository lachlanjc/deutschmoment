import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Stack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Table, proportional, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import { createFileRoute, useNavigate, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import {
  BookMarked,
  Book,
  CheckCircle,
  ArrowUpRight,
  ArrowRotateClockwise,
  RotateCounterclockwise,
  Search,
  Sparkles,
  Trash,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDictionary } from '../components/DictionaryContext'
import {
  buildFlashcardPrompt,
  formatIntervalPreview,
  isWordDue,
  type SrsRating,
} from '../lib/srs'
import { stripEnglishGloss, useGermanSpeech } from '../lib/tts'
import {
  deleteWordFn,
  getWordsFn,
  reviewWordFn,
  type WordItem,
} from '../server/functions'

const styles = stylex.create({
  flashcardButton: {
    width: '100%',
    textAlign: 'center',
    cursor: 'pointer',
    backgroundColor: colorVars['--color-background-card'],
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-border-emphasized'],
    borderRadius: radiusVars['--radius-container'],
    paddingBlock: spacingVars['--spacing-8'],
    paddingInline: spacingVars['--spacing-6'],
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacingVars['--spacing-3'],
    minHeight: '280px',
    color: colorVars['--color-text-primary'],
    transitionProperty: 'border-color, transform',
    transitionDuration: '140ms',
    ':hover': {
      borderColor: colorVars['--color-accent'],
    },
  },
  cardPrompt: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: 'clamp(1.75rem, 4vw, 2.4rem)',
    fontWeight: 600,
    lineHeight: 1.2,
  },
  cardAnswer: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: 'clamp(1.65rem, 3.6vw, 2.2rem)',
    fontWeight: 600,
    lineHeight: 1.25,
    color: colorVars['--color-text-accent'],
  },
  exampleBox: {
    maxWidth: '520px',
    padding: spacingVars['--spacing-3'],
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: colorVars['--color-background-muted'],
  },
  desktopTableWrap: {
    display: 'none',
    '@media (min-width: 768px)': {
      display: 'block',
    },
  },
  mobileCardsWrap: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacingVars['--spacing-3'],
    '@media (min-width: 768px)': {
      display: 'none',
    },
  },
  filterRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: spacingVars['--spacing-2'],
    alignItems: 'center',
  },
})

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

function formatDueBadge(word: WordItem, now: number) {
  if (isWordDue(word.dueAt, now)) {
    return <Badge variant="warning" label="Due now" />
  }
  const diffDays = Math.max(
    1,
    Math.ceil((word.dueAt - now) / (24 * 60 * 60 * 1000)),
  )
  return <Badge variant="neutral" label={`In ${diffDays}d`} />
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
  const [isFlipped, setIsFlipped] = useState(false)
  const [submittingRating, setSubmittingRating] = useState(false)
  const [reviewedCount, setReviewedCount] = useState(0)

  const [searchQuery, setSearchQuery] = useState('')
  const [posFilter, setPosFilter] = useState<string>('all')

  useEffect(() => {
    setWordsList(loaderData.words)
    setLoadedAt(loaderData.loadedAt)
    setSessionQueue(
      loaderData.words
        .filter((w) => isWordDue(w.dueAt, loaderData.loadedAt))
        .map((w) => w.id),
    )
    setIsFlipped(false)
  }, [loaderData])

  // Refresh word list when dictionary drawer closes in case new words were added
  const prevDrawerOpenRef = useRef(drawerOpen)
  useEffect(() => {
    if (prevDrawerOpenRef.current && !drawerOpen) {
      void router.invalidate()
    }
    prevDrawerOpenRef.current = drawerOpen
  }, [drawerOpen, router])

  const wordById = useMemo(() => {
    const map = new Map<string, WordItem>()
    for (const w of wordsList) map.set(w.id, w)
    return map
  }, [wordsList])

  const currentCard =
    sessionQueue.length > 0 ? (wordById.get(sessionQueue[0]) ?? null) : null
  const currentPrompt = useMemo(
    () => (currentCard ? buildFlashcardPrompt(currentCard) : null),
    [currentCard],
  )
  const { isSupported: ttsSupported, speakingText, speak, stop } =
    useGermanSpeech()
  const cardSpeakText =
    currentCard && currentPrompt
      ? isFlipped
        ? currentCard.german
        : currentPrompt.promptSpeakText
      : null

  useEffect(() => {
    stop()
  }, [currentCard?.id, stop])

  const dueCount = useMemo(
    () => wordsList.filter((w) => isWordDue(w.dueAt, loadedAt)).length,
    [loadedAt, wordsList],
  )

  const handleRate = useCallback(
    async (rating: SrsRating) => {
      if (!currentCard || submittingRating) return
      setSubmittingRating(true)
      setError(null)
      try {
        const res = await reviewWordFn({
          data: { wordId: currentCard.id, rating },
        })
        setWordsList((prev) =>
          prev.map((w) => (w.id === res.word.id ? res.word : w)),
        )
        setReviewedCount((c) => c + 1)
        setIsFlipped(false)
        setSessionQueue((prev) => {
          const rest = prev.slice(1)
          if (rating === 'again') {
            const insertAt = Math.min(2, rest.length)
            return [
              ...rest.slice(0, insertAt),
              currentCard.id,
              ...rest.slice(insertAt),
            ]
          }
          return rest
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to record review')
      } finally {
        setSubmittingRating(false)
      }
    },
    [currentCard, submittingRating],
  )

  useEffect(() => {
    if (activeTab !== 'flashcards' || !currentCard) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      )
        return

      if (e.code === 'Space') {
        e.preventDefault()
        setIsFlipped((f) => !f)
      } else if (isFlipped && e.key === '1') {
        void handleRate('again')
      } else if (isFlipped && e.key === '2') {
        void handleRate('good')
      } else if (isFlipped && e.key === '3') {
        void handleRate('easy')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeTab, currentCard, handleRate, isFlipped])

  const handlePracticeAhead = () => {
    setSessionQueue(wordsList.map((w) => w.id))
    setIsFlipped(false)
  }

  const handleDeleteWord = async (wordId: string) => {
    await deleteWordFn({ data: { wordId } })
    setWordsList((prev) => prev.filter((w) => w.id !== wordId))
    setSessionQueue((prev) => prev.filter((id) => id !== wordId))
  }

  const partsOfSpeech = useMemo(() => {
    const set = new Set<string>()
    for (const w of wordsList) {
      if (w.partOfSpeech) set.add(w.partOfSpeech)
    }
    return ['all', ...Array.from(set).sort()]
  }, [wordsList])

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return wordsList.filter((w) => {
      if (posFilter !== 'all' && w.partOfSpeech !== posFilter) return false
      if (!q) return true
      return (
        w.german.toLowerCase().includes(q) ||
        w.english.toLowerCase().includes(q) ||
        w.lemma.toLowerCase().includes(q)
      )
    })
  }, [posFilter, searchQuery, wordsList])

  const now = loadedAt

  const tableColumns: Array<TableColumn<WordItem & Record<string, unknown>>> = [
    {
      key: 'german',
      header: 'German',
      width: proportional(2, { minWidth: 160 }),
      renderCell: (row) => (
        <Stack gap={0.5}>
          <Text weight="semibold">{row.german}</Text>
          {row.plural ? <Text type="supporting">Pl: {row.plural}</Text> : null}
          {row.verbForms ? (
            <Text type="supporting">{row.verbForms}</Text>
          ) : null}
        </Stack>
      ),
    },
    {
      key: 'english',
      header: 'English',
      width: proportional(2, { minWidth: 140 }),
      renderCell: (row) => <Text>{row.english}</Text>,
    },
    {
      key: 'partOfSpeech',
      header: 'Type',
      width: proportional(1, { minWidth: 90 }),
      renderCell: (row) => <Badge variant="neutral" label={row.partOfSpeech} />,
    },
    {
      key: 'lookupCount',
      header: 'Lookups',
      width: proportional(1, { minWidth: 80 }),
      renderCell: (row) => (
        <Badge variant="info" label={`${row.lookupCount}×`} />
      ),
    },
    {
      key: 'dueAt',
      header: 'Status',
      width: proportional(1, { minWidth: 90 }),
      renderCell: (row) => formatDueBadge(row, now),
    },
    {
      key: 'actions',
      header: '',
      align: 'end',
      width: proportional(1, { minWidth: 90 }),
      renderCell: (row) => (
        <Stack direction="horizontal" gap={1} justify="end">
          {ttsSupported ? (
            <IconButton
              label="Listen to pronunciation"
              tooltip="Listen (de-DE)"
              variant={speakingText === row.german ? 'secondary' : 'ghost'}
              size="sm"
              icon={<VolumeUp size={14} />}
              onClick={() => speak(row.german)}
            />
          ) : null}
          {row.sourceEntryId ? (
            <Button
              label="Open source entry"
              variant="ghost"
              size="sm"
              icon={<ArrowUpRight size={14} />}
              isIconOnly
              onClick={() =>
                void navigate({
                  to: '/journal/$entryId',
                  params: { entryId: row.sourceEntryId! },
                })
              }
            />
          ) : null}
          <Button
            label="Delete word"
            variant="ghost"
            size="sm"
            icon={<Trash size={14} />}
            isIconOnly
            onClick={() => void handleDeleteWord(row.id)}
          />
        </Stack>
      ),
    },
  ]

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
            wordsList.length === 0 ? (
              <EmptyState
                icon={<BookMarked size={28} />}
                title="No flashcards yet"
                description="Look up words in the dictionary or tap 'Add to words' on vocabulary and gender mistakes in your journal."
                actions={
                  <Button
                    label="Open dictionary"
                    variant="primary"
                    icon={<Book size={15} />}
                    onClick={() => openDrawer()}
                  />
                }
              />
            ) : currentCard && currentPrompt ? (
              <Stack gap={4}>
                <Stack
                  direction="horizontal"
                  justify="between"
                  align="center"
                  wrap="wrap"
                  gap={2}
                >
                  <Text type="supporting">
                    {sessionQueue.length}{' '}
                    {sessionQueue.length === 1 ? 'card' : 'cards'} remaining ·{' '}
                    {reviewedCount} reviewed this session
                  </Text>
                  <Stack direction="horizontal" gap={1.5} align="center">
                    {ttsSupported && cardSpeakText ? (
                      <IconButton
                        label="Listen to pronunciation"
                        tooltip="Listen (de-DE)"
                        size="sm"
                        variant={
                          speakingText === cardSpeakText ? 'secondary' : 'ghost'
                        }
                        icon={<VolumeUp size={15} />}
                        onClick={() => speak(cardSpeakText)}
                      />
                    ) : null}
                    <Badge variant="neutral" label={currentPrompt.modeLabel} />
                  </Stack>
                </Stack>

                <button
                  type="button"
                  onClick={() => setIsFlipped((f) => !f)}
                  {...stylex.props(styles.flashcardButton)}
                >
                  {!isFlipped ? (
                    <>
                      <Badge
                        variant="info"
                        label="Front · tap or press Space to reveal"
                      />
                      <div {...stylex.props(styles.cardPrompt)}>
                        {currentPrompt.prompt}
                      </div>
                      {currentPrompt.hint ? (
                        <Text type="supporting">{currentPrompt.hint}</Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Badge variant="success" label="Answer" />
                      <div {...stylex.props(styles.cardAnswer)}>
                        {currentPrompt.answerPrimary}
                      </div>
                      <Text type="large" weight="medium">
                        {currentPrompt.answerSecondary}
                      </Text>
                      {currentPrompt.grammarDetail ? (
                        <Badge
                          variant="purple"
                          label={currentPrompt.grammarDetail}
                        />
                      ) : null}
                      {currentPrompt.example ? (
                        <div {...stylex.props(styles.exampleBox)}>
                          <Text type="supporting">{currentPrompt.example}</Text>
                        </div>
                      ) : null}
                    </>
                  )}
                </button>

                {isFlipped ? (
                  <Stack gap={3} align="center">
                    {ttsSupported && currentPrompt.example ? (
                      <Button
                        label={
                          speakingText ===
                          stripEnglishGloss(currentPrompt.example)
                            ? 'Stop example'
                            : 'Listen to example'
                        }
                        variant="ghost"
                        size="sm"
                        icon={<VolumeUp size={14} />}
                        onClick={() =>
                          speak(stripEnglishGloss(currentPrompt.example!))
                        }
                      />
                    ) : null}
                    <Stack
                      direction="horizontal"
                      justify="center"
                      gap={3}
                      wrap="wrap"
                    >
                      <Button
                        label={`Again (${formatIntervalPreview(currentCard, 'again')})`}
                        variant="destructive"
                        size="lg"
                        isDisabled={submittingRating}
                        onClick={() => void handleRate('again')}
                      />
                      <Button
                        label={`Good (${formatIntervalPreview(currentCard, 'good')})`}
                        variant="primary"
                        size="lg"
                        isDisabled={submittingRating}
                        onClick={() => void handleRate('good')}
                      />
                      <Button
                        label={`Easy (${formatIntervalPreview(currentCard, 'easy')})`}
                        variant="secondary"
                        size="lg"
                        icon={<Sparkles size={15} />}
                        isDisabled={submittingRating}
                        onClick={() => void handleRate('easy')}
                      />
                    </Stack>
                  </Stack>
                ) : (
                  <Stack direction="horizontal" justify="center">
                    <Button
                      label="Show answer (Space)"
                      variant="primary"
                      size="lg"
                      onClick={() => setIsFlipped(true)}
                    />
                  </Stack>
                )}
              </Stack>
            ) : (
              <EmptyState
                icon={<CheckCircle size={30} />}
                title="All caught up for today!"
                description={`You have reviewed ${reviewedCount} ${reviewedCount === 1 ? 'card' : 'cards'} this session across ${wordsList.length} saved words.`}
                actions={
                  <Button
                    label="Practice all cards ahead"
                    variant="secondary"
                    icon={<RotateCounterclockwise size={15} />}
                    onClick={handlePracticeAhead}
                  />
                }
              />
            )
          ) : (
            <Stack gap={4}>
              <Stack
                direction="horizontal"
                justify="between"
                align="end"
                wrap="wrap"
                gap={3}
              >
                <div style={{ flexGrow: 1, minWidth: '220px' }}>
                  <TextInput
                    label="Filter words"
                    isLabelHidden
                    placeholder="Search German, English, or lemma..."
                    value={searchQuery}
                    onChange={setSearchQuery}
                    startIcon={<Search size={15} />}
                    hasClear
                  />
                </div>

                <div {...stylex.props(styles.filterRow)}>
                  {partsOfSpeech.map((pos) => (
                    <Button
                      key={pos}
                      label={pos === 'all' ? 'All' : pos}
                      size="sm"
                      variant={posFilter === pos ? 'primary' : 'secondary'}
                      onClick={() => setPosFilter(pos)}
                    />
                  ))}
                </div>
              </Stack>

              {filteredWords.length === 0 ? (
                <EmptyState
                  title="No matching words"
                  description="Try clearing your search filter or look up a new word in the dictionary."
                />
              ) : (
                <>
                  <div {...stylex.props(styles.desktopTableWrap)}>
                    <Card padding={0}>
                      <Table
                        data={
                          filteredWords as Array<
                            WordItem & Record<string, unknown>
                          >
                        }
                        columns={tableColumns}
                        idKey="id"
                        hasHover
                      />
                    </Card>
                  </div>

                  <div {...stylex.props(styles.mobileCardsWrap)}>
                    {filteredWords.map((word) => (
                      <Card key={word.id} elevation="low">
                        <Stack gap={2}>
                          <Stack
                            direction="horizontal"
                            justify="between"
                            align="start"
                            gap={2}
                          >
                            <Stack gap={0.5}>
                              <Text type="large" weight="semibold">
                                {word.german}
                              </Text>
                              <Text color="secondary">{word.english}</Text>
                            </Stack>
                            <Stack direction="horizontal" gap={1.5} wrap="wrap">
                              <Badge
                                variant="neutral"
                                label={word.partOfSpeech}
                              />
                              <Badge
                                variant="info"
                                label={`${word.lookupCount}×`}
                              />
                              {formatDueBadge(word, now)}
                            </Stack>
                          </Stack>
                          {word.plural ? (
                            <Text type="supporting">Plural: {word.plural}</Text>
                          ) : null}
                          {word.verbForms ? (
                            <Text type="supporting">
                              Forms: {word.verbForms}
                            </Text>
                          ) : null}
                          {word.example ? (
                            <Text type="supporting">{word.example}</Text>
                          ) : null}
                          <Divider />
                          <Stack
                            direction="horizontal"
                            justify="between"
                            align="center"
                          >
                            {word.sourceEntryId ? (
                              <Button
                                label="Source entry"
                                size="sm"
                                variant="ghost"
                                icon={<ArrowUpRight size={14} />}
                                onClick={() =>
                                  void navigate({
                                    to: '/journal/$entryId',
                                    params: { entryId: word.sourceEntryId! },
                                  })
                                }
                              />
                            ) : (
                              <span />
                            )}
                            <Stack direction="horizontal" gap={1.5} align="center">
                              {ttsSupported ? (
                                <IconButton
                                  label="Listen to pronunciation"
                                  tooltip="Listen (de-DE)"
                                  size="sm"
                                  variant={
                                    speakingText === word.german
                                      ? 'secondary'
                                      : 'ghost'
                                  }
                                  icon={<VolumeUp size={14} />}
                                  onClick={() => speak(word.german)}
                                />
                              ) : null}
                              <Button
                                label="Remove"
                                size="sm"
                                variant="ghost"
                                icon={<Trash size={14} />}
                                onClick={() => void handleDeleteWord(word.id)}
                              />
                            </Stack>
                          </Stack>
                        </Stack>
                      </Card>
                    ))}
                  </div>
                </>
              )}
            </Stack>
          )}
        </div>
    </Stack>
  )
}
