/**
 * The home hero: what SimRig is, the two main actions, and the garage. The 3D garage draws
 * behind it on the shared canvas; until it has drawn (or without WebGL) a poster image of
 * the same view stands in.
 */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router'
import { useStore } from '../../store'
import { designFor } from '../../scenes/cars/designs'
import { modelPoster } from '../../scenes/cars/posters'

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

/**
 * The poster for the first car, a still that stands in until the 3D view has drawn it. A
 * built-in car's poster is a still of its design; a model car's is a still of the model
 * (scenes/cars/posters.ts). A model car with no still has none: the hero stays dark until
 * its file has loaded, so its bay never flashes a different car first. None either until
 * the cars are known.
 */
function posterFor(car: { class: string; model_path: string | null } | null): { src: string; portrait?: string } | null {
  if (!car) return null
  if (car.model_path) {
    const src = modelPoster(car.model_path)
    return src ? { src } : null
  }
  const design = designFor(car.class)
  return { src: `/posters/${design}.avif`, portrait: `/posters/${design}-portrait.avif` }
}

export function Hero() {
  const heroRef = useRef<HTMLElement>(null)
  useHeroVisibility(heroRef)
  const webgl = useStore((state) => state.webgl)
  const sceneReady = useStore((state) => state.sceneReady)
  const garage = useStore((state) => state.garage)
  const modelsReady = useStore((state) => state.modelsReady)
  const [failedPoster, setFailedPoster] = useState<string | null>(null)
  // Once the poster has faded out over the drawn garage it leaves the page; it comes back
  // if the scene goes away.
  const [posterGone, setPosterGone] = useState(false)

  // The hero shows the first car whatever the page scrolls to, as the poster is its still.
  const car = garage?.[0] ?? null
  const poster = posterFor(car)
  // The poster covers the hero until the 3D garage has drawn the car, then gives way to it.
  // Without WebGL it stays.
  const posterHidden = webgl && sceneReady && (!car?.model_path || Boolean(modelsReady[car.id]))
  if (!posterHidden && posterGone) setPosterGone(false)

  return (
    <section className="hero" id="top" data-story data-enter ref={heroRef} aria-labelledby="hero-title">
      {poster && poster.src !== failedPoster && !(posterHidden && posterGone) ? (
        <picture
          key={poster.src}
          className="hero__poster"
          data-hidden={posterHidden}
          onTransitionEnd={() => {
            if (posterHidden) setPosterGone(true)
          }}
        >
          {poster.portrait ? <source media="(max-width: 56rem)" srcSet={poster.portrait} type="image/avif" /> : null}
          <img src={poster.src} alt="" onError={() => setFailedPoster(poster.src)} />
        </picture>
      ) : null}
      <div className="hero__inner wrap">
        <div className="hero__copy hero-text">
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
