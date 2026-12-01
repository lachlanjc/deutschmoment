import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { samanIconRegistry } from './samanIcons'

const { icons: _neutralIcons, ...neutralThemeBase } = neutralTheme

export const notebookTheme = defineTheme({
  name: 'notebook',
  extends: neutralThemeBase,
  icons: samanIconRegistry,
  typography: {
    scale: { base: 15, ratio: 1.333 },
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
      family: 'ui-monospace',
      fallbacks: '"SF Mono", Monaco, Consolas, monospace',
    },
  },
  radius: { base: 0, multiplier: 0 },
  motion: { fast: 90, medium: 180, ratio: 0.75 },
  tokens: {
    '--color-accent': ['#E30613', '#FF2A2A'],
    '--color-on-accent': ['#FFFFFF', '#FFFFFF'],
    '--color-background-body': ['#FFFFFF', '#0A0A0A'],
    '--color-background-surface': ['#FFFFFF', '#0A0A0A'],
    '--color-background-card': ['#FFFFFF', '#0A0A0A'],
    '--color-background-muted': ['#F2F2F2', '#1A1A1A'],
    '--color-text-primary': ['#000000', '#FFFFFF'],
  },
  components: {
    card: {
      base: {
        boxShadow: 'none',
      },
    },
    item: {
      selected: {
        backgroundColor: 'rgba(128, 128, 128, 0.08)',
      },
    },
  },
})
