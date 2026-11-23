import { useId, type ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import type { BookingStatus, Role, Rig } from '../api'
import { useStore } from '../store'
import { addDays, isIsoDate, STATUS_LABELS } from '../lib/format'

export function StatusTag({ status }: { status: BookingStatus }) {
  return <span className={`tag tag--${status}`}>{STATUS_LABELS[status]}</span>
}

interface DateStepperProps {
  value: string
  onChange: (value: string) => void
  label?: string
  min?: string
}

/** A date input with previous and next day buttons. */
export function DateStepper({ value, onChange, label = 'Date', min }: DateStepperProps) {
  const id = useId()
  const previous = addDays(value, -1)
  const next = addDays(value, 1)
  return (
    <div className="date-stepper">
      <button
        type="button"
        className="btn btn--small"
        onClick={() => onChange(previous)}
        disabled={!isIsoDate(previous) || (min !== undefined && previous < min)}
      >
        Previous day
      </button>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          type="date"
          value={value}
          min={min}
          required
          onChange={(event) => {
            const { value, validity } = event.currentTarget
            if (validity.valid && isIsoDate(value)) onChange(value)
          }}
        />
      </div>
      <button type="button" className="btn btn--small" onClick={() => onChange(next)} disabled={!isIsoDate(next)}>
        Next day
      </button>
    </div>
  )
}

/**
 * Show a page only to a role. Logged-out visitors go to the login page and come
 * back afterwards; the wrong role gets a plain explanation. The server enforces the
 * same rule on every request (401/403), so this only shapes the interface.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const user = useStore((state) => state.user)
  const location = useLocation()
  if (user === null) return <p className="page loading">Checking your session.</p>
  if (user === false) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (user.role !== role) {
    return (
      <div className="page">
        <div className="page-head">
          <h1>{role === 'staff' ? 'Staff only' : 'For player accounts'}</h1>
          <p>
            {role === 'staff'
              ? 'You are logged in as a player. Only staff accounts can check players in and record laps.'
              : 'You are logged in as staff. Players book and manage their own sessions; staff run them from the staff page.'}
          </p>
        </div>
        <Link className="btn" to={role === 'staff' ? '/bookings' : '/staff'}>
          {role === 'staff' ? 'Go to my bookings' : 'Go to the staff page'}
        </Link>
      </div>
    )
  }
  return <>{children}</>
}

/** Decorative racing artwork for each setup; the rig's actual setup is shown in text. */
export function SetupThumb({ setup }: { setup: Rig['setup_type'] }) {
  return (
    <img
      className="setup-thumb"
      src={`/images/rig-${setup}.webp`}
      alt=""
      width="640"
      height="430"
      loading="lazy"
      decoding="async"
    />
  )
}
