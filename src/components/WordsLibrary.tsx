import { Badge } from '@astryxdesign/core/Badge'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { List, ListItem } from '@astryxdesign/core/List'
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl'
import { Stack, StackItem } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import {
  ArrowUpRight,
  Search,
  Trash,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useMemo, useState } from 'react'
import { isWordDue } from '../lib/srs'
import { useGermanSpeech } from '../lib/tts'
import type { WordItem } from '../server/words'

function formatDueStatus(word: WordItem, now: number) {
  if (isWordDue(word.dueAt, now)) {
    return <Badge variant="warning" label="Due" />
  }
  const diffDays = Math.max(
    1,
    Math.ceil((word.dueAt - now) / (24 * 60 * 60 * 1000)),
  )
  return (
    <Text type="supporting" hasTabularNumbers>
      In {diffDays}d
    </Text>
  )
}

interface WordsLibraryProps {
  words: WordItem[]
  now: number
  onDeleteWord: (wordId: string) => Promise<void>
  onOpenEntry: (entryId: string) => void
}

export function WordsLibrary({
  words,
  now,
  onDeleteWord,
  onOpenEntry,
}: WordsLibraryProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [posFilter, setPosFilter] = useState<string>('all')
  const { isSupported: ttsSupported, speakingText, speak } = useGermanSpeech()

  const partsOfSpeech = useMemo(() => {
    const set = new Set<string>()
    for (const w of words) {
      if (w.partOfSpeech) set.add(w.partOfSpeech)
    }
    return ['all', ...Array.from(set).sort()]
  }, [words])

  const filteredWords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return words.filter((w) => {
      if (posFilter !== 'all' && w.partOfSpeech !== posFilter) return false
      if (!q) return true
      return (
        w.german.toLowerCase().includes(q) ||
        w.english.toLowerCase().includes(q) ||
        w.lemma.toLowerCase().includes(q)
      )
    })
  }, [posFilter, searchQuery, words])

  return (
    <Stack gap={4}>
      <Stack
        direction="horizontal"
        justify="between"
        align="center"
        wrap="wrap"
        gap={3}
      >
        <StackItem size="fill">
          <TextInput
            label="Filter words"
            isLabelHidden
            placeholder="Search German, English, or lemma..."
            value={searchQuery}
            onChange={setSearchQuery}
            startIcon={<Search size={15} />}
            hasClear
          />
        </StackItem>

        {partsOfSpeech.length > 1 ? (
          <SegmentedControl
            size="sm"
            value={posFilter}
            onChange={setPosFilter}
            label="Filter by part of speech"
          >
            {partsOfSpeech.map((pos) => (
              <SegmentedControlItem
                key={pos}
                value={pos}
                label={pos === 'all' ? 'All' : pos}
              />
            ))}
          </SegmentedControl>
        ) : null}
      </Stack>

      {filteredWords.length === 0 ? (
        <EmptyState
          title="No matching words"
          description="Try clearing your search filter or look up a new word in the dictionary."
        />
      ) : (
        <List hasDividers edge="flush" density="spacious">
          {filteredWords.map((word) => {
            const metaLine = [
              word.partOfSpeech,
              word.plural ? `pl. ${word.plural}` : null,
              word.verbForms,
              `${word.lookupCount}×`,
            ]
              .filter(Boolean)
              .join(' · ')

            return (
              <ListItem
                key={word.id}
                itemKey={word.id}
                align="first-line"
                label={
                  <Stack
                    direction="horizontal"
                    gap={2}
                    align="center"
                    wrap="wrap"
                  >
                    <Text weight="semibold">{word.german}</Text>
                    <Text color="secondary">{word.english}</Text>
                  </Stack>
                }
                description={
                  <Stack gap={0.5}>
                    {metaLine ? (
                      <Text type="supporting">{metaLine}</Text>
                    ) : null}
                    {word.example ? (
                      <Text type="supporting">{word.example}</Text>
                    ) : null}
                  </Stack>
                }
                endContent={
                  <Stack direction="horizontal" gap={1.5} align="center">
                    {formatDueStatus(word, now)}
                    {ttsSupported ? (
                      <IconButton
                        label="Listen to pronunciation"
                        tooltip="Listen (de-DE)"
                        size="sm"
                        variant={
                          speakingText === word.german ? 'secondary' : 'ghost'
                        }
                        icon={<VolumeUp size={14} />}
                        onClick={() => speak(word.german)}
                      />
                    ) : null}
                    {word.sourceEntryId ? (
                      <IconButton
                        label="Open source entry"
                        tooltip="Open source entry"
                        size="sm"
                        variant="ghost"
                        icon={<ArrowUpRight size={14} />}
                        onClick={() => onOpenEntry(word.sourceEntryId!)}
                      />
                    ) : null}
                    <IconButton
                      label="Remove word"
                      tooltip="Remove word"
                      size="sm"
                      variant="ghost"
                      icon={<Trash size={14} />}
                      onClick={() => void onDeleteWord(word.id)}
                    />
                  </Stack>
                }
              />
            )
          })}
        </List>
      )}
    </Stack>
  )
}
