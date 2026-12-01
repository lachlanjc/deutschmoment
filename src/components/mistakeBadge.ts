import type { BadgeVariant } from '@astryxdesign/core/Badge'
import {
  MISTAKE_CATEGORY_META,
  type MistakeCategory,
  type MistakeTone,
} from '../lib/mistakes'

const TONE_BADGE_MAP: Record<MistakeTone, BadgeVariant> = {
  terracotta: 'red',
  ochre: 'yellow',
  cobalt: 'blue',
  plum: 'purple',
  sage: 'green',
  stone: 'neutral',
}

export function badgeVariantForCategory(
  category: MistakeCategory,
): BadgeVariant {
  return TONE_BADGE_MAP[MISTAKE_CATEGORY_META[category].tone]
}
