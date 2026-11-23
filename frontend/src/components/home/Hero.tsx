/**
 * The welcome section: what SimRig is and the two main actions, over a full-bleed picture of
 * a night chase. It has no 3D car of its own: the canvas stays hidden until the page
 * scrolls on to the first car (lib/story.ts), so this section is the same with or without
 * WebGL.
 */
import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router'
import { useStore } from '../../store'

/** Tells the scene whether the hero is on screen, so the turntable stops when scrolled away. */
function useHeroVisibility(ref: RefObject<HTMLElement | null>) {
  const setHeroInView = useStore((state) => state.setHeroInView)
  useEffect(() => {
    const element = ref.current
    if (!element || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setHeroInView(entry.isIntersecting), {
      threshold: 0.05,
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      setHeroInView(true)
    }
  }, [ref, setHeroInView])
}

export function Hero() {
  const heroRef = useRef<HTMLElement>(null)
  useHeroVisibility(heroRef)

  return (
    <section className="hero" id="top" data-story data-enter ref={heroRef} aria-labelledby="hero-title">
      <picture className="hero__poster">
        <img src="/images/hero-chase.webp" alt="" fetchPriority="high" decoding="async" />
      </picture>
      <div className="hero__inner wrap">
        <div className="hero__copy hero-text">
          <p className="hero__eyebrow" data-rise="0">
            Welcome to SimRig
          </p>
          <h1 id="hero-title" className="hero__title">
            <span className="hero__line" style={{ '--line': 0 } as CSSProperties}>
              <span>Sim racing rigs,</span>
            </span>{' '}
            <span className="hero__line" style={{ '--line': 1 } as CSSProperties}>
              <span>by the half hour</span>
            </span>
          </h1>
          <p className="hero__lede" data-rise="0">
            Six single-screen, triple-screen and VR rigs, booked for 30 to 120 minutes. Staff time your laps, and the
            leaderboard shows your gap to a real Formula 1 pole lap.
          </p>
          <div className="actions" data-rise="1">
            <Link className="btn btn--primary" to="/rigs">
              Find a free rig
            </Link>
            <Link className="btn" to="/leaderboard">
              See the leaderboard
            </Link>
          </div>
        </div>
        <a className="hero__cue" href="#today" data-rise="2">
          <span>Scroll</span>
          <span className="hero__cue-line" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
