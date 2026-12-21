/** Scroll positions shared by the race, backdrop and section navigation. */
import { useEffect } from 'react'
import { useStore } from '../store'
import { leadWith, startingOrder } from './lineup'

/**
 * Read by the canvas each frame. `section` and `finish` are written only by useScrollStory;
 * `order` is the race as a stack of car indices, the leader first (see takeLead).
 */
export const story = { section: 0, finish: 0, order: [] as number[] }

/** Page elements that keep their own clicks; a click on one is never a click on a car. */
export const INTERACTIVE = 'a, button, [role="button"], input, select, textarea, summary, label'

/** The Countach starts ahead; each story section brings its featured car to the lead. */
export function raceLeader(section: number, carCount: number): number | null {
  if (!carCount) return null
  return section === 0 ? Math.min(3, carCount - 1) : (section - 1) % carCount
}

const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) listener()
}

/**
 * A car takes the lead and the rest adapt: the old leader drops to second, everyone it
 * passed moves back one. Scrolling to a section does this for that section's car, and so
 * does pressing a car, so whichever happened last decides who leads.
 */
export function takeLead(car: number, carCount: number) {
  const order = story.order.length === carCount ? story.order : startingOrder(carCount)
  const next = leadWith(order, car)
  if (next.every((value, place) => value === story.order[place])) return
  story.order = next
  notify()
}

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
function presence(top: number, bottom: number, viewport: number) {
  const entering = clamp((viewport - top) / (viewport * 0.6))
  const leaving = clamp(bottom / (viewport * 0.6))
  const visible = Math.min(entering, leaving)
  return { away: 1 - visible, shift: entering < leaving ? 1 : -1 }
}

export function useScrollStory(carCount: number) {
  const setStory = useStore((state) => state.setStory)

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-story]'))
    const carSections = sections.filter((section) => section.dataset.story !== 'end')
    const ending = sections.find((section) => section.dataset.story === 'end')
    if (!carSections.length) return
    const wide = window.matchMedia('(min-width: 64rem)')
    const root = document.documentElement
    let frame = 0
    let lastSection = -1
    const written = carSections.map(() => '')
    // Sections stay in normal flow. Only their inner wrappers move during scroll.
    let boxes: { top: number; bottom: number }[] = []
    let end: number | undefined
    let raceVisibility = ''

    function update() {
      frame = 0
      const viewport = window.innerHeight
      const scroll = window.scrollY
      if (!boxes.length) {
        boxes = carSections.map((element) => {
          const rect = element.getBoundingClientRect()
          return { top: rect.top + scroll, bottom: rect.bottom + scroll }
        })
        end = ending ? ending.getBoundingClientRect().top + scroll : undefined
      }
      const endingTop = end === undefined ? viewport : end - scroll
      let section = 0
      carSections.forEach((element, i) => {
        const top = boxes[i].top - scroll
        if (i > 0) section += crossing(top, viewport)
        if (!wide.matches) return // Only desktop CSS uses the fade and shift.
        const { away, shift } = presence(top, boxes[i].bottom - scroll, viewport)
        const fade = away.toFixed(3)
        const offset = (shift * away).toFixed(3)
        const next = fade + ' ' + offset
        if (next === written[i]) return
        written[i] = next
        element.style.setProperty('--away', fade)
        element.style.setProperty('--shift', offset)
      })
      const index = Math.round(section)
      // The section on screen is marked, so the stylesheet can play its entrance (and rewind it
      // when the page moves on). The closing screen counts once its top passes the middle.
      // On a phone a section is taller than the screen and the next one's top is still well
      // up it when the story moves on, so a section that has arrived stays arrived.
      carSections.forEach((el, i) => {
        // Reveal content as it enters, independently of which car leads. A fast
        // swipe or a late layout change can skip the midpoint of a section.
        const visible = boxes[i].top < scroll + viewport && boxes[i].bottom > scroll
        if (visible || i === index) el.toggleAttribute('data-active', true)
        else if (wide.matches) el.toggleAttribute('data-active', false)
      })
      if (ending) {
        const reached = endingTop < viewport * 0.5
        if (reached) ending.toggleAttribute('data-active', true)
        else if (wide.matches) ending.toggleAttribute('data-active', false)
      }
      if (index !== lastSection) {
        lastSection = index
        const leader = raceLeader(index, carCount)
        if (leader !== null) takeLead(leader, carCount)
        setStory(index, leader)
      }
      const finish = smooth(clamp((viewport - endingTop) / (viewport * 0.65)))
      const visibility = (1 - finish).toFixed(3)
      if (visibility !== raceVisibility) {
        raceVisibility = visibility
        root.style.setProperty('--race-visibility', visibility)
      }
      root.toggleAttribute('data-race-finished', finish >= 1)
      if (section !== story.section || finish !== story.finish) {
        story.section = section
        story.finish = finish
        notify()
      }
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const resize = () => {
      boxes = []
      schedule()
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', resize)
    // Sections grow when their data arrives, which moves every boundary below them.
    const observer = new ResizeObserver(resize)
    for (const section of sections) observer.observe(section, { box: 'border-box' })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', resize)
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
      story.order = []
    }
  }, [carCount, setStory])
}
