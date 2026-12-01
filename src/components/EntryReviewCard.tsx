import * as stylex from '@stylexjs/stylex'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { Badge, type BadgeVariant } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import {
  ArrowRight,
  BookMarked,
  Bookmark,
  Check,
  CheckCircle,
  Copy,
  Expand,
  EyeOpen,
  EyeSlash,
  InfoCircle,
  RotateClockwise,
  Trash,
} from '@saman-icons/react/sharp-outline'
import { useMemo, useRef, useState } from 'react'
import { buildHighlightedSegments } from '../lib/highlight'
import {
  MISTAKE_CATEGORY_META,
  isWordAddableCategory,
  type MistakeCategory,
  type MistakeTone,
} from '../lib/mistakes'
import { formatDuration } from '../lib/recorder'
import { tokenizeClickableWords } from '../lib/word-tokens'
import { useDictionary } from './DictionaryContext'
import {
  addMistakeToWordsFn,
  type ClientEntry,
  type ClientMistake,
} from '../server/functions'

interface EntryReviewCardProps {
  entry: ClientEntry
  savedTerms: string[]
  onWordSaved?: (terms: string[]) => void
  onRetryProcessing?: (entryId: string) => Promise<void>
  onDeleteEntry?: (entryId: string) => Promise<void>
  defaultExpanded?: boolean
}

type FullViewTab = 'corrected' | 'verbatim' | 'side-by-side'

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
    padding: spacingVars['--spacing-3'],
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: colorVars['--color-background-muted'],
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
    paddingBlock: '1px',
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
  mistakeListItem: {
    borderRadius: 0,
  },
  mistakeOriginal: {
    textDecoration: 'line-through',
    color: colorVars['--color-text-error'],
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.05rem',
  },
  mistakeCorrection: {
    fontWeight: 600,
    color: colorVars['--color-text-success'],
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.05rem',
  },
  fullViewContainer: {
    maxWidth: '68ch',
    marginInline: 'auto',
    width: '100%',
    paddingBlock: spacingVars['--spacing-4'],
  },
  fullViewWideContainer: {
    maxWidth: '1040px',
    marginInline: 'auto',
    width: '100%',
    paddingBlock: spacingVars['--spacing-4'],
  },
  fullViewProse: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.3rem',
    lineHeight: 1.8,
    color: colorVars['--color-text-primary'],
    whiteSpace: 'pre-wrap',
  },
  sideBySideGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: spacingVars['--spacing-6'],
    '@media (min-width: 768px)': {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    },
  },
})

export function badgeVariantForCategory(
  category: MistakeCategory,
): BadgeVariant {
  const tone = MISTAKE_CATEGORY_META[category].tone
  const map: Record<MistakeTone, BadgeVariant> = {
    terracotta: 'red',
    ochre: 'yellow',
    cobalt: 'blue',
    plum: 'purple',
    sage: 'green',
    stone: 'neutral',
  }
  return map[tone]
}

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

function isMistakeSaved(
  mistake: ClientMistake,
  savedSet: Set<string>,
): boolean {
  const target = mistake.correction.trim().toLowerCase()
  const bare = target
    .replace(/^(der|die|das|ein|eine|einen|einem|einer)\s+/i, '')
    .trim()
  return savedSet.has(target) || (bare.length > 0 && savedSet.has(bare))
}

