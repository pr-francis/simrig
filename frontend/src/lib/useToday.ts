import { useState } from 'react'
import { isoDate } from './format'

/** Today's local date (YYYY-MM-DD), read once when the page mounts. */
export function useToday(): string {
  const [today] = useState(() => isoDate(new Date()))
  return today
}

/** The time the page mounted, for splitting lists into upcoming and past. */
export function useMountTime(): number {
  const [now] = useState(() => Date.now())
  return now
}
