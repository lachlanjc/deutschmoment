import { MISTAKE_CATEGORIES, type MistakeCategory } from './mistakes'

export interface StreakStats {
  currentStreak: number
  longestStreak: number
  daysRecorded: number
}

export interface ActivityDay {
  date: string
  count: number
}

export interface MistakeWithDate {
  category: MistakeCategory
  date: string
}

export interface WeeklyCategoryBucket {
  weekStart: string
  weekLabel: string
  total: number
  counts: Record<MistakeCategory, number>
}

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1))
}

function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addUtcDays(dateStr: string, deltaDays: number): string {
  const dt = parseIsoDate(dateStr)
  dt.setUTCDate(dt.getUTCDate() + deltaDays)
  return formatIsoDate(dt)
}

function diffUtcDays(later: string, earlier: string): number {
  const ms = parseIsoDate(later).getTime() - parseIsoDate(earlier).getTime()
  return Math.round(ms / (24 * 60 * 60 * 1000))
}

/**
 * Computes current streak, longest streak, and unique days recorded from YYYY-MM-DD dates.
 * Multiple entries on the same date count once toward daysRecorded and streaks.
 */
export function computeStreaks(
  entryDates: string[],
  todayDate: string,
): StreakStats {
  const unique = Array.from(new Set(entryDates.filter(Boolean))).sort()
  if (unique.length === 0) {
    return { currentStreak: 0, longestStreak: 0, daysRecorded: 0 }
  }

  let longest = 1
  let run = 1
  for (let i = 1; i < unique.length; i++) {
    if (diffUtcDays(unique[i], unique[i - 1]) === 1) {
      run += 1
      if (run > longest) longest = run
    } else {
      run = 1
    }
  }

  const dateSet = new Set(unique)
  const yesterday = addUtcDays(todayDate, -1)
  let anchor: string | null = null
  if (dateSet.has(todayDate)) {
    anchor = todayDate
  } else if (dateSet.has(yesterday)) {
    anchor = yesterday
  }

  let current = 0
  if (anchor) {
    let cursor = anchor
    while (dateSet.has(cursor)) {
      current += 1
      cursor = addUtcDays(cursor, -1)
    }
  }

  return {
    currentStreak: current,
    longestStreak: longest,
    daysRecorded: unique.length,
  }
}

export function computeActivityStrip(
  entryDates: string[],
  todayDate: string,
  days: number = 28,
): ActivityDay[] {
  const counts = new Map<string, number>()
  for (const d of entryDates) {
    counts.set(d, (counts.get(d) ?? 0) + 1)
  }

  const result: ActivityDay[] = []
  for (let offset = -(days - 1); offset <= 0; offset++) {
    const date = addUtcDays(todayDate, offset)
    result.push({ date, count: counts.get(date) ?? 0 })
  }
  return result
}

function getMondayWeekStart(dateStr: string): string {
  const dt = parseIsoDate(dateStr)
  const day = dt.getUTCDay() // 0 = Sun, 1 = Mon, ...
  const diffToMon = day === 0 ? -6 : 1 - day
  dt.setUTCDate(dt.getUTCDate() + diffToMon)
  return formatIsoDate(dt)
}

function formatWeekLabel(weekStart: string): string {
  const dt = parseIsoDate(weekStart)
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  return `${monthNames[dt.getUTCMonth()]} ${dt.getUTCDate()}`
}

function emptyCounts(): Record<MistakeCategory, number> {
  const rec = {} as Record<MistakeCategory, number>
  for (const cat of MISTAKE_CATEGORIES) rec[cat] = 0
  return rec
}

/**
 * Aggregates mistakes into weekly buckets (most recent `weeks` weeks ending at `todayDate`).
 */
export function computeCategoryTrends(
  mistakes: MistakeWithDate[],
  todayDate: string,
  weeks: number = 6,
): WeeklyCategoryBucket[] {
  const currentWeekStart = getMondayWeekStart(todayDate)
  const buckets = new Map<string, WeeklyCategoryBucket>()

  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = addUtcDays(currentWeekStart, -i * 7)
    buckets.set(weekStart, {
      weekStart,
      weekLabel: formatWeekLabel(weekStart),
      total: 0,
      counts: emptyCounts(),
    })
  }

  for (const m of mistakes) {
    if (!m.date) continue
    const weekStart = getMondayWeekStart(m.date)
    const bucket = buckets.get(weekStart)
    if (!bucket) continue
    bucket.counts[m.category] = (bucket.counts[m.category] ?? 0) + 1
    bucket.total += 1
  }

  return Array.from(buckets.values())
}
