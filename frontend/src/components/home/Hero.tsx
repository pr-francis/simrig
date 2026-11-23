/**
 * The welcome section: a night-chase picture, five start lights that go out, and the
 * headline arriving as they do. The picture drifts slowly and slides against the cursor, a
 * warm light follows the cursor over it, and the letters of "SimRig" rise towards it. The
 * section has no 3D car of its own: the canvas stays hidden until the page scrolls on to
 * the first car (lib/story.ts), so it is the same with or without WebGL.
 *
 * The lights are the page's one entrance: they take about a second, and any move, key or
 * scroll skips to the end of them. Under reduced motion there is no sequence at all.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { useMagnet } from '../../lib/useMagnet'
import { useStore } from '../../store'
import { SplitText } from '../SplitText'

const LIGHTS = [0, 1, 2, 3, 4]
const LIGHTS_OUT_MS = 1150 // the five lights come on over 850 ms, hold, then go out
const SETTLED_MS = 1800 // after the headline has risen, its mask comes off so letters can lift

/** Tells the scene whether the hero is on screen, so the turntable stops when scrolled away. */
function useHeroVisibility(ref: React.RefObject<HTMLElement | null>) {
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
  const reduced = useStore((state) => state.reducedMotion)
  const heroRef = useRef<HTMLElement>(null)
  const photoRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const primaryRef = useRef<HTMLAnchorElement>(null)
  const secondaryRef = useRef<HTMLAnchorElement>(null)
  const [go, setGo] = useState(reduced)
  const [settled, setSettled] = useState(reduced)
  const settledRef = useRef(settled)
  useEffect(() => {
    settledRef.current = settled
  }, [settled])
  useHeroVisibility(heroRef)
  useMagnet(primaryRef)
  useMagnet(secondaryRef)

  // The lights go out on their own, or at the first sign that the visitor is in a hurry.
  useEffect(() => {
    if (go) return
    const timer = window.setTimeout(() => setGo(true), LIGHTS_OUT_MS)
    const skip = () => setGo(true)
    window.addEventListener('pointerdown', skip, { once: true })
    window.addEventListener('keydown', skip, { once: true })
    window.addEventListener('wheel', skip, { once: true, passive: true })
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', skip)
      window.removeEventListener('keydown', skip)
      window.removeEventListener('wheel', skip)
    }
  }, [go])
  useEffect(() => {
    if (!go || settled) return
    const timer = window.setTimeout(() => setSettled(true), SETTLED_MS)
    return () => window.clearTimeout(timer)
  }, [go, settled])

  // The picture slides against the cursor and the glow follows it, both eased; the letters
  // of the headline near the cursor lift. Everything is written straight to the elements.
  useEffect(() => {
    const hero = heroRef.current
    const photo = photoRef.current
    const glow = glowRef.current
    if (!hero || !photo || !glow || reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const letters = Array.from(hero.querySelectorAll<HTMLElement>('.split__char[data-prox]'))
    // Where each letter's middle is inside the hero, measured once the headline has settled
    // (and again if the window changes), so a pointer move reads the layout only once.
    let centres: { x: number; y: number }[] | null = null
    function measure() {
      if (!hero) return
      for (const letter of letters) {
        letter.style.translate = ''
        letter.style.scale = ''
      }
      const origin = hero.getBoundingClientRect()
      centres = letters.map((letter) => {
        const at = letter.getBoundingClientRect()
        return { x: at.left + at.width / 2 - origin.left, y: at.top + at.height / 2 - origin.top }
      })
    }
    const forget = () => {
      centres = null
    }
    const target = { x: 0.5, y: 0.5 }
    const current = { x: 0.5, y: 0.5 }
    let width = hero.clientWidth
    let height = hero.clientHeight
    let frame = 0

    function draw() {
      frame = 0
      current.x += (target.x - current.x) * 0.08
      current.y += (target.y - current.y) * 0.08
      if (!photo || !glow) return
      photo.style.transform = `translate3d(${((0.5 - current.x) * 36).toFixed(1)}px, ${((0.5 - current.y) * 22).toFixed(1)}px, 0)`
      glow.style.transform = `translate3d(${(current.x * width).toFixed(1)}px, ${(current.y * height).toFixed(1)}px, 0)`
      if (Math.abs(target.x - current.x) > 0.001 || Math.abs(target.y - current.y) > 0.001) {
        frame = requestAnimationFrame(draw)
      }
    }
    function move(event: PointerEvent) {
      if (!hero || !glow || event.pointerType === 'touch') return
      const box = hero.getBoundingClientRect()
      const inside = box.bottom > 0 && box.top < window.innerHeight
      glow.style.opacity = inside ? '1' : '0'
      if (!inside) return
      width = box.width
      height = box.height
      target.x = (event.clientX - box.left) / box.width
      target.y = (event.clientY - box.top) / box.height
      if (!frame) frame = requestAnimationFrame(draw)
      if (!settledRef.current) return
      if (!centres) measure()
      letters.forEach((letter, index) => {
        const at = centres?.[index]
        if (!at) return
        const distance = Math.hypot(event.clientX - box.left - at.x, event.clientY - box.top - at.y)
        const lift = Math.max(0, 1 - distance / 190)
        letter.style.translate = lift ? `0 ${(-lift * 0.12).toFixed(3)}em` : ''
        letter.style.scale = lift ? String(1 + lift * 0.07) : ''
      })
    }
    const leave = () => {
      glow.style.opacity = '0'
      for (const letter of letters) {
        letter.style.translate = ''
        letter.style.scale = ''
      }
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('resize', forget)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('resize', forget)
      document.documentElement.removeEventListener('pointerleave', leave)
      // Leave nothing behind if the effect stops (reduced motion turned on mid-visit).
      photo.style.transform = ''
      glow.style.opacity = ''
      for (const letter of letters) {
        letter.style.translate = ''
        letter.style.scale = ''
      }
    }
  }, [reduced])

  return (
    <section
      className="hero"
      id="top"
      data-story
      data-go={go ? '' : undefined}
      data-settled={settled ? '' : undefined}
      ref={heroRef}
      aria-labelledby="hero-title"
    >
      <div className="hero__poster">
        <div className="hero__parallax" ref={photoRef}>
          <img className="hero__photo" src="/images/hero-chase.webp" alt="" fetchPriority="high" decoding="async" />
        </div>
      </div>
      <div className="hero__veil" aria-hidden="true" />
      <div className="hero__shade" aria-hidden="true" />
      <div className="hero__sweep" aria-hidden="true" />
      <div className="hero__glow" ref={glowRef} aria-hidden="true" />
      <div className="hero__inner wrap">
        <div className="hero__copy hero-text">
          <div className="start-lights" aria-hidden="true">
            {LIGHTS.map((n) => (
              <span key={n} style={{ '--n': n } as CSSProperties} />
            ))}
          </div>
          <h1 id="hero-title" className="hero__title" aria-label="Welcome to SimRig">
            <span className="hero__row hero__row--small">
              <SplitText text="Welcome to" />
            </span>
            <span className="hero__row hero__row--big">
              <SplitText text="SimRig" by="char" prox from={3} />
            </span>
          </h1>
          <p className="hero__tagline" data-reveal style={{ '--d': 520 } as CSSProperties}>
            Sim racing rigs, by the half hour
          </p>
          <p className="hero__lede" data-reveal style={{ '--d': 640 } as CSSProperties}>
            Six single-screen, triple-screen and VR rigs, booked for 30 to 120 minutes. Staff time your laps, and the
            leaderboard shows your gap to a real Formula 1 pole lap.
          </p>
          <div className="actions" data-reveal style={{ '--d': 760 } as CSSProperties}>
            <Link className="btn btn--primary" to="/rigs" ref={primaryRef}>
              Find a free rig
            </Link>
            <Link className="btn" to="/leaderboard" ref={secondaryRef}>
              See the leaderboard
            </Link>
          </div>
        </div>
        <a className="hero__cue" href="#who" data-reveal style={{ '--d': 1000 } as CSSProperties}>
          <span>Scroll</span>
          <span className="hero__cue-line" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
