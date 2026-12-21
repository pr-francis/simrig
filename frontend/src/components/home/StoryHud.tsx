/** Section navigation and paint controls for the race leader. */
import { useEffect, useRef } from 'react'
import { story, subscribeStory } from '../../lib/story'
import { raceQuality, useStore } from '../../store'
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
  const raceEnabled = useStore(raceQuality) !== 'off'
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
      {raceEnabled && car ? (
        <div className="story-hud__car" key={car.id}>
          <p className="story-hud__label">Race leader</p>
          <p className="story-hud__name">{car.name}</p>
          <Swatches car={car} />
        </div>
      ) : null}
    </aside>
  )
}
