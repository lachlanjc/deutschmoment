import * as stylex from '@stylexjs/stylex'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Blockquote } from '@astryxdesign/core/Blockquote'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Section } from '@astryxdesign/core/Section'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { colorVars } from '@astryxdesign/core/theme/tokens.stylex'
import {
  Expand,
  EyeOpen,
  EyeSlash,
  InfoCircle,
  RotateClockwise,
  Trash,
} from '@saman-icons/react/sharp-outline'
import { Suspense, lazy, useMemo, useRef, useState } from 'react'
import { buildHighlightedSegments, type TextSegment } from '../lib/highlight'
import { MISTAKE_CATEGORY_META, type MistakeCategory } from '../lib/mistakes'
import { formatDuration } from '../lib/recorder'
import { tokenizeClickableWords } from '../lib/word-tokens'
import {
  deleteMistakeFn,
  type ClientEntry,
  type ClientMistake,
} from '../server/entries'
import { addMistakeToWordsFn } from '../server/words'
import { CorrectionsList } from './CorrectionsList'
import { useDictionary } from './DictionaryContext'
import type { FullViewTab } from './FullTranscriptDialog'

const LazyFullTranscriptDialog = lazy(() =>
  import('./FullTranscriptDialog').then((m) => ({
    default: m.FullTranscriptDialog,
  })),
)

export { badgeVariantForCategory } from './mistakeBadge'

interface EntryReviewCardProps {
  entry: ClientEntry
  savedTerms: string[]
  onWordSaved?: (terms: string[]) => void
  onMistakeDeleted?: (entryId: string, mistakeId: string) => void
  onRetryProcessing?: (entryId: string) => Promise<void>
  onDeleteEntry?: (entryId: string) => Promise<void>
  defaultExpanded?: boolean
}

const styles = stylex.create({
  prose: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.18rem',
    lineHeight: 1.7,
    color: colorVars['--color-text-primary'],
    whiteSpace: 'pre-wrap',
  },
  verbatimProse: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.05rem',
    lineHeight: 1.65,
    color: colorVars['--color-text-secondary'],
    whiteSpace: 'pre-wrap',
  },
  audioEl: {
    width: '100%',
    height: '40px',
  },
  wordButton: {
    appearance: 'none',
    borderWidth: 0,
    backgroundColor: 'transparent',
    padding: 0,
    margin: 0,
    font: 'inherit',
    color: 'inherit',
    display: 'inline',
    cursor: 'pointer',
    textAlign: 'inherit',
    textDecorationLine: {
      default: 'none',
      ':hover': 'underline',
      ':focus-visible': 'underline',
    },
    textDecorationStyle: 'dotted',
    textDecorationColor: colorVars['--color-border-emphasized'],
    textUnderlineOffset: '3px',
  },
  highlightSpan: {
    display: 'inline',
    boxDecorationBreak: 'clone',
    borderRadius: 0,
    paddingInline: '3px',
    paddingBlock: 0,
    cursor: 'pointer',
    borderBottomWidth: '2px',
    borderBottomStyle: 'solid',
    font: 'inherit',
    color: 'inherit',
    textAlign: 'left',
  },
  highlightTerracotta: {
    backgroundColor: colorVars['--color-background-red'],
    borderBottomColor: colorVars['--color-border-red'],
  },
  highlightOchre: {
    backgroundColor: colorVars['--color-background-yellow'],
    borderBottomColor: colorVars['--color-border-yellow'],
  },
  highlightCobalt: {
    backgroundColor: colorVars['--color-background-blue'],
    borderBottomColor: colorVars['--color-border-blue'],
  },
  highlightPlum: {
    backgroundColor: colorVars['--color-background-purple'],
    borderBottomColor: colorVars['--color-border-purple'],
  },
  highlightSage: {
    backgroundColor: colorVars['--color-background-green'],
    borderBottomColor: colorVars['--color-border-green'],
  },
  highlightStone: {
    backgroundColor: colorVars['--color-background-gray'],
    borderBottomColor: colorVars['--color-border-gray'],
  },
  highlightActive: {
    outlineWidth: '2px',
    outlineStyle: 'solid',
    outlineColor: colorVars['--color-accent'],
    outlineOffset: '1px',
  },
})

function highlightStyleForCategory(category: MistakeCategory) {
  const tone = MISTAKE_CATEGORY_META[category].tone
  switch (tone) {
    case 'terracotta':
      return styles.highlightTerracotta
    case 'ochre':
      return styles.highlightOchre
    case 'cobalt':
      return styles.highlightCobalt
    case 'plum':
      return styles.highlightPlum
    case 'sage':
      return styles.highlightSage
    case 'stone':
      return styles.highlightStone
  }
}

function formatEntryTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function EntryReviewCard({
  entry,
  savedTerms,
  onWordSaved,
  onMistakeDeleted,
  onRetryProcessing,
  onDeleteEntry,
  defaultExpanded = true,
}: EntryReviewCardProps) {
  const { openDrawer } = useDictionary()
  const [selectedMistakeId, setSelectedMistakeId] = useState<string | null>(
    null,
  )
  const [showVerbatim, setShowVerbatim] = useState(true)
  const [addingMistakeId, setAddingMistakeId] = useState<string | null>(null)
  const [deletingMistakeId, setDeletingMistakeId] = useState<string | null>(
    null,
  )
  const [localSavedIds, setLocalSavedIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [localDeletedIds, setLocalDeletedIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [retrying, setRetrying] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [isFullViewOpen, setIsFullViewOpen] = useState(false)
  const [fullViewInitialTab, setFullViewInitialTab] = useState<FullViewTab>(
    entry.correctedText ? 'corrected' : 'verbatim',
  )
  const mistakeItemRefs = useRef<Map<string, HTMLLIElement>>(new Map())

  const visibleMistakes = useMemo(
    () => entry.mistakes.filter((m) => !localDeletedIds.has(m.id)),
    [entry.mistakes, localDeletedIds],
  )

  const selectMistake = (mistakeId: string, shouldScroll = false) => {
    const nextId = selectedMistakeId === mistakeId ? null : mistakeId
    setSelectedMistakeId(nextId)
    if (shouldScroll && nextId) {
      const el = mistakeItemRefs.current.get(nextId)
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el?.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'nearest',
      })
    }
  }

  const savedSet = useMemo(
    () => new Set(savedTerms.map((t) => t.toLowerCase())),
    [savedTerms],
  )

  const correctedSegments = useMemo(
    () =>
      entry.correctedText
        ? buildHighlightedSegments(
            entry.correctedText,
            visibleMistakes,
            'correction',
          )
        : [],
    [entry.correctedText, visibleMistakes],
  )

  const verbatimSegments = useMemo(
    () =>
      entry.transcript
        ? buildHighlightedSegments(
            entry.transcript,
            visibleMistakes,
            'original',
          )
        : [],
    [entry.transcript, visibleMistakes],
  )

  const hasTranscript = Boolean(entry.correctedText || entry.transcript)

  const openFullView = (tab?: FullViewTab) => {
    const resolvedTab =
      tab ??
      (entry.correctedText
        ? 'corrected'
        : entry.transcript
          ? 'verbatim'
          : 'corrected')
    setFullViewInitialTab(resolvedTab)
    setIsFullViewOpen(true)
  }

  const handleAddWord = async (mistake: ClientMistake) => {
    setAddingMistakeId(mistake.id)
    setActionError(null)
    try {
      const res = await addMistakeToWordsFn({
        data: { entryId: entry.id, mistakeId: mistake.id },
      })
      setLocalSavedIds((prev) => new Set(prev).add(mistake.id))
      onWordSaved?.([
        res.word.lemma.toLowerCase(),
        res.word.german.toLowerCase(),
        mistake.correction.toLowerCase(),
      ])
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save word')
    } finally {
      setAddingMistakeId(null)
    }
  }

  const handleDeleteMistake = async (mistakeId: string) => {
    setDeletingMistakeId(mistakeId)
    setActionError(null)
    try {
      await deleteMistakeFn({ data: { mistakeId } })
      setLocalDeletedIds((prev) => new Set(prev).add(mistakeId))
      setSelectedMistakeId((prev) => (prev === mistakeId ? null : prev))
      onMistakeDeleted?.(entry.id, mistakeId)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to delete correction',
      )
    } finally {
      setDeletingMistakeId(null)
    }
  }

  const handleRetry = async () => {
    if (!onRetryProcessing) return
    setRetrying(true)
    setActionError(null)
    try {
      await onRetryProcessing(entry.id)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Retry failed')
    } finally {
      setRetrying(false)
    }
  }

  const handleDelete = async () => {
    if (!onDeleteEntry) return
    setDeleting(true)
    setActionError(null)
    try {
      await onDeleteEntry(entry.id)
      setIsDeleteConfirmOpen(false)
    } catch (err) {
      setIsDeleteConfirmOpen(false)
      setActionError(err instanceof Error ? err.message : 'Delete failed')
      setDeleting(false)
    }
  }

  const handleWordClick = (word: string, closeFullView = false) => {
    const selected =
      typeof window !== 'undefined'
        ? window.getSelection()?.toString().trim()
        : ''
    const query = selected && /\s/.test(selected) ? selected : word
    if (closeFullView) {
      setIsFullViewOpen(false)
    }
    openDrawer({ initialQuery: query, entryId: entry.id })
  }

  const renderClickableText = (
    text: string,
    keyPrefix: string,
    closeFullView = false,
  ) =>
    tokenizeClickableWords(text).map((token, tokenIdx) =>
      token.word ? (
        <button
          key={`${keyPrefix}-w-${tokenIdx}`}
          type="button"
          onClick={() => handleWordClick(token.word!, closeFullView)}
          title={`Look up “${token.word}”`}
          {...stylex.props(styles.wordButton)}
        >
          {token.text}
        </button>
      ) : (
        <span key={`${keyPrefix}-t-${tokenIdx}`}>{token.text}</span>
      ),
    )

  const renderSegments = (
    segments: TextSegment[],
    keyPrefix: string,
    withTitle = false,
  ) =>
    segments.map((seg, idx) =>
      seg.mistake ? (
        <span
          key={`${keyPrefix}-${seg.mistake.id}-${idx}`}
          role="button"
          tabIndex={0}
          onClick={() => selectMistake(seg.mistake!.id, true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              selectMistake(seg.mistake!.id, true)
            }
          }}
          {...stylex.props(
            styles.highlightSpan,
            highlightStyleForCategory(seg.mistake.category),
            selectedMistakeId === seg.mistake.id && styles.highlightActive,
          )}
          title={
            withTitle
              ? `${MISTAKE_CATEGORY_META[seg.mistake.category].label}: ${seg.mistake.original} → ${seg.mistake.correction}`
              : undefined
          }
        >
          {seg.text}
        </span>
      ) : (
        renderClickableText(seg.text, `${keyPrefix}-seg-${idx}`)
      ),
    )

  const statusBadge = () => {
    switch (entry.status) {
      case 'ready':
        return null
      case 'failed':
        return (
          <Badge
            variant="error"
            icon={<InfoCircle size={12} />}
            label="Processing failed"
          />
        )
      case 'transcribing':
        return <Badge variant="info" label="Transcribing..." />
      case 'correcting':
        return <Badge variant="info" label="Checking grammar..." />
      case 'uploaded':
        return <Badge variant="warning" label="Uploaded" />
    }
  }

  return (
    <>
      <Card elevation="low">
        <Stack gap={4}>
          <Stack
            direction="horizontal"
            justify="between"
            align="center"
            wrap="wrap"
            gap={2}
          >
            <Stack direction="horizontal" gap={2} align="center" wrap="wrap">
              <Heading level={3}>{formatEntryTime(entry.createdAt)}</Heading>
              <Text type="supporting" hasTabularNumbers>
                · {formatDuration(entry.durationSeconds)}
              </Text>
              {statusBadge()}
            </Stack>

            <Stack direction="horizontal" gap={1.5} align="center">
              {!defaultExpanded ? (
                <Button
                  label={expanded ? 'Collapse' : 'Open'}
                  size="sm"
                  variant="ghost"
                  onClick={() => setExpanded((prev) => !prev)}
                />
              ) : null}
              {hasTranscript ? (
                <IconButton
                  label="Full transcript view"
                  tooltip="Full transcript view"
                  variant="ghost"
                  size="sm"
                  icon={<Expand size={16} />}
                  onClick={() => openFullView()}
                />
              ) : null}
              {onDeleteEntry ? (
                <IconButton
                  label="Delete entry"
                  tooltip="Delete entry"
                  variant="destructive"
                  size="sm"
                  icon={<Trash size={16} />}
                  isLoading={deleting}
                  onClick={() => setIsDeleteConfirmOpen(true)}
                />
              ) : null}
            </Stack>
          </Stack>

          <audio
            controls
            preload="metadata"
            src={`/api/audio/${entry.id}`}
            {...stylex.props(styles.audioEl)}
          />

          {actionError ? (
            <Banner
              status="error"
              title="Action failed"
              description={actionError}
            />
          ) : null}

          {entry.status === 'uploaded' ||
          entry.status === 'transcribing' ||
          entry.status === 'correcting' ? (
            <Section variant="muted" dividers={['top', 'bottom']} padding={3}>
              <Stack
                direction="horizontal"
                gap={3}
                align="center"
                justify="between"
                wrap="wrap"
              >
                <Stack direction="horizontal" gap={3} align="center">
                  <Spinner size="md" />
                  <Stack gap={0.5}>
                    <Text weight="semibold">
                      {entry.status === 'transcribing'
                        ? 'Transcribing your German audio verbatim...'
                        : entry.status === 'correcting'
                          ? 'Reviewing grammar, articles, and phrasing...'
                          : 'Audio uploaded — waiting for AI review'}
                    </Text>
                    <Text type="supporting">
                      Preserving your exact spoken forms so every correction is
                      accurate.
                    </Text>
                  </Stack>
                </Stack>
                {entry.status === 'uploaded' && onRetryProcessing ? (
                  <Button
                    label="Process now"
                    size="sm"
                    variant="secondary"
                    isLoading={retrying}
                    onClick={() => void handleRetry()}
                  />
                ) : null}
              </Stack>
            </Section>
          ) : null}

          {entry.status === 'failed' ? (
            <Banner
              status="error"
              title="AI processing did not finish"
              description="Your audio recording is safely stored. Retry processing to generate the transcript and corrections."
              endContent={
                onRetryProcessing ? (
                  <Button
                    label="Retry AI processing"
                    variant="primary"
                    size="sm"
                    icon={<RotateClockwise size={14} />}
                    isLoading={retrying}
                    onClick={() => void handleRetry()}
                  />
                ) : null
              }
            />
          ) : null}

          {expanded && hasTranscript ? (
            <Stack gap={4}>
              {entry.correctedText ? (
                <Stack gap={2}>
                  <Text type="label" color="secondary">
                    Corrected version
                  </Text>
                  <div {...stylex.props(styles.prose)}>
                    {renderSegments(correctedSegments, 'c', true)}
                  </div>
                </Stack>
              ) : null}

              {entry.transcript ? (
                <Stack gap={2}>
                  <Stack
                    direction="horizontal"
                    justify="between"
                    align="center"
                  >
                    <Text type="label" color="secondary">
                      Verbatim transcript
                    </Text>
                    <Button
                      label={showVerbatim ? 'Hide verbatim' : 'Show verbatim'}
                      size="sm"
                      variant="ghost"
                      icon={
                        showVerbatim ? (
                          <EyeSlash size={14} />
                        ) : (
                          <EyeOpen size={14} />
                        )
                      }
                      onClick={() => setShowVerbatim((v) => !v)}
                    />
                  </Stack>

                  {showVerbatim ? (
                    <Blockquote>
                      <div {...stylex.props(styles.verbatimProse)}>
                        {renderSegments(verbatimSegments, 'v')}
                      </div>
                    </Blockquote>
                  ) : null}
                </Stack>
              ) : null}

              {visibleMistakes.length > 0 ? (
                <>
                  <Divider />
                  <CorrectionsList
                    mistakes={visibleMistakes}
                    selectedMistakeId={selectedMistakeId}
                    savedSet={savedSet}
                    localSavedIds={localSavedIds}
                    addingMistakeId={addingMistakeId}
                    deletingMistakeId={deletingMistakeId}
                    mistakeItemRefs={mistakeItemRefs}
                    onSelectMistake={(mistakeId) =>
                      selectMistake(mistakeId, false)
                    }
                    onAddWord={handleAddWord}
                    onDeleteMistake={handleDeleteMistake}
                  />
                </>
              ) : entry.status === 'ready' ? (
                <Banner
                  status="success"
                  title="Clean entry!"
                  description="No grammar or vocabulary mistakes were flagged in this recording."
                />
              ) : null}
            </Stack>
          ) : null}
        </Stack>
      </Card>

      {hasTranscript && isFullViewOpen ? (
        <Suspense fallback={null}>
          <LazyFullTranscriptDialog
            entryId={entry.id}
            subtitle={`${formatEntryTime(entry.createdAt)} · ${formatDuration(entry.durationSeconds)}`}
            correctedText={entry.correctedText}
            transcript={entry.transcript}
            isOpen={isFullViewOpen}
            initialTab={fullViewInitialTab}
            onOpenChange={setIsFullViewOpen}
            renderClickableText={renderClickableText}
          />
        </Suspense>
      ) : null}

      {onDeleteEntry ? (
        <AlertDialog
          isOpen={isDeleteConfirmOpen}
          onOpenChange={(open) => {
            if (!deleting) setIsDeleteConfirmOpen(open)
          }}
          title="Delete entry?"
          description="This permanently removes the recording, transcript, and corrections. Any saved vocabulary words will stay in your list."
          cancelLabel="Cancel"
          actionLabel="Delete entry"
          actionVariant="destructive"
          isActionLoading={deleting}
          onAction={() => void handleDelete()}
        />
      ) : null}
    </>
  )
}
