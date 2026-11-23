/**
 * The garage controls under the hero: one button per car, the plate that says what
 * the chosen car is (its paints and its leaderboard), and the turntable switch.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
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
}

/**
 * One button per car. A single highlight slides to the chosen one, so a change of car
 * reads as one movement instead of two buttons swapping colour.
 */
export function CarPicker({ cars, carId }: { cars: Car[]; carId: number | null }) {
  const selectCar = useStore((state) => state.selectCar)
  const list = useRef<HTMLDivElement>(null)
  const highlight = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)

  useLayoutEffect(() => {
    const container = list.current
    const marker = highlight.current
    if (!container || !marker) return
    function place(animate: boolean) {
      const tile = container?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (!tile || !marker) return
      marker.dataset.animate = String(animate)
      marker.style.width = `${tile.offsetWidth}px`
      marker.style.height = `${tile.offsetHeight}px`
      marker.style.transform = `translate(${tile.offsetLeft}px, ${tile.offsetTop}px)`
    }
    // The first placement and any resize jump; only a change of car slides.
    place(placed.current)
    placed.current = true
    const observer = new ResizeObserver(() => place(false))
    observer.observe(container)
    return () => observer.disconnect()
  }, [carId, cars])

  return (
    <div className="garage__tiles" ref={list} role="group" aria-label="Choose a car">
      <span className="garage__highlight" ref={highlight} aria-hidden="true" />
      {cars.map((car) => (
        <button
          key={car.id}
          type="button"
          className="garage__tile"
          aria-pressed={car.id === carId}
          onClick={() => selectCar(car.id)}
        >
          <span className="garage__name">{car.name}</span>
          <span className="garage__class">{car.class}</span>
        </button>
      ))}
    </div>
  )
}

function PlateBody({ car }: { car: Car }) {
  const paints = useStore((state) => state.paints)
  const setPaint = useStore((state) => state.setPaint)
  const paintable = useStore((state) => state.paintable[car.id] ?? true)
  const chosen = paints[car.id] ?? 0
  // Three paints at most: a car's paint system has three slots (body, second colour, accent).
  const palette = car.palette.slice(0, 3)
  return (
    <div className="plate__row">
      {palette.length && paintable ? (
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
      ) : null}
      <Link className="link plate__link" to={`/leaderboard?car=${car.id}`}>
        See the {car.name} leaderboard
      </Link>
    </div>
  )
}

/**
 * The chosen car's paints and its leaderboard. On a change of car the old plate leaves and
 * the new one arrives together, both moving the way the camera pans (the next car slides
 * in from the right).
 */
export function CarPlate({ car, cars }: { car: Car; cars: Car[] }) {
  const [shown, setShown] = useState(car)
  const [leaving, setLeaving] = useState<{ car: Car; direction: number } | null>(null)
  const [direction, setDirection] = useState(1)
  if (car.id !== shown.id) {
    const step = cars.findIndex((c) => c.id === car.id) - cars.findIndex((c) => c.id === shown.id)
    const next = step >= 0 ? 1 : -1
    setLeaving({ car: shown, direction: next })
    setDirection(next)
    setShown(car)
  }
  // The exit is short; the timer only covers an animationend that never fires.
  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => setLeaving(null), 400)
    return () => window.clearTimeout(timer)
  }, [leaving])

  return (
    <div className="plate" data-switching={leaving ? '' : undefined} style={{ '--direction': direction } as CSSProperties}>
      {leaving ? (
        <div
          key={`leaving-${leaving.car.id}`}
          className="plate__body"
          data-state="leaving"
          aria-hidden="true"
          inert
          style={{ '--direction': leaving.direction } as CSSProperties}
          onAnimationEnd={() => setLeaving(null)}
        >
          <PlateBody car={leaving.car} />
        </div>
      ) : null}
      <div key={shown.id} className="plate__body" data-state="shown">
        <PlateBody car={shown} />
      </div>
    </div>
  )
}

/** How to turn the car: it rests until the visitor drags it round. */
export function TurntableSwitch() {
  return <p className="garage__turn">Drag sideways to turn the car.</p>
}
