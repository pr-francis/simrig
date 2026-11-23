/**
 * The home page's background: one picture per section, fixed behind the 3D canvas, which
 * crossfade as the story moves from car to car (the layers' opacities follow
 * lib/story.ts) and drift a little against the cursor. It sits outside <main>, which is
 * above the canvas, so the cars draw over it; the floor of the garage hides its lower
 * part, so the pictures read as the walls of a studio. Dark and softened on purpose: they
 * are atmosphere, and the page's words and the car stay the subject.
 */
import { useEffect, useRef } from 'react'
import { story, subscribeStory } from '../../lib/story'
import { useStore } from '../../store'

// The welcome section is its own picture and has no layer here: layer j is section j + 1.
const LAYERS = ['who', 'rigs', 'board', 'booking']

export function Backdrop() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = root.current
    if (!element) return
    const layers = Array.from(element.querySelectorAll<HTMLElement>('.backdrop__layer'))
    // Each layer is fully there when the story is on its section and fades out over the
    // distance to the next, so two neighbours always add up to one picture.
    function paint() {
      layers.forEach((layer, index) => {
        layer.style.opacity = String(Math.max(0, 1 - Math.abs(story.section - (index + 1))))
      })
    }
    paint()
    const unsubscribe = subscribeStory(paint)

    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || useStore.getState().reducedMotion) return
      element?.style.setProperty('--px', String((event.clientX / window.innerWidth) * 2 - 1))
      element?.style.setProperty('--py', String((event.clientY / window.innerHeight) * 2 - 1))
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      unsubscribe()
      window.removeEventListener('pointermove', move)
    }
  }, [])

  return (
    <div className="backdrop" ref={root} aria-hidden="true">
      {LAYERS.map((name) => (
        <img
          key={name}
          className="backdrop__layer"
          src={`/images/backdrop-${name}.webp`}
          alt=""
          decoding="async"
          draggable={false}
        />
      ))}
    </div>
  )
}
