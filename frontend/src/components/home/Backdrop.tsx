/**
 * The home page's background: one picture per section, fixed behind the 3D canvas, which
 * crossfade as the story moves from car to car (the layers' opacities follow
 * lib/story.ts) and drift a little against the cursor. It sits behind the canvas and
 * <main>, so the pictures show through around the cars and through the tinted panels.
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
    // Later layers paint over earlier ones. Keep the lower layer opaque until the upper
    // one covers it, so the page colour doesn't bleed through between two pictures.
    function paint() {
      layers.forEach((layer, index) => {
        const distance = story.section - index
        layer.style.opacity = String(distance >= 2 ? 0 : Math.min(1, Math.max(0, distance)))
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
    <div id="home-backdrop" className="backdrop" ref={root} aria-hidden="true">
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
