import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { api } from '../api'
import { refractionMap } from '../lib/glassMap'
import { useMediaQuery } from '../lib/hooks'
import { lightEffects, useStore } from '../store'
import { Notice } from './Notice'
import { Odometer } from './Odometer'

/** Two letters for the account plate: first and last name, or the first two letters of one name. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2)
  return letters.toUpperCase()
}

/** How far in from the edge the glass bends the page, and the largest sideways pull, in pixels. */
const REFRACT_BEZEL = 22
const REFRACT_PULL = 36
/** The glass's own look, applied inside the filter: blur radius in pixels, saturation and brightness factors. */
const GLASS_BLUR = 1.5
const GLASS_SATURATE = 1.9
const GLASS_BRIGHTNESS = 1.12

/**
 * How the bar can bend the page behind it, if at all.
 *
 * `backdrop`: Chromium (Chrome, Edge) lets an SVG filter run inside backdrop-filter.
 * `mirror`: Firefox does not, but it can paint a live copy of any element as a background
 * (`-moz-element()`), so the bar draws its own copy of the page and bends that with an
 * ordinary CSS filter, which Firefox does support. Safari has neither, so it gets the blur,
 * tint and rim without the bend; its @supports cannot tell, so browsers are told by name.
 * Someone who asks for reduced transparency gets no bend and a plain bar.
 */
type GlassMode = 'backdrop' | 'mirror'

