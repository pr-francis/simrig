import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { api } from '../api'
import { useMediaQuery } from '../lib/hooks'
import { useStore } from '../store'
import { Notice } from './Notice'
import { Odometer } from './Odometer'

/** Two letters for the account plate: first and last name, or the first two letters of one name. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2)
  return letters.toUpperCase()
}

export function Header() {
  const user = useStore((state) => state.user)
  const phone = useMediaQuery('(max-width: 48rem)')
  const location = useLocation()
  const bar = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutFailed, setLogoutFailed] = useState(false)

  // The bar turns from glass to a firmer fill once the page has moved under it. A data
  // attribute on the element, so scrolling never re-renders the header.
  useEffect(() => {
    const element = bar.current
    if (!element) return
    const update = () => {
      element.dataset.scrolled = String(window.scrollY > 8)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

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
    <header className="site-header" ref={bar}>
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
  return (
    <footer
      className={closing ? 'site-footer closing' : 'site-footer'}
      data-story={closing ? 'end' : undefined}
      onPointerMove={closing ? panClosingPhoto : undefined}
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
