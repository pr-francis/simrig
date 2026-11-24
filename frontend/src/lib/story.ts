/** Scroll positions shared by the race, backdrop and section navigation. */
import { useEffect } from 'react'
import { useStore } from '../store'

/** Read by the canvas each frame; written only by useScrollStory. */
export const story = { section: 0, finish: 0 }

/** The Countach starts ahead; each story section brings its featured car to the lead. */
export function raceLeader(section: number, carCount: number): number | null {
  if (!carCount) return null
  return section === 0 ? Math.min(3, carCount - 1) : (section - 1) % carCount
}

const listeners = new Set<() => void>()

/** Call back whenever the scroll position advances or rewinds the story. */
export function subscribeStory(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const smooth = (t: number) => t * t * (3 - 2 * t)

/** A pass starts as the next section enters and finishes as it reaches the top. */
function crossing(boundaryTop: number, viewport: number): number {
  return clamp((0.93 * viewport - boundaryTop) / (0.86 * viewport))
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
    const ending = sections.find((section) => section.dataset.story === 'end') ?? null
    if (!carSections.length) return
    const wide = window.matchMedia('(min-width: 64rem)')
    const root = document.documentElement
    let frame = 0
    let lastSection = -1

    function update() {
      frame = 0
      const viewport = window.innerHeight
      let section = 0
      for (let i = 1; i < carSections.length; i++) {
        section += crossing(carSections[i].getBoundingClientRect().top, viewport)
      }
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
      const endingTop = ending?.getBoundingClientRect().top ?? viewport
      if (ending) {
        const reached = endingTop < viewport * 0.5
        if (reached) ending.setAttribute('data-active', '')
        else if (wide.matches) ending.removeAttribute('data-active')
      }
      if (index !== lastSection) {
        lastSection = index
        setStory(index, raceLeader(index, carCount))
      }
      const finish = smooth(clamp((viewport - endingTop) / (viewport * 0.65)))
      root.style.setProperty('--race-visibility', (1 - finish).toFixed(3))
      root.toggleAttribute('data-race-finished', finish >= 1)
      if (section !== story.section || finish !== story.finish) {
        story.section = section
        story.finish = finish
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
      root.style.removeProperty('--race-visibility')
      delete root.dataset.raceFinished
      story.section = 0
      story.finish = 0
    }
  }, [carCount, setStory])
}
