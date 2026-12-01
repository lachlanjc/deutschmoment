import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Blockquote } from '@astryxdesign/core/Blockquote'
import { BottomSheet } from '@astryxdesign/core/BottomSheet'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Divider } from '@astryxdesign/core/Divider'
import { Drawer, DrawerHeader } from '@astryxdesign/core/Drawer'
import { Heading } from '@astryxdesign/core/Heading'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { List, ListItem } from '@astryxdesign/core/List'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Stack, StackItem } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import {
  ArrowRotateClockwise,
  Search,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { stripEnglishGloss, useGermanSpeech } from '../lib/tts'
import { lookupWordFn, type WordItem } from '../server/words'
import { useDictionary } from './DictionaryContext'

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
  const {
    isSupported: ttsSupported,
    speakingText,
    speak,
    stop,
  } = useGermanSpeech()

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

  const exampleSpeechText = result?.word.example
    ? stripEnglishGloss(result.word.example)
    : ''

  const drawerContent = (
    <Layout
      header={
        <DrawerHeader
          title="Dictionary"
          onOpenChange={(open) => {
            if (!open) closeDrawer()
          }}
        />
      }
      content={
        <LayoutContent isScrollable>
          <Stack gap={4}>
            <form onSubmit={handleSubmit}>
              <Stack gap={3} paddingBlockStart={3}>
                <Stack direction="horizontal" gap={2} align="end">
                  <StackItem size="fill">
                    <TextInput
                      label="English or German"
                      placeholder="e.g. conversation, trotzdem, versprechen"
                      value={query}
                      onChange={setQuery}
                      startIcon={<Search size={16} />}
                      size="lg"
                      hasClear
                      hasAutoFocus
                    />
                  </StackItem>
                  <Button
                    type="submit"
                    label="Look up"
                    size="lg"
                    variant="primary"
                    isLoading={loading}
                    isDisabled={!query.trim()}
                  />
                </Stack>

                {currentEntryId ? (
                  <CheckboxInput
                    label="Link lookup to current journal entry"
                    size="sm"
                    value={linkToEntry}
                    onChange={setLinkToEntry}
                  />
                ) : null}
              </Stack>
            </form>

            {error ? (
              <Banner
                status="error"
                title="Lookup failed"
                description={error}
              />
            ) : null}

            {loading ? (
              <Stack
                direction="horizontal"
                gap={2}
                align="center"
                paddingBlock={1}
              >
                <Spinner size="sm" />
                <Text type="supporting">
                  Looking up lemma, grammar forms, and example...
                </Text>
              </Stack>
            ) : null}

            {result ? (
              <Card elevation="low">
                <Stack gap={3}>
                  <Stack
                    direction="horizontal"
                    justify="between"
                    align="start"
                    gap={2}
                  >
                    <Stack gap={0.5}>
                      <Stack
                        direction="horizontal"
                        gap={2}
                        align="center"
                        wrap="wrap"
                      >
                        <Heading level={2}>{result.word.german}</Heading>
                        {result.word.gender ? (
                          <Badge
                            variant={genderBadgeVariant(result.word.gender)}
                            label={result.word.gender}
                          />
                        ) : null}
                      </Stack>
                      <Text type="large" weight="medium" color="secondary">
                        {result.word.english}
                      </Text>
                    </Stack>
                    <Stack direction="horizontal" gap={1} align="center">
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
                          icon={<VolumeUp size={16} />}
                          onClick={() => speak(result.word.german)}
                        />
                      ) : null}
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

                  <MetadataList orientation="vertical">
                    <MetadataListItem label="Part of speech">
                      {result.word.partOfSpeech}
                    </MetadataListItem>
                    <MetadataListItem label="Lemma">
                      {result.word.lemma}
                    </MetadataListItem>
                    {result.word.plural ? (
                      <MetadataListItem label="Plural">
                        {result.word.plural}
                      </MetadataListItem>
                    ) : null}
                    {result.word.verbForms ? (
                      <MetadataListItem label="Forms">
                        {result.word.verbForms}
                      </MetadataListItem>
                    ) : null}
                    <MetadataListItem label="History">
                      {result.isNew
                        ? 'Added to words'
                        : `${result.word.lookupCount}× looked up`}
                    </MetadataListItem>
                  </MetadataList>

                  {result.word.example ? (
                    <Blockquote>
                      <Stack
                        direction="horizontal"
                        justify="between"
                        align="start"
                        gap={2}
                      >
                        <StackItem size="fill">
                          <Text type="body">{result.word.example}</Text>
                        </StackItem>
                        {ttsSupported ? (
                          <IconButton
                            label="Listen to example"
                            tooltip="Listen to example"
                            size="sm"
                            variant={
                              speakingText === exampleSpeechText
                                ? 'secondary'
                                : 'ghost'
                            }
                            icon={<VolumeUp size={14} />}
                            onClick={() => speak(exampleSpeechText)}
                          />
                        ) : null}
                      </Stack>
                    </Blockquote>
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
                  <List hasDividers edge="flush" density="compact">
                    {recentLookups.map((item) => (
                      <ListItem
                        key={item.id}
                        itemKey={item.id}
                        label={item.german}
                        description={item.english}
                        endContent={
                          <Text type="supporting" hasTabularNumbers>
                            {item.lookupCount}×
                          </Text>
                        }
                        onClick={() =>
                          setResult({
                            word: item,
                            isNew: false,
                            fromCache: true,
                          })
                        }
                      />
                    ))}
                  </List>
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
