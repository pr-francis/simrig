/**
 * The home page's background: one picture per section, fixed behind the 3D canvas, which
 * crossfade as the story moves from car to car (the layers' opacities follow
 * lib/story.ts) and drift a little against the cursor. It sits behind the canvas and
 * <main>, so the pictures show through around the cars and through the tinted panels.
 */
import { useEffect, useRef } from 'react'
import { story, subscribeStory } from '../../lib/story'
import { lightEffects, useStore } from '../../store'

// The welcome section is its own picture and has no layer here: layer j is section j + 1.
const LAYERS = ['who', 'rigs', 'board', 'booking']

export function Backdrop() {
  const driftEnabled = useStore((state) => !lightEffects(state) && !state.reducedMotion)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = root.current
    if (!element) return
    const layers = Array.from(element.querySelectorAll<HTMLElement>('.backdrop__layer'))
    // Later layers paint over earlier ones. Keep the lower layer opaque until the upper
    // one covers it, so the page colour doesn't bleed through between two pictures.
    // A layer at opacity 0 is also hidden, so the compositor neither draws it nor runs its
    // cursor drift; the hero and the first sections cover at most two of the four at once.
    // Written only when a value changes, so a scroll inside one section costs nothing.
    const shown = layers.map(() => '')
    function paint() {
      layers.forEach((layer, index) => {
        const distance = story.section - index
        const opacity = String(distance >= 2 ? 0 : Math.min(1, Math.max(0, distance)))
        if (opacity === shown[index]) return
        shown[index] = opacity
        layer.style.opacity = opacity
        layer.style.visibility = opacity === '0' ? 'hidden' : ''
      })
    }
    paint()
    return subscribeStory(paint)
  }, [])

  useEffect(() => {
    const element = root.current
    if (!element || !driftEnabled) return

    // The drift follows the cursor through a CSS transition, so one write a frame, rounded,
    // is all it needs: each write restarts the transition on every layer.
    let frame = 0
    let px = '0'
    let py = '0'
    function drift() {
      frame = 0
      element?.style.setProperty('--px', px)
      element?.style.setProperty('--py', py)
    }
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || story.section === 0) return
      const x = ((event.clientX / window.innerWidth) * 2 - 1).toFixed(3)
      const y = ((event.clientY / window.innerHeight) * 2 - 1).toFixed(3)
      if (x === px && y === py) return
      px = x
      py = y
      if (!frame) frame = requestAnimationFrame(drift)
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      element.style.removeProperty('--px')
      element.style.removeProperty('--py')
      window.removeEventListener('pointermove', move)
    }
  }, [driftEnabled])

  return (
    <div id="home-backdrop" className="backdrop" ref={root} aria-hidden="true">
      {LAYERS.map((name) => (
        <img
          key={name}
          className="backdrop__layer"
          src={`/images/backdrop-${name}.webp`}
          alt=""
          decoding="async"
          fetchPriority="low"
          draggable={false}
        />
      ))}
    </div>
  )
}