function glassMode(): GlassMode | null {
  if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return null
  if (/Chrome\//.test(navigator.userAgent)) return 'backdrop'
  if (CSS.supports('background-image', '-moz-element(#main)')) return 'mirror'
  return null
}

export function Header() {
  const user = useStore((state) => state.user)
  const lite = useStore(lightEffects)
  const phone = useMediaQuery('(max-width: 48rem)')
  const location = useLocation()
  const bar = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const refraction = useRef<SVGFEImageElement>(null)
  const mirror = useRef<HTMLSpanElement>(null)
  const glint = useRef({ left: 0, x: 0, frame: 0 })
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutFailed, setLogoutFailed] = useState(false)

  // The bar turns from glass to a firmer fill once the page has moved under it. A data
  // attribute on the element, so scrolling never re-renders the header, and written only when
  // the answer changes, so a scroll that stays on one side costs nothing.
  useEffect(() => {
    const element = bar.current
    if (!element) return
    let scrolled: boolean | null = null
    const update = () => {
      const next = window.scrollY > 8
      if (next === scrolled) return
      scrolled = next
      element.dataset.scrolled = String(next)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  // Where the bar is, kept for the glint (which follows the mouse along the top edge). Measured when
  // the bar changes size, never while the pointer moves, so moving the mouse reads no layout.
  useEffect(() => {
    const element = bar.current
    if (!element) return
    const state = glint.current
    const measure = () => {
      state.left = element.getBoundingClientRect().left
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(state.frame)
      state.frame = 0
    }
  }, [])

  // The rim of the glass bends the page behind it (Apple's Liquid Glass does the same along its
  // curved edge). The filter's displacement map is drawn for the bar's size and corner radius,
  // and drawn again when the bar is resized. Only where the browser can do it (glassMode).
  useEffect(() => {
    const element = bar.current
    const image = refraction.current
    const mode = lite ? null : glassMode()
    if (!element || !image || !mode) return
    const canvas = document.createElement('canvas')
    let frame = 0
    let drawn = ''
    const draw = () => {
      const width = Math.round(element.offsetWidth)
      const height = Math.round(element.offsetHeight)
      const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || height / 2
      const key = `${width}x${height}x${Math.round(radius)}`
      if (key === drawn) return // the same size and corners need the same map
      const context = canvas.getContext('2d')
      if (!width || !height || !context) return
      drawn = key
      canvas.width = width
      canvas.height = height
      context.putImageData(new ImageData(refractionMap({ width, height, radius, bezel: REFRACT_BEZEL }), width, height), 0, 0)
      image.setAttribute('href', canvas.toDataURL())
      image.setAttribute('width', String(width))
      image.setAttribute('height', String(height))
      element.dataset.glass = mode
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(draw)
    }
    // Firefox: the copy of the page inside the glass has to line up with the page. Both the bar
    // and <main> are measured when something is resized, and the scroll handler then only does
    // arithmetic and writes a custom property when it changed: no layout is read while scrolling.
    // The fixed layers (the 3D scene, the backdrops) depend only on where the bar is; <main>
    // also moves with the scroll.
    const layer = mirror.current
    let barLeft = 0
    let barTop = 0
    let pageLeft = 0
    let pageTop = 0
    let lastX = NaN
    let lastY = NaN
    const measure = () => {
      if (!layer) return
      const glass = layer.getBoundingClientRect()
      const page = document.getElementById('main')?.getBoundingClientRect()
      barLeft = glass.left
      barTop = glass.top
      pageLeft = (page?.left ?? 0) + window.scrollX
      pageTop = (page?.top ?? 0) + window.scrollY
      layer.style.setProperty('--fixed-x', `${-barLeft}px`)
      layer.style.setProperty('--fixed-y', `${-barTop}px`)
      lastX = NaN
      lastY = NaN
      align()
    }
    function align() {
      if (!layer) return
      const x = pageLeft - window.scrollX - barLeft
      const y = pageTop - window.scrollY - barTop
      if (x !== lastX) layer.style.setProperty('--main-x', `${(lastX = x)}px`)
      if (y !== lastY) layer.style.setProperty('--main-y', `${(lastY = y)}px`)
    }
    if (mode === 'mirror') {
      measure()
      window.addEventListener('scroll', align, { passive: true })
      window.addEventListener('resize', measure)
    }
    const observer = new ResizeObserver(() => {
      schedule()
      if (mode === 'mirror') measure()
    })
    observer.observe(element)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('scroll', align)
      window.removeEventListener('resize', measure)
      delete element.dataset.glass
    }
  }, [lite])

  // One red marker under the current page's link. It slides to the next link on navigation,
  // and is hidden on pages that have no link (home, 404). Its place is measured, then handed
  // to the stylesheet as two custom properties.
  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const place = () => {
      const current = nav.querySelector<HTMLElement>('a[aria-current="page"]')
      if (current) {
        nav.style.setProperty('--marker-x', `${current.offsetLeft}px`)
        nav.style.setProperty('--marker-w', `${current.offsetWidth}px`)
        nav.dataset.marker = 'on'
      } else {
        delete nav.dataset.marker
      }
    }
    place()
    // Only after the first placement does the marker animate, so it never slides in from the edge.
    const frame = requestAnimationFrame(() => {
      nav.dataset.ready = ''
    })
    const observer = new ResizeObserver(place)
    observer.observe(nav)
    void document.fonts?.ready.then(place)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [location.pathname, user, phone])

  /** The glass's glint follows a mouse along the top edge; touch and reduced motion leave it centred. */
  function moveGlint(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse' || useStore.getState().reducedMotion) return
    const state = glint.current
    state.x = event.clientX - state.left
    if (state.frame) return
    // One write a frame, however fast the mouse reports.
    state.frame = requestAnimationFrame(() => {
      state.frame = 0
      bar.current?.style.setProperty('--glint-x', `${state.x}px`)
    })
  }

  async function logOut() {
    setLoggingOut(true)
    setLogoutFailed(false)
    try {
      await api.logout()
    } catch {
      setLogoutFailed(true)
      setLoggingOut(false)
      return
    }
    // Reload with the server session cleared before any protected route can redirect.
    window.location.replace('/')
  }

  const navigation = (
    <nav key="navigation" className="site-nav" aria-label="Main" ref={navRef}>
      <NavLink to="/rigs">Rigs</NavLink>
      <NavLink to="/leaderboard">Leaderboard</NavLink>
      {user && user.role === 'player' ? <NavLink to="/bookings">My bookings</NavLink> : null}
      {user && user.role === 'staff' ? <NavLink to="/staff">Staff</NavLink> : null}
      <span className="site-nav__marker" aria-hidden="true" />
    </nav>
  )
  const account = (
    <div key="account" className="account">
      {user ? (
        <>
          <span className="account__plate" aria-hidden="true">
            {initials(user.name)}
          </span>
          <span className="account__name">
            {user.name}
            <span className="account__role">{user.role === 'staff' ? 'Staff' : 'Player'}</span>
          </span>
          <button type="button" className="btn btn--small" onClick={logOut} disabled={loggingOut}>
            {loggingOut ? 'Logging out…' : 'Log out'}
          </button>
        </>
      ) : user === false ? (
        <NavLink to="/login" className="btn btn--small btn--primary">
          Log in
        </NavLink>
      ) : null}
    </div>
  )

  return (
    <>
      <svg className="glass-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="glass-refraction" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage ref={refraction} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={REFRACT_PULL * 2} xChannelSelector="R" yChannelSelector="G" result="bent" />
          {/* The glass's blur, saturation and brightness live in the same filter as the bend, so the browser
              does it in one pass. As CSS filter functions beside url() the same blur cost about 5 to 12 ms
              a frame while scrolling in a software-rendered test; inside the filter it costs about 1 to 2. */}
          <feGaussianBlur in="bent" stdDeviation={GLASS_BLUR} edgeMode="duplicate" result="soft" />
          <feColorMatrix in="soft" type="saturate" values={String(GLASS_SATURATE)} result="vivid" />
          <feComponentTransfer in="vivid">
            <feFuncR type="linear" slope={GLASS_BRIGHTNESS} />
            <feFuncG type="linear" slope={GLASS_BRIGHTNESS} />
            <feFuncB type="linear" slope={GLASS_BRIGHTNESS} />
          </feComponentTransfer>
        </filter>
      </svg>
      <header className="site-header" ref={bar} data-lite={lite || undefined} onPointerMove={lite ? undefined : moveGlint}>
        <span className="glass-mirror" ref={mirror} aria-hidden="true" />
        <span className="glass-tint" aria-hidden="true" />
        <NavLink to="/" className="wordmark" aria-label="SimRig home">
          <span className="wordmark__lights" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
          SIMRIG
        </NavLink>
        {phone ? [account, navigation] : [navigation, account]}
        <div className="account-notice">
          <Notice message={logoutFailed ? { kind: 'error', title: "Couldn't log out. Try again." } : null} />
        </div>
      </header>
    </>
  )
}

function panClosingPhoto(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === 'touch' || useStore.getState().reducedMotion) return
  const footer = event.currentTarget
  const box = footer.getBoundingClientRect()
  footer.style.setProperty('--closing-x', String((event.clientX - box.left) / box.width - 0.5))
  footer.style.setProperty('--closing-y', String((event.clientY - box.top) / box.height - 0.5))
}

