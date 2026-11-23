/**
 * The home page's scroll story: one section per car. The page scrolls normally; this module
 * turns the scroll position into two things.
 *
 *   - `story.progress`, a fractional car index (1.5 is halfway from the second car to the
 *     third), which the canvas reads every frame to slide the camera along the row of cars;
 *   - `--away` and `--shift` on each section, which the stylesheet uses to fade a section
 *     and move it a little as it comes in and leaves, so the sections replace each other.
 *
 * Mark a section with data-story. The sections in document order take the cars in order; a
 * section marked data-story="end" (the closing screen) has no car of its own.
 */
import { useEffect } from 'react'
import { useStore } from '../store'

/** Read by the canvas each frame; written only by useScrollStory. */
export const story = { progress: 0 }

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

export function useScrollStory(carCount: number) {
  const setStory = useStore((state) => state.setStory)

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-story]'))
    const carSections = sections.filter((section) => section.dataset.story !== 'end')
    if (!carSections.length) return
    const wide = window.matchMedia('(min-width: 64rem)')
    let frame = 0
    let lastIndex = -1

    function update() {
      frame = 0
      const viewport = window.innerHeight
      let progress = 0
      for (let i = 1; i < carSections.length; i++) {
        progress += crossing(carSections[i].getBoundingClientRect().top, viewport, wide.matches)
      }
      progress = clamp(progress, 0, Math.max(0, carCount - 1))
      for (const section of sections) {
        const { away, shift } = presence(section.getBoundingClientRect(), viewport)
        section.style.setProperty('--away', away.toFixed(3))
        section.style.setProperty('--shift', String(shift * away))
      }
      const index = Math.round(progress)
      if (index !== lastIndex) {
        lastIndex = index
        setStory(index)
      }
      if (progress !== story.progress) {
        story.progress = progress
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
      }
      story.progress = 0
    }
  }, [carCount, setStory])
}