export function EntryReviewCard({
  entry,
  savedTerms,
  onWordSaved,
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
  const [localSavedIds, setLocalSavedIds] = useState<Set<string>>(
    () => new Set(),
  )
  const [retrying, setRetrying] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [isFullViewOpen, setIsFullViewOpen] = useState(false)
  const [fullViewTab, setFullViewTab] = useState<FullViewTab>(
    entry.correctedText ? 'corrected' : 'verbatim',
  )
  const [copiedFullView, setCopiedFullView] = useState(false)
  const mistakeItemRefs = useRef<Map<string, HTMLLIElement>>(new Map())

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
            entry.mistakes,
            'correction',
          )
        : [],
    [entry.correctedText, entry.mistakes],
  )

  const verbatimSegments = useMemo(
    () =>
      entry.transcript
        ? buildHighlightedSegments(entry.transcript, entry.mistakes, 'original')
        : [],
    [entry.transcript, entry.mistakes],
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
    setFullViewTab(resolvedTab)
    setCopiedFullView(false)
    setIsFullViewOpen(true)
  }

  const handleCopyFullTranscript = async () => {
    let textToCopy = ''
    if (fullViewTab === 'corrected') {
      textToCopy = entry.correctedText ?? entry.transcript ?? ''
    } else if (fullViewTab === 'verbatim') {
      textToCopy = entry.transcript ?? entry.correctedText ?? ''
    } else {
      const parts: string[] = []
      if (entry.correctedText) parts.push(`Corrected:\n${entry.correctedText}`)
      if (entry.transcript) parts.push(`Verbatim:\n${entry.transcript}`)
      textToCopy = parts.join('\n\n')
    }
    if (!textToCopy || typeof navigator === 'undefined' || !navigator.clipboard)
      return
    try {
      await navigator.clipboard.writeText(textToCopy)
      setCopiedFullView(true)
      window.setTimeout(() => setCopiedFullView(false), 1800)
    } catch {
      // Clipboard unavailable
    }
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

  const statusBadge = () => {
    switch (entry.status) {
      case 'ready':
        return (
          <Badge
            variant="success"
            icon={<CheckCircle size={12} />}
            label="Ready"
          />
        )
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
              <Badge
                variant="neutral"
                label={formatDuration(entry.durationSeconds)}
              />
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
                  icon={<Expand size={15} />}
                  onClick={() => openFullView()}
                />
              ) : null}
              {onDeleteEntry ? (
                <IconButton
                  label="Delete entry"
                  tooltip="Delete entry"
                  variant="ghost"
                  size="sm"
                  icon={<Trash size={15} />}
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
            <Card variant="muted">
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
            </Card>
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
                  <Stack
                    direction="horizontal"
                    justify="between"
                    align="center"
                    wrap="wrap"
                    gap={2}
                  >
                    <Text type="label" color="secondary">
                      Corrected version
                    </Text>
                    <IconButton
                      label="Full transcript view"
                      tooltip="Full transcript view"
                      size="sm"
                      variant="ghost"
                      icon={<Expand size={14} />}
                      onClick={() => openFullView('corrected')}
                    />
                  </Stack>
                  <div {...stylex.props(styles.prose)}>
                    {correctedSegments.map((seg, idx) =>
                      seg.mistake ? (
                        <span
                          key={`${seg.mistake.id}-${idx}`}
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
                            selectedMistakeId === seg.mistake.id &&
                              styles.highlightActive,
                          )}
                          title={`${MISTAKE_CATEGORY_META[seg.mistake.category].label}: ${seg.mistake.original} → ${seg.mistake.correction}`}
                        >
                          {seg.text}
                        </span>
                      ) : (
                        renderClickableText(seg.text, `c-seg-${idx}`)
                      ),
                    )}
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
                    <Stack direction="horizontal" gap={1} align="center">
                      <IconButton
                        label="Full verbatim transcript"
                        tooltip="Full verbatim transcript"
                        size="sm"
                        variant="ghost"
                        icon={<Expand size={14} />}
                        onClick={() => openFullView('verbatim')}
                      />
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
                  </Stack>

                  {showVerbatim ? (
                    <div {...stylex.props(styles.verbatimProse)}>
                      {verbatimSegments.map((seg, idx) =>
                        seg.mistake ? (
                          <button
                            key={`v-${seg.mistake.id}-${idx}`}
                            type="button"
                            onClick={() => selectMistake(seg.mistake!.id, true)}
                            {...stylex.props(
                              styles.highlightSpan,
                              highlightStyleForCategory(seg.mistake.category),
                              selectedMistakeId === seg.mistake.id &&
                                styles.highlightActive,
                            )}
                          >
                            {seg.text}
                          </button>
                        ) : (
                          renderClickableText(seg.text, `v-seg-${idx}`)
                        ),
                      )}
                    </div>
                  ) : null}
                </Stack>
              ) : null}

              {entry.mistakes.length > 0 ? (
                <>
                  <Divider />
                  <Stack gap={2}>
                    <Stack direction="horizontal" gap={2} align="center">
                      <Text type="label" color="secondary">
                        Corrections
                      </Text>
                      <Badge variant="neutral" label={entry.mistakes.length} />
                    </Stack>

                    <List hasDividers edge="flush" density="spacious">
                      {entry.mistakes.map((mistake) => {
                        const meta = MISTAKE_CATEGORY_META[mistake.category]
                        const canAddWord = isWordAddableCategory(
                          mistake.category,
                        )
                        const alreadySaved =
                          localSavedIds.has(mistake.id) ||
                          isMistakeSaved(mistake, savedSet)
                        const isFocused = selectedMistakeId === mistake.id

                        return (
                          <ListItem
                            key={mistake.id}
                            itemKey={mistake.id}
                            ref={(el) => {
                              if (el) {
                                mistakeItemRefs.current.set(mistake.id, el)
                              } else {
                                mistakeItemRefs.current.delete(mistake.id)
                              }
                            }}
                            align="first-line"
                            isSelected={isFocused}
                            onClick={() => selectMistake(mistake.id, false)}
                            xstyle={styles.mistakeListItem}
                            label={
                              <Stack gap={1.5} align="start">
                                <Badge
                                  variant={badgeVariantForCategory(
                                    mistake.category,
                                  )}
                                  label={meta.label}
                                />
                                <Stack
                                  direction="horizontal"
                                  gap={1.5}
                                  align="center"
                                  wrap="wrap"
                                >
                                  <span
                                    {...stylex.props(styles.mistakeOriginal)}
                                  >
                                    {mistake.original}
                                  </span>
                                  <ArrowRight size={14} />
                                  <span
                                    {...stylex.props(styles.mistakeCorrection)}
                                  >
                                    {mistake.correction}
                                  </span>
                                </Stack>
                                <Text type="body" color="primary">
                                  {mistake.explanation}
                                </Text>
                              </Stack>
                            }
                            endContent={
                              canAddWord ? (
                                <IconButton
                                  label={
                                    alreadySaved
                                      ? 'Saved to words'
                                      : 'Add to words'
                                  }
                                  tooltip={
                                    alreadySaved
                                      ? 'Saved to words'
                                      : 'Add to words'
                                  }
                                  size="sm"
                                  variant={alreadySaved ? 'ghost' : 'secondary'}
                                  icon={
                                    alreadySaved ? (
                                      <BookMarked size={15} />
                                    ) : (
                                      <Bookmark size={15} />
                                    )
                                  }
                                  isDisabled={alreadySaved}
                                  isLoading={addingMistakeId === mistake.id}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void handleAddWord(mistake)
                                  }}
                                />
                              ) : undefined
                            }
                          />
                        )
                      })}
                    </List>
                  </Stack>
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

      {hasTranscript ? (
        <Dialog
          variant="fullscreen"
          isOpen={isFullViewOpen}
          onOpenChange={setIsFullViewOpen}
          aria-label="Full transcript view"
        >
          <Layout
            header={
              <DialogHeader
                title="Full transcript"
                subtitle={`${formatEntryTime(entry.createdAt)} · ${formatDuration(entry.durationSeconds)}`}
                onOpenChange={setIsFullViewOpen}
                hasDivider
                endContent={
                  <IconButton
                    label={copiedFullView ? 'Copied' : 'Copy transcript'}
                    tooltip={copiedFullView ? 'Copied' : 'Copy transcript'}
                    size="sm"
                    variant="ghost"
                    icon={
                      copiedFullView ? <Check size={15} /> : <Copy size={15} />
                    }
                    onClick={() => void handleCopyFullTranscript()}
                  />
                }
              />
            }
            content={
              <LayoutContent isScrollable>
                <div
                  {...stylex.props(
                    fullViewTab === 'side-by-side'
                      ? styles.fullViewWideContainer
                      : styles.fullViewContainer,
                  )}
                >
                  <Stack gap={5}>
                    <TabList
                      value={fullViewTab}
                      onChange={(val) => setFullViewTab(val as FullViewTab)}
                      hasDivider
                      role="tablist"
                    >
                      {entry.correctedText ? (
                        <Tab
                          value="corrected"
                          label="Corrected"
                          panelId={`entry-panel-corrected-${entry.id}`}
                        />
                      ) : null}
                      {entry.transcript ? (
                        <Tab
                          value="verbatim"
                          label="Verbatim"
                          panelId={`entry-panel-verbatim-${entry.id}`}
                        />
                      ) : null}
                      {entry.correctedText && entry.transcript ? (
                        <Tab
                          value="side-by-side"
                          label="Side by side"
                          panelId={`entry-panel-side-by-side-${entry.id}`}
                        />
                      ) : null}
                    </TabList>

                    {fullViewTab === 'corrected' && entry.correctedText ? (
                      <div
                        id={`entry-panel-corrected-${entry.id}`}
                        role="tabpanel"
                        {...stylex.props(styles.fullViewProse)}
                      >
                        {renderClickableText(
                          entry.correctedText,
                          'full-c',
                          true,
                        )}
                      </div>
                    ) : null}

                    {fullViewTab === 'verbatim' && entry.transcript ? (
                      <div
                        id={`entry-panel-verbatim-${entry.id}`}
                        role="tabpanel"
                        {...stylex.props(styles.fullViewProse)}
                      >
                        {renderClickableText(entry.transcript, 'full-v', true)}
                      </div>
                    ) : null}

                    {fullViewTab === 'side-by-side' &&
                    entry.correctedText &&
                    entry.transcript ? (
                      <div
                        id={`entry-panel-side-by-side-${entry.id}`}
                        role="tabpanel"
                        {...stylex.props(styles.sideBySideGrid)}
                      >
                        <Stack gap={2}>
                          <Text type="label" color="secondary">
                            Corrected
                          </Text>
                          <div {...stylex.props(styles.fullViewProse)}>
                            {renderClickableText(
                              entry.correctedText,
                              'full-sbs-c',
                              true,
                            )}
                          </div>
                        </Stack>
                        <Stack gap={2}>
                          <Text type="label" color="secondary">
                            Verbatim
                          </Text>
                          <div {...stylex.props(styles.fullViewProse)}>
                            {renderClickableText(
                              entry.transcript,
                              'full-sbs-v',
                              true,
                            )}
                          </div>
                        </Stack>
                      </div>
                    ) : null}
                  </Stack>
                </div>
              </LayoutContent>
            }
          />
        </Dialog>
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
