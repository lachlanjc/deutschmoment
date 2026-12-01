import * as stylex from '@stylexjs/stylex'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { colorVars, radiusVars } from '@astryxdesign/core/theme/tokens.stylex'
import { useMemo } from 'react'
import { MISTAKE_CATEGORY_META, type MistakeCategory } from '../lib/mistakes'
import type { InsightsData } from '../server/functions'

const SERIES_COLORS = [
  'var(--color-accent)',
  'var(--color-info)',
  'var(--color-warning)',
  'var(--color-success)',
]

const styles = stylex.create({
  barTrack: {
    width: '100%',
    height: '8px',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-background-muted'],
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radiusVars['--radius-full'],
    backgroundColor: colorVars['--color-accent'],
  },
  legendSwatch: {
    width: '10px',
    height: '10px',
    borderRadius: radiusVars['--radius-full'],
    display: 'inline-block',
  },
})

interface MistakeTrendsCardProps {
  categoryTotals: InsightsData['categoryTotals']
  weeklyTrends: InsightsData['weeklyTrends']
}

export function MistakeTrendsCard({
  categoryTotals,
  weeklyTrends,
}: MistakeTrendsCardProps) {
  const topTrendCategories = useMemo<MistakeCategory[]>(
    () =>
      categoryTotals
        .filter((c) => c.count > 0)
        .slice(0, 4)
        .map((c) => c.category),
    [categoryTotals],
  )

  const maxWeeklyCount = useMemo(() => {
    if (topTrendCategories.length === 0) return 1
    let max = 1
    for (const bucket of weeklyTrends) {
      for (const cat of topTrendCategories) {
        if ((bucket.counts[cat] ?? 0) > max) {
          max = bucket.counts[cat]
        }
      }
    }
    return max
  }, [topTrendCategories, weeklyTrends])

  const maxCategoryCount = useMemo(
    () => (categoryTotals.length === 0 ? 1 : Math.max(1, categoryTotals[0].count)),
    [categoryTotals],
  )

  return (
    <Card elevation="low">
      <Stack gap={4}>
        <Stack
          direction="horizontal"
          justify="between"
          align="center"
          wrap="wrap"
          gap={2}
        >
          <Heading level={2}>Mistake types over time</Heading>
          <Stack direction="horizontal" gap={3} wrap="wrap">
            {topTrendCategories.map((cat, idx) => (
              <Stack
                key={cat}
                direction="horizontal"
                gap={1.5}
                align="center"
              >
                <span
                  {...stylex.props(styles.legendSwatch)}
                  style={{
                    backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                  }}
                />
                <Text type="supporting">
                  {MISTAKE_CATEGORY_META[cat].shortLabel}
                </Text>
              </Stack>
            ))}
          </Stack>
        </Stack>

        {topTrendCategories.length === 0 ? (
          <Text type="supporting">
            No flagged mistakes yet — record and analyze entries to chart trends
            over time.
          </Text>
        ) : (
          <svg
            viewBox="0 0 600 190"
            role="img"
            aria-label="Weekly mistake categories chart"
            style={{ width: '100%', height: 'auto', display: 'block' }}
          >
            {[0, 0.5, 1].map((ratio) => {
              const y = 20 + (1 - ratio) * 130
              return (
                <line
                  key={ratio}
                  x1={32}
                  y1={y}
                  x2={585}
                  y2={y}
                  stroke="var(--color-border)"
                  strokeDasharray="3 3"
                />
              )
            })}

            {weeklyTrends.map((bucket, weekIdx) => {
              const groupX = 48 + weekIdx * 90
              const barWidth = 14
              return (
                <g key={bucket.weekStart}>
                  {topTrendCategories.map((cat, catIdx) => {
                    const count = bucket.counts[cat] ?? 0
                    const height = (count / maxWeeklyCount) * 126
                    const x = groupX + catIdx * (barWidth + 3)
                    const y = 150 - height
                    return (
                      <rect
                        key={cat}
                        x={x}
                        y={y}
                        width={barWidth}
                        height={Math.max(2, height)}
                        rx={3}
                        fill={SERIES_COLORS[catIdx % SERIES_COLORS.length]}
                        opacity={count === 0 ? 0.2 : 0.92}
                      >
                        <title>
                          {bucket.weekLabel} · {MISTAKE_CATEGORY_META[cat].label}:{' '}
                          {count}
                        </title>
                      </rect>
                    )
                  })}
                  <text
                    x={
                      groupX +
                      (topTrendCategories.length * (barWidth + 3)) / 2 -
                      2
                    }
                    y={174}
                    textAnchor="middle"
                    fontSize="11"
                    fill="var(--color-text-secondary)"
                  >
                    {bucket.weekLabel}
                  </text>
                </g>
              )
            })}
          </svg>
        )}

        <Divider />

        <Stack gap={3}>
          <Text type="label" color="secondary">
            All categories
          </Text>
          {categoryTotals
            .filter((item) => item.count > 0)
            .map((item) => (
              <Stack key={item.category} gap={1}>
                <Stack direction="horizontal" justify="between" align="center">
                  <Text weight="medium">
                    {MISTAKE_CATEGORY_META[item.category].label}
                  </Text>
                  <Text type="supporting" hasTabularNumbers>
                    {item.count}
                  </Text>
                </Stack>
                <div {...stylex.props(styles.barTrack)}>
                  <div
                    {...stylex.props(styles.barFill)}
                    style={{
                      width: `${Math.round((item.count / maxCategoryCount) * 100)}%`,
                    }}
                  />
                </div>
              </Stack>
            ))}
        </Stack>
      </Stack>
    </Card>
  )
}
