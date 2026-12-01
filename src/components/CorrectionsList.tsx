import * as stylex from '@stylexjs/stylex'
import { Badge } from '@astryxdesign/core/Badge'
import { AlertDialog } from '@astryxdesign/core/AlertDialog'
import { IconButton } from '@astryxdesign/core/IconButton'
import { List, ListItem } from '@astryxdesign/core/List'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { colorVars } from '@astryxdesign/core/theme/tokens.stylex'
import { ArrowRight, Bookmark, Trash } from '@saman-icons/react/sharp-outline'
import { Bookmark as BookmarkFilled } from '@saman-icons/react/sharp-filled'
import { useState, type RefObject } from 'react'
import { MISTAKE_CATEGORY_META, isWordAddableCategory } from '../lib/mistakes'
import type { ClientMistake } from '../server/entries'
import { badgeVariantForCategory } from './mistakeBadge'

const styles = stylex.create({
  mistakeListItem: {},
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
})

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

interface CorrectionsListProps {
  mistakes: ClientMistake[]
  selectedMistakeId: string | null
  savedSet: Set<string>
  localSavedIds: Set<string>
  addingMistakeId: string | null
  deletingMistakeId?: string | null
  mistakeItemRefs: RefObject<Map<string, HTMLLIElement>>
  onSelectMistake: (mistakeId: string) => void
  onAddWord: (mistake: ClientMistake) => Promise<void>
  onDeleteMistake?: (mistakeId: string) => Promise<void>
}

export function CorrectionsList({
  mistakes,
  selectedMistakeId,
  savedSet,
  localSavedIds,
  addingMistakeId,
  deletingMistakeId,
  mistakeItemRefs,
  onSelectMistake,
  onAddWord,
  onDeleteMistake,
}: CorrectionsListProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  return (
    <Stack gap={2}>
      <Stack direction="horizontal" gap={2} align="center">
        <Text type="label" color="secondary">
          Corrections
        </Text>
        <Badge variant="neutral" label={mistakes.length} />
      </Stack>

      <List hasDividers edge="flush" density="spacious">
        {mistakes.map((mistake) => {
          const meta = MISTAKE_CATEGORY_META[mistake.category]
          const canAddWord = isWordAddableCategory(mistake.category)
          const alreadySaved =
            localSavedIds.has(mistake.id) || isMistakeSaved(mistake, savedSet)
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
              onClick={() => onSelectMistake(mistake.id)}
              xstyle={styles.mistakeListItem}
              label={
                <Stack gap={1.5} align="start">
                  <Badge
                    variant={badgeVariantForCategory(mistake.category)}
                    label={meta.label}
                  />
                  <Stack
                    direction="horizontal"
                    gap={1.5}
                    align="center"
                    wrap="wrap"
                  >
                    <span {...stylex.props(styles.mistakeOriginal)}>
                      {mistake.original}
                    </span>
                    <ArrowRight size={14} />
                    <span {...stylex.props(styles.mistakeCorrection)}>
                      {mistake.correction}
                    </span>
                  </Stack>
                  <Text type="body" color="primary">
                    {mistake.explanation}
                  </Text>
                </Stack>
              }
              endContent={
                canAddWord || onDeleteMistake ? (
                  <Stack direction="horizontal" gap={1} align="center">
                    {canAddWord ? (
                      <IconButton
                        label={alreadySaved ? 'Saved to words' : 'Add to words'}
                        tooltip={
                          alreadySaved ? 'Saved to words' : 'Add to words'
                        }
                        size="sm"
                        variant="ghost"
                        icon={
                          alreadySaved ? (
                            <BookmarkFilled size={16} />
                          ) : (
                            <Bookmark size={16} />
                          )
                        }
                        isDisabled={alreadySaved}
                        isLoading={addingMistakeId === mistake.id}
                        onClick={(e) => {
                          e.stopPropagation()
                          void onAddWord(mistake)
                        }}
                      />
                    ) : null}
                    {onDeleteMistake ? (
                      <IconButton
                        label="Delete correction"
                        tooltip="Delete correction"
                        size="sm"
                        variant="ghost"
                        icon={<Trash size={15} />}
                        isLoading={deletingMistakeId === mistake.id}
                        onClick={(e) => {
                          e.stopPropagation()
                          setPendingDeleteId(mistake.id)
                        }}
                      />
                    ) : null}
                  </Stack>
                ) : undefined
              }
            />
          )
        })}
      </List>

      {onDeleteMistake ? (
        <AlertDialog
          isOpen={pendingDeleteId !== null}
          onOpenChange={(open) => {
            if (!open) setPendingDeleteId(null)
          }}
          title="Delete correction?"
          description="This removes this correction note from the entry."
          actionLabel="Delete correction"
          actionVariant="destructive"
          onConfirm={() => {
            if (!pendingDeleteId) return
            const id = pendingDeleteId
            setPendingDeleteId(null)
            void onDeleteMistake(id)
          }}
        />
      ) : null}
    </Stack>
  )
}
