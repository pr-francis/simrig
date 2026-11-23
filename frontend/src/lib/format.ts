/** Lap times, gaps, dates and labels, formatted the way a timing screen shows them. */

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** 78792 -> "1:18.792" */
export function formatLap(ms: number): string {
  const minutes = Math.floor(ms / 60000)
  const seconds = Math.floor((ms % 60000) / 1000)
  return `${minutes}:${pad(seconds)}.${pad(ms % 1000, 3)}`
}

/** 1626 -> "+1.626", 62345 -> "+1:02.345", 0 -> "Leader" handled by callers */
export function formatGap(ms: number): string {
  const sign = ms < 0 ? '-' : '+'
  const abs = Math.abs(ms)
  if (abs >= 60000) return `${sign}${formatLap(abs)}`
  return `${sign}${Math.floor(abs / 1000)}.${pad(abs % 1000, 3)}`
}

/**
 * "1:18.792", "1:18.79", "78.792" or "78792" (milliseconds) -> 78792.
 * Returns null when the text is not a lap time.
 */
export function parseLap(text: string): number | null {
  const value = text.trim()
  if (/^\d{4,7}$/.test(value)) return Number(value)
  const match = /^(?:(\d{1,2}):)?(\d{1,3})(?:[.,](\d{1,3}))?$/.exec(value)
  if (!match) return null
  const minutes = match[1] ? Number(match[1]) : 0
  const seconds = Number(match[2])
  if (match[1] && seconds >= 60) return null
  const fraction = match[3] ? Number(match[3].padEnd(3, '0')) : 0
  return minutes * 60000 + seconds * 1000 + fraction
}

/** Local calendar date as YYYY-MM-DD (toISOString would shift it to UTC). */
export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

// Date-only values have no time zone. Use UTC to keep the calendar day unchanged.
function parseIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`)
}

export function isIsoDate(value: string | null): value is string {
  if (value === null || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false
  const date = parseIsoDate(value)
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(`${value}T`)
}

export function readQueryDate(value: string | null) {
  const date = isIsoDate(value) ? value : null
  return { date, invalidDate: value !== null && date === null }
}

export function addDays(value: string, days: number): string {
  const date = parseIsoDate(value)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().split('T')[0]
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** "2026-11-24" -> "Tue 24 Nov" */
export function formatDay(value: string): string {
  return dayFormat.format(parseIsoDate(value))
}

/** "2026-11-24" -> "Tuesday 24 November" */
export function formatLongDay(value: string): string {
  return longDayFormat.format(parseIsoDate(value))
}

/** "2026-11-24T18:00" -> "18:00" */
export function timeOf(value: string): string {
  return value.slice(11, 16)
}

/** "2026-11-24T18:00" -> "2026-11-24" */
export function dateOf(value: string): string {
  return value.slice(0, 10)
}

/** Three-letter timing code from a name: "Omar Hassan" -> "HAS". */
export function driverCode(name: string): string {
  const parts = name.trim().split(/\s+/)
  const source = parts.length > 1 ? parts[parts.length - 1] : parts[0]
  return source.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, '-')
}

export const SETUP_LABELS = {
  single: 'Single screen',
  triple: 'Triple screen',
  vr: 'VR',
} as const

export const STATUS_LABELS = {
  booked: 'Booked',
  checked_in: 'Checked in',
  completed: 'Completed',
  no_show: 'No-show',
  cancelled: 'Cancelled',
} as const

export const SLOT_LABELS = {
  free: 'Free',
  mine: 'Yours',
  taken: 'Taken',
  past: 'Started',
  closed: 'Closed',
} as const
