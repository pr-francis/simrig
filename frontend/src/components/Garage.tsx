/**
 * The garage controls beside the scroll story: the paints of the car on screen, and its
 * name. The leader changes by scrolling (lib/story.ts) or by pressing a car on the road, so
 * there is no picker.
 */
import { type CSSProperties } from 'react'
import type { Car } from '../api'
import { useStore } from '../store'

/** Names for the palette colours in the seed data; anything else is numbered. */
const PAINT_NAMES: Record<string, string> = {
  '#e10600': 'Red',
  '#15151e': 'Night',
  '#f2f2f2': 'White',
  '#f5a623': 'Amber',
  '#101418': 'Carbon',
  '#e8e8e8': 'White',
  '#0090ff': 'Blue',
  '#0b0d12': 'Black',
  '#ffffff': 'White',
  '#d50000': 'Carmine',
  '#c9c6bd': 'Pearl',
  '#3a3c40': 'Graphite',
  '#9fa3a8': 'GT silver',
  '#0e1013': 'Basalt black',
}

/** The chosen car's paint swatches: clicking one repaints the car on the canvas. */
export function Swatches({ car }: { car: Car }) {
  const paints = useStore((state) => state.paints)
  const setPaint = useStore((state) => state.setPaint)
  const paintable = useStore((state) => state.paintable[car.id] ?? true)
  const chosen = paints[car.id] ?? 0
  // Three paints at most: a car's paint system has three slots (body, second colour, accent).
  const palette = car.palette.slice(0, 3)
  if (!palette.length || !paintable) return null
  return (
    <div className="swatches" role="group" aria-label={`Paint for the ${car.name}`}>
      {palette.map((hex, index) => {
        const name = PAINT_NAMES[hex.toLowerCase()] ?? `Colour ${index + 1}`
        return (
          <button
            key={index}
            type="button"
            className="swatch"
            style={{ '--swatch': hex } as CSSProperties}
            aria-pressed={chosen === index}
            aria-label={name}
            title={name}
            onClick={() => setPaint(car.id, index)}
          />
        )
      })}
    </div>
  )
}
