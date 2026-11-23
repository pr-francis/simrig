/**
 * The home page's scroll story: a welcome section with no car, then one car per section.
 * The page scrolls normally; this module turns the scroll position into three things.
 *
 *   - `story.progress`, a fractional car index (1.5 is halfway from the second car to the
 *     third; -1 is the welcome section, where no car is on screen), which the canvas reads
 *     every frame to slide the camera along the row of cars;
 *   - `story.section`, the same for sections, which fades the backdrop pictures and the
 *     canvas itself in as the welcome section leaves;
 *   - `--away` and `--shift` on each section, which the stylesheet uses to fade a section
 *     and move it a little as it comes in and leaves, so the sections replace each other.
 *
 * Mark a section with data-story; the sections in document order are the story's. The one
 * nearest the viewport also carries data-active (on a phone, every section it has reached). The
 * caller says which car (an index into the garage) each one has, or null for none. A
 * section marked data-story="end" (the closing screen) is not part of the story.
 */
import { useEffect } from 'react'
import { useStore } from '../store'

/** Read by the canvas each frame; written only by useScrollStory. */
export const story = { progress: -1, section: 0 }

const listeners = new Set<() => void>()

/** Call back whenever story.progress changes. Returns the unsubscribe function. */
export function subscribeStory(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * Where the camera is between two cars, from where the next section's top edge is on screen.
 * On a wide screen the cars change while the boundary crosses the middle of the screen. On a
 * phone the car sits above the content, which covers it as it scrolls up, so the change
 * happens earlier, while the car is hidden.
 */
function crossing(boundaryTop: number, viewport: number, wide: boolean): number {
  const from = viewport * (wide ? 0.8 : 0.95)
  const to = viewport * (wide ? 0.2 : 0.5)
  return smooth(clamp((from - boundaryTop) / (from - to)))
}

/** How present a section is: 1 when it fills the view, falling to 0 as it enters or leaves. */
function presence(rect: DOMRect, viewport: number) {
  const entering = clamp((viewport - rect.top) / (viewport * 0.6))
  const leaving = clamp(rect.bottom / (viewport * 0.6))
  const visible = Math.min(entering, leaving)
  return { away: 1 - visible, shift: entering < leaving ? 1 : -1 }
}

export function useScrollStory(cars: readonly (number | null)[], carCount: number) {
  const setStory = useStore((state) => state.setStory)

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-story]'))
    const carSections = sections.filter((section) => section.dataset.story !== 'end')
    const ending = sections.find((section) => section.dataset.story === 'end') ?? null
    if (!carSections.length) return
    const wide = window.matchMedia('(min-width: 64rem)')
    const root = document.documentElement
    // The garage position of each section: its car's index, or -1 (the welcome section) for none.
    const stops = carSections.map((_, i) => {
      const car = cars[i] ?? null
      return car === null ? -1 : Math.min(car, carCount - 1)
    })
    let frame = 0
    let lastKey = ''

    function update() {
      frame = 0
      const viewport = window.innerHeight
      let progress = stops[0]
      let section = 0
      for (let i = 1; i < carSections.length; i++) {
        const crossed = crossing(carSections[i].getBoundingClientRect().top, viewport, wide.matches)
        section += crossed
        progress += crossed * (stops[i] - stops[i - 1])
      }
      progress = clamp(progress, -1, Math.max(-1, carCount - 1))
      for (const section of sections) {
        const { away, shift } = presence(section.getBoundingClientRect(), viewport)
        section.style.setProperty('--away', away.toFixed(3))
        section.style.setProperty('--shift', String(shift * away))
      }
      const index = Math.round(section)
      // The section on screen is marked, so the stylesheet can play its entrance (and rewind it
      // when the page moves on). The closing screen counts once its top passes the middle.
      // On a phone a section is taller than the screen and the next one's top is still well
      // up it when the story moves on, so a section that has arrived stays arrived.
      carSections.forEach((el, i) => {
        if (i === index) el.setAttribute('data-active', '')
        else if (wide.matches) el.removeAttribute('data-active')
      })
      if (ending) {
        const reached = ending.getBoundingClientRect().top < viewport * 0.5
        if (reached) ending.setAttribute('data-active', '')
        else if (wide.matches) ending.removeAttribute('data-active')
      }
      const car = cars[index] ?? null
      const key = `${index}:${car}`
      if (key !== lastKey) {
        lastKey = key
        setStory(index, car === null ? null : Math.min(car, carCount - 1))
        if (car === null || carCount === 0) delete root.dataset.car
        else root.dataset.car = ''
      }
      // The canvas fades in as the welcome section leaves.
      root.style.setProperty('--scene-in', clamp(section).toFixed(3))
      if (progress !== story.progress || section !== story.section) {
        story.progress = progress
        story.section = section
        for (const listener of listeners) listener()
      }
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    // Sections grow when their data arrives, which moves every boundary below them.
    const observer = new ResizeObserver(schedule)
    for (const section of sections) observer.observe(section)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
      for (const section of sections) {
        section.style.removeProperty('--away')
        section.style.removeProperty('--shift')
        section.removeAttribute('data-active')
      }
      root.style.removeProperty('--scene-in')
      delete root.dataset.car
      story.progress = -1
      story.section = 0
    }
  }, [cars, carCount, setStory])
}
