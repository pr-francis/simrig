/** Turn a car's palette (from the cars table) and the chosen swatch into livery colours. */
import { Color } from 'three'
import type { PaintColours } from './materials'

const FALLBACK = ['#c9c6bd', '#101418', '#e8e8e8']

function luminance(hex: string): number {
  const c = new Color(hex)
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
}

/**
 * The chosen colour paints the body. Of the other two, the darker one takes the
 * secondary areas (lower body, roof) and the lighter one the accents, so a livery keeps
 * its contrast whichever swatch is picked.
 */
export function paintColours(palette: readonly string[], index: number): PaintColours {
  const list = [...palette, ...FALLBACK].slice(0, 3)
  const i = Math.min(Math.max(0, Math.floor(index) || 0), 2)
  const primary = list[i]
  const [a, b] = list.filter((_, j) => j !== i)
  const [secondary, accent] = luminance(a) <= luminance(b) ? [a, b] : [b, a]
  return { primary, secondary, accent }
}
