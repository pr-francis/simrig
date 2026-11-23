import { useId, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api, ApiError, type User } from '../api'
import { Notice, type NoticeMessage } from '../components/Notice'
import { useStore } from '../store'
import { useTitle } from '../lib/hooks'

/** Only follow `next` to a path on this site, never to another origin. */
function safeNext(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  return value
}

function errorMessage(error: unknown, fallback: string): NoticeMessage {
  return {
    kind: 'error',
    status: error instanceof ApiError ? error.status : undefined,
    title: error instanceof ApiError ? error.message : fallback,
  }
}

function signupProblem(name: string, email: string, password: string) {
  const nameLength = [...name].length
  if (nameLength < 2 || nameLength > 40) return { field: 'name', title: 'Name must be 2 to 40 characters.' }
  if (email.length > 254) return { field: 'email', title: 'Email must be 254 characters or fewer.' }
  const passwordLength = [...password].length
  if (passwordLength < 8 || passwordLength > 128) {
    return { field: 'password', title: 'Password must be 8 to 128 characters.' }
  }
  return null
}

export function LoginPage() {
  useTitle('Log in')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const setUser = useStore((state) => state.setUser)
  const next = safeNext(params.get('next'))
  const ids = {
    email: useId(),
    password: useId(),
    name: useId(),
    newEmail: useId(),
    newPassword: useId(),
    passwordHint: useId(),
  }

  const [login, setLogin] = useState({ email: '', password: '' })
  const [signup, setSignup] = useState({ name: '', email: '', password: '' })
  const [loginMessage, setLoginMessage] = useState<NoticeMessage | null>(null)
  const [signupMessage, setSignupMessage] = useState<NoticeMessage | null>(null)
  const [signupField, setSignupField] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function enter(user: User) {
    setUser(user)
    navigate(next ?? (user.role === 'staff' ? '/staff' : '/rigs'), { replace: true })
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setLoginMessage(null)
    try {
      enter((await api.login(login.email, login.password)).user)
    } catch (error) {
      setLoginMessage(errorMessage(error, "Couldn't log in. Try again."))
    } finally {
      setBusy(false)
    }
  }

  async function submitSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = signup.name.trim()
    const problem = signupProblem(name, signup.email, signup.password)
    if (problem) {
      setSignupField(problem.field)
      setSignupMessage({ kind: 'error', title: problem.title })
      return
    }

    setBusy(true)
    setSignupMessage(null)
    setSignupField(null)
    try {
      enter((await api.register(name, signup.email, signup.password)).user)
    } catch (error) {
      setSignupField(error instanceof ApiError ? (error.field ?? null) : null)
      setSignupMessage(errorMessage(error, "Couldn't create your account. Try again."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Log in</h1>
        <p>Players book rigs and see their laps. Staff run the sessions.</p>
      </div>
      <div className="auth-grid">
        <form className="form" onSubmit={submitLogin} aria-labelledby="login-title">
          <h2 id="login-title">I have an account</h2>
          <div className="field">
            <label htmlFor={ids.email}>Email</label>
            <input
              id={ids.email}
              type="email"
              autoComplete="username"
              required
              value={login.email}
              onChange={(event) => setLogin({ ...login, email: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor={ids.password}>Password</label>
            <input
              id={ids.password}
              type="password"
              autoComplete="current-password"
              required
              value={login.password}
              onChange={(event) => setLogin({ ...login, password: event.target.value })}
            />
          </div>
          <div className="actions">
            <button type="submit" className="btn btn--primary" disabled={busy}>
              Log in
            </button>
          </div>
          <Notice message={loginMessage} />
        </form>

        <form className="form" onSubmit={submitSignup} aria-labelledby="signup-title">
          <h2 id="signup-title">New player</h2>
          <div className="field">
            <label htmlFor={ids.name}>Name</label>
            <input
              id={ids.name}
              autoComplete="name"
              required
              value={signup.name}
              aria-invalid={signupField === 'name'}
              onChange={(event) => setSignup({ ...signup, name: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor={ids.newEmail}>Email</label>
            <input
              id={ids.newEmail}
              type="email"
              autoComplete="email"
              required
              pattern={String.raw`[^@\s]+@[^@\s]+\.[^@\s]+`}
              title="Use an email address with a full domain, for example player@example.com."
              value={signup.email}
              aria-invalid={signupField === 'email'}
              onChange={(event) => setSignup({ ...signup, email: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor={ids.newPassword}>Password</label>
            <input
              id={ids.newPassword}
              type="password"
              autoComplete="new-password"
              required
              value={signup.password}
              aria-invalid={signupField === 'password'}
              aria-describedby={ids.passwordHint}
              onChange={(event) => setSignup({ ...signup, password: event.target.value })}
            />
            <p className="hint" id={ids.passwordHint}>
              8 to 128 characters.
            </p>
          </div>
          <div className="actions">
            <button type="submit" className="btn" disabled={busy}>
              Create player account
            </button>
          </div>
          <Notice message={signupMessage} />
        </form>
      </div>

      <details className="demo-accounts">
        <summary>Demo accounts for marking</summary>
        <p>
          Player: <span className="time">player@simrig.test</span> with password <span className="time">simrig-player</span>
          <br />
          Staff: <span className="time">staff@simrig.test</span> with password <span className="time">simrig-staff</span>
        </p>
      </details>
    </div>
  )
}
