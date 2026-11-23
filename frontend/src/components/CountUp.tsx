/**
 * A number that counts up from zero each time its section comes on screen, easing out so it
 * lands on the figure. It writes straight to the element, not through state, so the count
 * costs no re-render. Under reduced motion it just shows the figure.
 */
import { useEffect, useRef } from 'react'
import { useStore } from '../store'

const DURATION = 1100
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4)

export function CountUp({ to, active }: { to: number; active: boolean }) {
  const element = useRef<HTMLSpanElement>(null)
  const reduced = useStore((state) => state.reducedMotion)

  useEffect(() => {
    const target = element.current
    if (!target) return
    if (reduced) {
      target.textContent = String(to)
      return
    }
    if (!active) {
      target.textContent = '0'
      return
    }
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / DURATION)
      target.textContent = String(Math.round(to * easeOut(t)))
      if (t < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [active, reduced, to])

  // The figure is read as its final value; the counting copy is for the eyes only.
  return (
    <>
      <span className="visually-hidden">{to}</span>
      <span ref={element} className="time" aria-hidden="true">
        {reduced ? to : 0}
      </span>
    </>
  )
}
