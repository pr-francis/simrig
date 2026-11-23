/**
 * The home hero: what SimRig is, the two main actions, and the garage. The 3D garage draws
 * behind it on the shared canvas; until it has drawn (or without WebGL) a poster image of
 * the same view stands in.
 */
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router'
import { useStore } from '../../store'
import { designFor } from '../../scenes/cars/designs'
import { CarPicker, CarPlate, TurntableSwitch } from '../Garage'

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
 * The poster for the chosen car: a still of its class's built-in car. A car shown from a
 * model file has none: the hero stays dark until its file has loaded and it rolls in, so
 * its bay never flashes a different car first. None either until the cars are known.
 */
function posterFor(car: { class: string; model_path: string | null } | null): string | null {
  if (!car || car.model_path) return null
  return designFor(car.class)
}

export function Hero() {
  const heroRef = useRef<HTMLElement>(null)
  useHeroVisibility(heroRef)
  const webgl = useStore((state) => state.webgl)
  const sceneReady = useStore((state) => state.sceneReady)
  const garage = useStore((state) => state.garage)
  const carId = useStore((state) => state.carId)
  const [failedPoster, setFailedPoster] = useState<string | null>(null)
  // Once the poster has faded out over the drawn garage it leaves the page; it comes back
  // if the scene goes away.
  const [posterGone, setPosterGone] = useState(false)

  const car = garage?.find((c) => c.id === carId) ?? null
  const poster = posterFor(car)
  // The poster covers the hero until the 3D garage has drawn, then gives way to it.
  // Without WebGL it stays, and shows whichever car is chosen.
  const posterHidden = webgl && sceneReady
  if (!posterHidden && posterGone) setPosterGone(false)

  return (
    <section className="hero" data-enter ref={heroRef} aria-labelledby="hero-title">
      {poster && poster !== failedPoster && !(posterHidden && posterGone) ? (
        <picture
          key={poster}
          className="hero__poster"
          data-hidden={posterHidden}
          onTransitionEnd={() => {
            if (posterHidden) setPosterGone(true)
          }}
        >
          <source media="(max-width: 56rem)" srcSet={`/posters/${poster}-portrait.avif`} type="image/avif" />
          <img src={`/posters/${poster}.avif`} alt="" onError={() => setFailedPoster(poster)} />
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
        {garage && car ? (
          <div className="garage" data-interactive data-rise="2">
            <CarPicker cars={garage} carId={carId} />
            <div className="garage__side">
              <CarPlate car={car} cars={garage} />
              {webgl ? <TurntableSwitch /> : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
