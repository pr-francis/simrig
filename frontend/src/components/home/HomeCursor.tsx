/**
 * A ring that follows the cursor on the home page, a beat behind it. It swells over links
 * and buttons, and says "Lead" over a car you can press to put in front, so the page tells you what the
 * cursor can do. It sits beside the real cursor, which stays: this is decoration. Fine
 * pointers only, and not under reduced motion.
 */
import { useEffect, useRef } from 'react'
import { INTERACTIVE } from '../../lib/story'
import { useStore } from '../../store'

export function HomeCursor() {
  const root = useRef<HTMLDivElement>(null)
  const reduced = useStore((state) => state.reducedMotion)

  useEffect(() => {
    const element = root.current
    if (!element || reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const label = element.querySelector<HTMLElement>('.cursor__label')
    let x = -100
    let y = -100
    let targetX = -100
    let targetY = -100
    let frame = 0
    let state = ''
    let over: Element | null = null

    function draw() {
      frame = 0
      x += (targetX - x) * 0.22
      y += (targetY - y) * 0.22
      if (element) element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      if (Math.abs(targetX - x) > 0.1 || Math.abs(targetY - y) > 0.1) frame = requestAnimationFrame(draw)
    }
    // The race marks the page (data-car) when the pointer is over a car, a frame after the move.
    function show() {
      if (!element) return
      let next = 'idle'
      if (over?.closest(INTERACTIVE)) next = 'link'
      else if (document.documentElement.dataset.car !== undefined) next = 'car'
      if (next !== state) {
        state = next
        element.dataset.state = next
        if (label) label.textContent = next === 'car' ? 'Lead' : ''
      }
    }
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || !element) return
      targetX = event.clientX
      targetY = event.clientY
      if (!frame) frame = requestAnimationFrame(draw)
      over = event.target as Element | null
      show()
      if (element.dataset.shown === undefined) element.dataset.shown = ''
    }
    const marks = new MutationObserver(show)
    marks.observe(document.documentElement, { attributes: true, attributeFilter: ['data-car'] })
    const press = () => element.setAttribute('data-press', '')
    const release = () => element.removeAttribute('data-press')
    const leave = () => {
      element.removeAttribute('data-shown')
      element.removeAttribute('data-press')
    }

    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      marks.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [reduced])

  return (
    <div className="cursor" ref={root} aria-hidden="true">
      <span className="cursor__ring" />
      <span className="cursor__label" />
    </div>
  )
}
