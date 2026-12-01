import * as stylex from '@stylexjs/stylex'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Layout, LayoutContent } from '@astryxdesign/core/Layout'
import { Stack } from '@astryxdesign/core/Stack'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Text } from '@astryxdesign/core/Text'
import { colorVars, spacingVars } from '@astryxdesign/core/theme/tokens.stylex'
import { Check, Copy } from '@saman-icons/react/sharp-outline'
import { useEffect, useState, type ReactNode } from 'react'

export type FullViewTab = 'corrected' | 'verbatim' | 'side-by-side'

const styles = stylex.create({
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

interface FullTranscriptDialogProps {
  entryId: string
  subtitle: string
  correctedText: string | null
  transcript: string | null
  isOpen: boolean
  initialTab: FullViewTab
  onOpenChange: (open: boolean) => void
  renderClickableText: (
    text: string,
    keyPrefix: string,
    closeFullView?: boolean,
  ) => ReactNode
}

export function FullTranscriptDialog({
  entryId,
  subtitle,
  correctedText,
  transcript,
  isOpen,
  initialTab,
  onOpenChange,
  renderClickableText,
}: FullTranscriptDialogProps) {
  const [fullViewTab, setFullViewTab] = useState<FullViewTab>(initialTab)
  const [copiedFullView, setCopiedFullView] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setFullViewTab(initialTab)
      setCopiedFullView(false)
    }
  }, [initialTab, isOpen])

  const handleCopyFullTranscript = async () => {
    let textToCopy = ''
    if (fullViewTab === 'corrected') {
      textToCopy = correctedText ?? transcript ?? ''
    } else if (fullViewTab === 'verbatim') {
      textToCopy = transcript ?? correctedText ?? ''
    } else {
      const parts: string[] = []
      if (correctedText) parts.push(`Corrected:\n${correctedText}`)
      if (transcript) parts.push(`Verbatim:\n${transcript}`)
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

  return (
    <Dialog
      variant="fullscreen"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      aria-label="Full transcript view"
    >
      <Layout
        header={
          <DialogHeader
            title="Full transcript"
            subtitle={subtitle}
            onOpenChange={onOpenChange}
            hasDivider
            endContent={
              <IconButton
                label={copiedFullView ? 'Copied' : 'Copy transcript'}
                tooltip={copiedFullView ? 'Copied' : 'Copy transcript'}
                size="sm"
                variant="ghost"
                icon={copiedFullView ? <Check size={15} /> : <Copy size={15} />}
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
                  {correctedText ? (
                    <Tab
                      value="corrected"
                      label="Corrected"
                      panelId={`entry-panel-corrected-${entryId}`}
                    />
                  ) : null}
                  {transcript ? (
                    <Tab
                      value="verbatim"
                      label="Verbatim"
                      panelId={`entry-panel-verbatim-${entryId}`}
                    />
                  ) : null}
                  {correctedText && transcript ? (
                    <Tab
                      value="side-by-side"
                      label="Side by side"
                      panelId={`entry-panel-side-by-side-${entryId}`}
                    />
                  ) : null}
                </TabList>

                {fullViewTab === 'corrected' && correctedText ? (
                  <div
                    id={`entry-panel-corrected-${entryId}`}
                    role="tabpanel"
                    {...stylex.props(styles.fullViewProse)}
                  >
                    {renderClickableText(correctedText, 'full-c', true)}
                  </div>
                ) : null}

                {fullViewTab === 'verbatim' && transcript ? (
                  <div
                    id={`entry-panel-verbatim-${entryId}`}
                    role="tabpanel"
                    {...stylex.props(styles.fullViewProse)}
                  >
                    {renderClickableText(transcript, 'full-v', true)}
                  </div>
                ) : null}

                {fullViewTab === 'side-by-side' &&
                correctedText &&
                transcript ? (
                  <div
                    id={`entry-panel-side-by-side-${entryId}`}
                    role="tabpanel"
                    {...stylex.props(styles.sideBySideGrid)}
                  >
                    <Stack gap={2}>
                      <Text type="label" color="secondary">
                        Corrected
                      </Text>
                      <div {...stylex.props(styles.fullViewProse)}>
                        {renderClickableText(
                          correctedText,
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
                        {renderClickableText(transcript, 'full-sbs-v', true)}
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
  )
}
