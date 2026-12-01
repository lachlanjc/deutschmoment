import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { samanIconRegistry } from './samanIcons'

export const notebookTheme = defineTheme({
  name: 'notebook',
  extends: neutralTheme,
  icons: samanIconRegistry,
  typography: {
    // scale: { base: 15, ratio: 1.18 },
    body: {
      family: 'Oracle Plus',
      fallbacks:
        '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    },
    heading: {
      family: 'Oracle Triple',
      fallbacks: 'Georgia, "Times New Roman", serif',
      weights: { 1: 'semibold', 2: 'semibold', 3: 'semibold', 4: 'semibold' },
    },
    code: {
      family: '"JetBrains Mono"',
      fallbacks: '"SF Mono", Monaco, Consolas, monospace',
    },
  },
  motion: { fast: 130, medium: 280, slow: 650, ratio: 0.75 },
  tokens: {
    // Rounded notebook feel
    '--radius-inner': '0px',
    '--radius-element': '0px',
    '--radius-container': '2px',
  },
  components: {
    card: {
      base: {
        padding: 'var(--spacing-5)',
      },
    },
  },
})
