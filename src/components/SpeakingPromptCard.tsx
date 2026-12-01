import * as stylex from '@stylexjs/stylex'
import { Card } from '@astryxdesign/core/Card'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import {
  colorVars,
  radiusVars,
  spacingVars,
} from '@astryxdesign/core/theme/tokens.stylex'
import { ArrowRotateClockwise } from '@saman-icons/react/sharp-outline'
import { useState } from 'react'
import { getDailySpeakingPrompt } from '../lib/prompts'
import type { WordItem } from '../server/functions'

const styles = stylex.create({
  promptGerman: {
    fontFamily: 'var(--font-family-serif)',
    fontSize: '1.125rem',
    lineHeight: 1.5,
    color: colorVars['--color-text-primary'],
  },
  warmUpChip: {
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colorVars['--color-border'],
    borderRadius: radiusVars['--radius-element'],
    backgroundColor: {
      default: colorVars['--color-background-card'],
      ':hover': colorVars['--color-background-muted'],
    },
    color: colorVars['--color-text-primary'],
    paddingBlock: '2px',
    paddingInline: spacingVars['--spacing-2'],
    fontSize: '0.875rem',
    cursor: 'pointer',
  },
})

interface SpeakingPromptCardProps {
  date: string
  warmUpWords: WordItem[]
  onSelectWord: (german: string) => void
}

export function SpeakingPromptCard({
  date,
  warmUpWords,
  onSelectWord,
}: SpeakingPromptCardProps) {
  const [promptOffset, setPromptOffset] = useState(0)
  const dailyPrompt = getDailySpeakingPrompt(date, promptOffset)

  return (
    <Card variant="muted">
      <Stack gap={3}>
        <Stack direction="horizontal" justify="between" align="center" gap={2}>
          <Text type="label" color="secondary">
            Speaking prompt
          </Text>
          <IconButton
            label="Another prompt"
            tooltip="Another prompt"
            size="sm"
            variant="ghost"
            icon={<ArrowRotateClockwise size={14} />}
            onClick={() => setPromptOffset((n) => n + 1)}
          />
        </Stack>
        <Stack gap={0.5}>
          <div {...stylex.props(styles.promptGerman)}>{dailyPrompt.german}</div>
          <Text type="supporting">{dailyPrompt.english}</Text>
        </Stack>
        {warmUpWords.length > 0 ? (
          <Stack direction="horizontal" gap={1.5} align="center" wrap="wrap">
            <Text type="supporting">Try using today:</Text>
            {warmUpWords.map((word) => (
              <button
                key={word.id}
                type="button"
                onClick={() => onSelectWord(word.german)}
                {...stylex.props(styles.warmUpChip)}
              >
                {word.german}
              </button>
            ))}
          </Stack>
        ) : null}
      </Stack>
    </Card>
  )
}
