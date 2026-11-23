import { NavLink, useNavigate } from 'react-router'
import { api } from '../api'
import { useStore } from '../store'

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

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <span>SimRig, a racing-simulator lab booking service for CSE362c / CSE5531, Fall 2026.</span>
        <span>Built by team TEAM-PRS, Pierre Ramez Francis and Mohamed Ali Saafan.</span>
        <NavLink to="/credits">Credits and licences</NavLink>
      </div>
    </footer>
  )
}