function resetClosingPhoto(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty('--closing-x')
  event.currentTarget.style.removeProperty('--closing-y')
}

export function Footer() {
  const location = useLocation()
  const closing = location.pathname === '/'
  const lite = useStore(lightEffects)
  return (
    <footer
      className={closing ? 'site-footer closing' : 'site-footer'}
      data-story={closing ? 'end' : undefined}
      onPointerMove={closing && !lite ? panClosingPhoto : undefined}
      onPointerLeave={closing ? resetClosingPhoto : undefined}
    >
      <div className="wrap">
        {closing ? (
          <div className="closing__call">
            <h2 aria-label="Open 10:00 to 22:00">
              Open <Odometer value="10:00" /> to <Odometer value="22:00" />
            </h2>
            <p>Sessions start on the hour or the half hour, and the last one ends at closing.</p>
            <Link className="btn btn--primary" to="/rigs">
              Find a free rig
            </Link>
          </div>
        ) : null}
        <div className="site-footer__inner">
          <span>SimRig, a racing-simulator lab booking service.</span>
          <span>TEAM-PRS (Pierre Ramez Francis and Mohamed Ali Saafan), CSE362c / CSE5531, Fall 2026.</span>
          <NavLink to="/credits">Credits and licences</NavLink>
        </div>
      </div>
    </footer>
  )
}
