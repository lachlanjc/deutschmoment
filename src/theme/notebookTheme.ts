import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

export const notebookTheme = defineTheme({
  name: 'notebook',
  extends: neutralTheme,
  typography: {
    scale: { base: 15, ratio: 1.18 },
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
    //     // Warm notebook surfaces
    //     '--color-background-body': ['#FAF6EF', '#171411'],
    //     '--color-background-surface': ['#FFFDF9', '#211D18'],
    //     '--color-background-card': ['#FFFDF9', '#231E19'],
    //     '--color-background-popover': ['#FFFDF9', '#2A241E'],
    //     '--color-background-muted': ['#F2EAE0', '#2B251F'],
    //
    //     // Warm espresso ink
    //     '--color-text-primary': ['#251D17', '#F5EFE6'],
    //     '--color-text-secondary': ['#6B5D50', '#B8AA99'],
    //     '--color-text-disabled': ['#A39484', '#6E6358'],
    //     '--color-icon-primary': ['#251D17', '#F5EFE6'],
    //     '--color-icon-secondary': ['#6B5D50', '#B8AA99'],
    //
    //     // Terracotta ink accent
    //     '--color-accent': ['#B84A39', '#D96B59'],
    //     '--color-accent-muted': ['rgba(184, 74, 57, 0.14)', 'rgba(217, 107, 89, 0.24)'],
    //     '--color-on-accent': ['#FFFDF9', '#171411'],
    //     '--color-text-accent': ['#9E3B2C', '#EA8978'],
    //     '--color-icon-accent': ['#B84A39', '#D96B59'],
    //
    //     // Warm stone borders
    //     '--color-border': ['rgba(92, 68, 46, 0.14)', 'rgba(245, 239, 230, 0.14)'],
    //     '--color-border-emphasized': ['#D8CCBC', '#473D34'],
    //     '--color-neutral': ['rgba(92, 68, 46, 0.08)', 'rgba(245, 239, 230, 0.12)'],
    //     '--color-overlay': ['rgba(37, 29, 23, 0.45)', 'rgba(15, 12, 10, 0.75)'],
    //     '--color-overlay-hover': ['rgba(92, 68, 46, 0.06)', 'rgba(245, 239, 230, 0.08)'],
    //     '--color-overlay-pressed': ['rgba(92, 68, 46, 0.12)', 'rgba(245, 239, 230, 0.15)'],
    //
    //     // Semantic notebook statuses
    //     '--color-success': ['#3D7A5A', '#62A882'],
    //     '--color-success-muted': ['rgba(61, 122, 90, 0.15)', 'rgba(98, 168, 130, 0.22)'],
    //     '--color-warning': ['#B57B24', '#DFA348'],
    //     '--color-warning-muted': ['rgba(181, 123, 36, 0.16)', 'rgba(223, 163, 72, 0.24)'],
    //     '--color-error': ['#B83B3B', '#E56969'],
    //     '--color-error-muted': ['rgba(184, 59, 59, 0.15)', 'rgba(229, 105, 105, 0.24)'],
    //     '--color-info': ['#3C6382', '#6DA3C7'],
    //     '--color-info-muted': ['rgba(60, 99, 130, 0.15)', 'rgba(109, 163, 199, 0.24)'],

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
