import type { PointerEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { api } from '../api'
import { useStore } from '../store'
import { Odometer } from './Odometer'

export function Header() {
  const user = useStore((state) => state.user)
  const setUser = useStore((state) => state.setUser)
  const navigate = useNavigate()

  async function logOut() {
    try {
      await api.logout()
    } finally {
      setUser(null)
      navigate('/')
    }
  }

  return (
    <header className="site-header">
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
      <nav className="site-nav" aria-label="Main">
        <NavLink to="/rigs">Rigs</NavLink>
        <NavLink to="/leaderboard">Leaderboard</NavLink>
        {user && user.role === 'player' ? <NavLink to="/bookings">My bookings</NavLink> : null}
        {user && user.role === 'staff' ? <NavLink to="/staff">Staff</NavLink> : null}
      </nav>
      <div className="account">
        {user ? (
          <>
            <span className="account__name">
              {user.name}
              <span className="account__role">{user.role === 'staff' ? 'Staff' : 'Player'}</span>
            </span>
            <button type="button" className="btn btn--small" onClick={logOut}>
              Log out
            </button>
          </>
        ) : user === false ? (
          <NavLink to="/login" className="btn btn--small">
            Log in
          </NavLink>
        ) : null}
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
