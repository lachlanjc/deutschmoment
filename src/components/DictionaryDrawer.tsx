import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Divider } from '@astryxdesign/core/Divider'
import { BottomSheet } from '@astryxdesign/core/BottomSheet'
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { colorVars, spacingVars } from '@astryxdesign/core/theme/tokens.stylex'
import { ArrowRotateClockwise, Search, VolumeUp } from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { stripEnglishGloss, useGermanSpeech } from '../lib/tts'
import { lookupWordFn, type WordItem } from '../server/functions'
import { useDictionary } from './DictionaryContext'

const styles = stylex.create({
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: spacingVars['--spacing-3'],
  },
  searchRow: {
    display: 'flex',
    gap: spacingVars['--spacing-2'],
    alignItems: 'flex-end',
  },
  inputGrow: {
    flexGrow: 1,
    minWidth: 0,
  },
  germanHead: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.5rem',
    fontWeight: 600,
    lineHeight: 1.25,
    color: colorVars['--color-text-primary'],
  },
  exampleBox: {
    padding: spacingVars['--spacing-3'],
    backgroundColor: colorVars['--color-background-muted'],
    borderLeftWidth: '3px',
    borderLeftStyle: 'solid',
    borderLeftColor: colorVars['--color-accent'],
  },
  recentButton: {
    textAlign: 'left',
    width: '100%',
    backgroundColor: 'transparent',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-border'],
    paddingBlock: spacingVars['--spacing-2'],
    paddingInline: spacingVars['--spacing-3'],
    cursor: 'pointer',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacingVars['--spacing-2'],
    color: colorVars['--color-text-primary'],
  },
})

function genderBadgeVariant(gender: string | null) {
  if (!gender) return 'neutral' as const
  const g = gender.toLowerCase()
  if (g === 'der') return 'blue' as const
  if (g === 'die') return 'red' as const
  if (g === 'das') return 'green' as const
  return 'neutral' as const
}

