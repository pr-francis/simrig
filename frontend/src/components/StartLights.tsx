import { useEffect, useRef, useState } from 'react'

const LIGHT_INTERVAL_MS = 650
const FADE_MS = 380

/**
 * The F1 start sequence as an intro: five red lights come on one by one, hold for a
 * moment, then all go out together and the page appears. Skippable with the button,
 * Escape, Enter or Space. The app never mounts it under prefers-reduced-motion.
 */
export function StartLights({ onDone }: { onDone: () => void }) {
  const [lit, setLit] = useState(0)
  const [phase, setPhase] = useState<'lights' | 'out'>('lights')
  const done = useRef(false)
  const timers = useRef<number[]>([])

  function clearTimers() {
    timers.current.forEach((timer) => window.clearTimeout(timer))
    timers.current = []
  }

  function finish() {
    if (done.current) return
    done.current = true
    clearTimers() // a skip must not let later lights come on during the fade
    setPhase('out')
    window.setTimeout(onDone, FADE_MS)
  }

  useEffect(() => {
    for (let i = 1; i <= 5; i += 1) {
      timers.current.push(window.setTimeout(() => setLit(i), i * LIGHT_INTERVAL_MS))
    }
    // Like the real thing, the hold before lights out varies a little.
    const hold = 500 + Math.round(Math.random() * 700)
    timers.current.push(window.setTimeout(finish, 5 * LIGHT_INTERVAL_MS + hold))

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') finish()
    }
    window.addEventListener('keydown', onKey)
    const root = document.documentElement
    const previousOverflow = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      clearTimers()
      window.removeEventListener('keydown', onKey)
      root.style.overflow = previousOverflow
    }
    // finish only touches refs and stable setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="intro" data-phase={phase} onClick={finish}>
      <div className="gantry" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((column) => (
          <div className="gantry__column" key={column}>
            <span className="lamp" data-on={phase === 'lights' && lit >= column} />
            <span className="lamp" data-on={phase === 'lights' && lit >= column} />
          </div>
        ))}
      </div>
      <p className="intro__caption" aria-live="polite">
        {phase === 'out' ? 'Lights out.' : 'Start lights. The page opens when they go out.'}
      </p>
      <button
        type="button"
        className="btn intro__skip"
        onClick={(event) => {
          event.stopPropagation()
          finish()
        }}
      >
        Skip intro
      </button>
    </div>
  )
}
