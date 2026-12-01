import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Stack } from '@astryxdesign/core/Stack'
import { Table, proportional, type TableColumn } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { spacingVars } from '@astryxdesign/core/theme/tokens.stylex'
import {
  ArrowUpRight,
  Search,
  Trash,
  VolumeUp,
} from '@saman-icons/react/sharp-outline'
import { useMemo, useState } from 'react'
import { isWordDue } from '../lib/srs'
import { useGermanSpeech } from '../lib/tts'
import type { WordItem } from '../server/functions'

const styles = stylex.create({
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
              onClick={() => onOpenEntry(row.sourceEntryId!)}
            />
          ) : null}
          <Button
            label="Delete word"
            variant="ghost"
            size="sm"
            icon={<Trash size={14} />}
            isIconOnly
            onClick={() => void onDeleteWord(row.id)}
          />
        </Stack>
      ),
    },
  ]

  return (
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
                  filteredWords as Array<WordItem & Record<string, unknown>>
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
                      <Badge variant="neutral" label={word.partOfSpeech} />
                      <Badge variant="info" label={`${word.lookupCount}×`} />
                      {formatDueBadge(word, now)}
                    </Stack>
                  </Stack>
                  {word.plural ? (
                    <Text type="supporting">Plural: {word.plural}</Text>
                  ) : null}
                  {word.verbForms ? (
                    <Text type="supporting">Forms: {word.verbForms}</Text>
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
                        onClick={() => onOpenEntry(word.sourceEntryId!)}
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
                            speakingText === word.german ? 'secondary' : 'ghost'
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
                        onClick={() => void onDeleteWord(word.id)}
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
  )
}