export function DictionaryDrawer() {
  const {
    isOpen,
    initialQuery,
    clearInitialQuery,
    closeDrawer,
    currentEntryId,
    recentLookups,
    recordLookup,
  } = useDictionary()

  const [query, setQuery] = useState('')
  const [linkToEntry, setLinkToEntry] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    word: WordItem
    isNew: boolean
    fromCache: boolean
  } | null>(null)
  const { isSupported: ttsSupported, speakingText, speak, stop } =
    useGermanSpeech()

  useEffect(() => {
    if (!isOpen) stop()
  }, [isOpen, stop])

  const performLookup = useCallback(
    async (rawQuery: string, opts?: { refresh?: boolean }) => {
      const trimmed = rawQuery.trim()
      if (!trimmed) return
      setLoading(true)
      setError(null)
      try {
        const res = await lookupWordFn({
          data: {
            query: trimmed,
            sourceEntryId:
              linkToEntry && currentEntryId ? currentEntryId : null,
            refresh: opts?.refresh,
          },
        })
        setResult(res)
        recordLookup(res.word)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Dictionary lookup failed',
        )
      } finally {
        setLoading(false)
      }
    },
    [currentEntryId, linkToEntry, recordLookup],
  )

  useEffect(() => {
    if (isOpen && initialQuery) {
      setQuery(initialQuery)
      clearInitialQuery()
      void performLookup(initialQuery)
    }
  }, [clearInitialQuery, initialQuery, isOpen, performLookup])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void performLookup(query)
  }

  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  const drawerContent = (
    <Layout
        header={
          <DrawerHeader
            title="Dictionary"
            subtitle="English or German"
            onOpenChange={(open) => {
              if (!open) closeDrawer()
            }}
            hasDivider
          />
        }
        content={
          <LayoutContent isScrollable>
            <Stack gap={4}>
              <form onSubmit={handleSubmit} {...stylex.props(styles.form)}>
                <div {...stylex.props(styles.searchRow)}>
                  <div {...stylex.props(styles.inputGrow)}>
                    <TextInput
                      label="Word or phrase"
                      placeholder="e.g. conversation, trotzdem, versprechen"
                      value={query}
                      onChange={setQuery}
                      startIcon={<Search size={16} />}
                      hasClear
                      hasAutoFocus
                    />
                  </div>
                  <Button
                    type="submit"
                    label="Look up"
                    variant="primary"
                    isLoading={loading}
                    isDisabled={!query.trim()}
                  />
                </div>

                {currentEntryId ? (
                  <CheckboxInput
                    label="Link lookup to current journal entry"
                    size="sm"
                    value={linkToEntry}
                    onChange={setLinkToEntry}
                  />
                ) : null}
              </form>

              {error ? (
                <Banner
                  status="error"
                  title="Lookup failed"
                  description={error}
                />
              ) : null}

              {loading ? (
                <Card variant="muted">
                  <Stack direction="horizontal" gap={3} align="center">
                    <Spinner size="md" />
                    <Text type="supporting">
                      Looking up lemma, grammar forms, and example…
                    </Text>
                  </Stack>
                </Card>
              ) : null}

              {result ? (
                <Card elevation="low">
                  <Stack gap={3}>
                    <Stack
                      direction="horizontal"
                      justify="between"
                      align="start"
                      wrap="wrap"
                      gap={2}
                    >
                      <Stack gap={1}>
                        <Stack direction="horizontal" gap={1.5} align="center">
                          <div {...stylex.props(styles.germanHead)}>
                            {result.word.german}
                          </div>
                          {ttsSupported ? (
                            <IconButton
                              label="Listen to pronunciation"
                              tooltip="Listen (de-DE)"
                              size="sm"
                              variant={
                                speakingText === result.word.german
                                  ? 'secondary'
                                  : 'ghost'
                              }
                              icon={<VolumeUp size={15} />}
                              onClick={() => speak(result.word.german)}
                            />
                          ) : null}
                        </Stack>
                        <Text type="large" weight="medium" color="secondary">
                          {result.word.english}
                        </Text>
                      </Stack>
                      <Stack
                        direction="horizontal"
                        gap={1.5}
                        wrap="wrap"
                        align="center"
                      >
                        {result.word.gender ? (
                          <Badge
                            variant={genderBadgeVariant(result.word.gender)}
                            label={result.word.gender}
                          />
                        ) : null}
                        <Badge
                          variant="neutral"
                          label={result.word.partOfSpeech}
                        />
                        <Badge
                          variant={result.isNew ? 'success' : 'info'}
                          label={
                            result.isNew
                              ? 'Added to words'
                              : `Looked up ${result.word.lookupCount}×`
                          }
                        />
                        <IconButton
                          label="Refresh definition"
                          tooltip={
                            result.fromCache
                              ? 'Loaded from saved words · click to refresh via AI'
                              : 'Refresh definition via AI'
                          }
                          size="sm"
                          variant="ghost"
                          icon={<ArrowRotateClockwise size={14} />}
                          isDisabled={loading}
                          onClick={() =>
                            void performLookup(result.word.german, {
                              refresh: true,
                            })
                          }
                        />
                      </Stack>
                    </Stack>

                    <Stack direction="horizontal" gap={3} wrap="wrap">
                      <Text type="supporting">
                        Lemma: <strong>{result.word.lemma}</strong>
                      </Text>
                      {result.word.plural ? (
                        <Text type="supporting">
                          Plural: <strong>{result.word.plural}</strong>
                        </Text>
                      ) : null}
                      {result.word.verbForms ? (
                        <Text type="supporting">
                          Forms: <strong>{result.word.verbForms}</strong>
                        </Text>
                      ) : null}
                    </Stack>

                    {result.word.example ? (
                      <div {...stylex.props(styles.exampleBox)}>
                        <Stack
                          direction="horizontal"
                          justify="between"
                          align="start"
                          gap={2}
                        >
                          <Text type="body">{result.word.example}</Text>
                          {ttsSupported ? (
                            <IconButton
                              label="Listen to example"
                              tooltip="Listen to example"
                              size="sm"
                              variant={
                                speakingText ===
                                stripEnglishGloss(result.word.example)
                                  ? 'secondary'
                                  : 'ghost'
                              }
                              icon={<VolumeUp size={14} />}
                              onClick={() =>
                                speak(stripEnglishGloss(result.word.example!))
                              }
                            />
                          ) : null}
                        </Stack>
                      </div>
                    ) : null}
                  </Stack>
                </Card>
              ) : null}

              {recentLookups.length > 0 ? (
                <>
                  <Divider />
                  <Stack gap={2}>
                    <Text type="label" color="secondary">
                      Recent this session
                    </Text>
                    {recentLookups.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setResult({ word: item, isNew: false, fromCache: true })
                        }
                        {...stylex.props(styles.recentButton)}
                      >
                        <Stack
                          direction="horizontal"
                          gap={2}
                          align="center"
                          wrap="wrap"
                        >
                          <Text weight="semibold">{item.german}</Text>
                          <Text type="supporting">{item.english}</Text>
                        </Stack>
                        <Badge
                          variant="neutral"
                          label={`${item.lookupCount}×`}
                        />
                      </button>
                    ))}
                  </Stack>
                </>
              ) : null}
            </Stack>
          </LayoutContent>
        }
      />
  )

  if (isMobile) {
    return (
      <BottomSheet
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) closeDrawer()
        }}
        label="German-English quick dictionary"
      >
        {drawerContent}
      </BottomSheet>
    )
  }

  return (
    <Drawer
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) closeDrawer()
      }}
      side="end"
      width={440}
      hasScrim={false}
      label="German-English quick dictionary"
    >
      {drawerContent}
    </Drawer>
  )
}
