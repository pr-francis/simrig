/**
 * Fixed beside the story on a wide screen: a dot per section to jump to it, and the name,
 * paints and a hint for the car on screen. Without WebGL there is no car, so the paints
 * and the hint stay away and only the dots remain.
 */
import { useEffect, useRef } from 'react'
import { story, subscribeStory } from '../../lib/story'
import { useStore } from '../../store'
import { Swatches } from '../Garage'

const SECTIONS = [
  { id: 'top', label: 'Welcome' },
  { id: 'who', label: 'Who are we' },
  { id: 'today', label: "Today's availability" },
  { id: 'board', label: 'Leaderboards' },
  { id: 'booking', label: 'How booking works' },
]

/** A thin line under the header that fills as the story moves from the welcome to the last section. */
function StoryProgress() {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = bar.current
    if (!element) return
    function paint() {
      if (element) element.style.transform = `scaleX(${Math.min(1, story.section / (SECTIONS.length - 1)).toFixed(4)})`
    }
    paint()
    return subscribeStory(paint)
  }, [])
  return (
    <div className="story-progress" aria-hidden="true">
      <div className="story-progress__bar" ref={bar} />
    </div>
  )
}

export function StoryHud() {
  const garage = useStore((state) => state.garage)
  const carId = useStore((state) => state.carId)
  const storyIndex = useStore((state) => state.storyIndex)
  const webgl = useStore((state) => state.webgl)
  const reducedMotion = useStore((state) => state.reducedMotion)
  const car = garage?.find((c) => c.id === carId) ?? null

  function jump(id: string) {
    const element = document.getElementById(id)
    if (!element) return
    element.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <aside className="story-hud" aria-label="Page sections">
      <StoryProgress />
      <nav className="story-hud__dots">
        {SECTIONS.map((section, index) => (
          <button
            key={section.id}
            type="button"
            className="story-hud__dot"
            aria-label={section.label}
            aria-current={index === storyIndex ? 'true' : undefined}
            onClick={() => jump(section.id)}
          />
        ))}
      </nav>
      {webgl && car && storyIndex > 0 ? (
        <div className="story-hud__car" key={car.id}>
          <p className="story-hud__count">
            <span className="time">{String(storyIndex).padStart(2, '0')}</span> / {String(SECTIONS.length - 1).padStart(2, '0')}
          </p>
          <p className="story-hud__name">{car.name}</p>
          <Swatches car={car} />
          <p className="story-hud__hint">Move the cursor to change the view, click to spin the car, or drag to turn it.</p>
        </div>
      ) : null}
    </aside>
  )
}
