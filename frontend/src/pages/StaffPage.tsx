import { useId, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { api, ApiError, type Booking, type Car, type StaffStatus, type Track } from '../api'
import { Notice, type NoticeMessage } from '../components/Notice'
import { DateStepper, StatusTag } from '../components/bits'
import { useLoad, useTitle } from '../lib/hooks'
import { formatLap, formatLongDay, parseLap, readQueryDate, timeOf } from '../lib/format'
import { useToday } from '../lib/useToday'

/** The only status changes staff may make, in the order the server enforces. */
const NEXT_ACTIONS: Record<string, { status: StaffStatus; label: string }[]> = {
  booked: [
    { status: 'checked_in', label: 'Check in' },
    { status: 'no_show', label: 'Mark no-show' },
  ],
  checked_in: [{ status: 'completed', label: 'Complete session' }],
}

/** What each button did, worded after the button: "Check in" gives "checked in". */
const DONE_MESSAGES: Record<StaffStatus, (booking: Booking) => string> = {
  checked_in: (b) => `${b.user.name} is checked in on ${b.rig.name} for ${timeOf(b.start)} to ${timeOf(b.end)}.`,
  completed: (b) => `${b.user.name}'s session on ${b.rig.name} is complete.`,
  no_show: (b) => `${b.user.name} is marked as a no-show for ${b.rig.name} at ${timeOf(b.start)}.`,
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

function LapForm({
  booking,
  tracks,
  cars,
  onSaved,
  onError,
}: {
  booking: Booking
  tracks: Track[]
  cars: Car[]
  onSaved: (message: NoticeMessage) => void
  onError: (message: NoticeMessage) => void
}) {
  const ids = { track: useId(), car: useId(), time: useId(), hint: useId() }
  const [trackId, setTrackId] = useState(String(tracks[0]?.id ?? ''))
  const [carId, setCarId] = useState(String(cars[0]?.id ?? ''))
  const [time, setTime] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const lapMs = parseLap(time)
    if (lapMs === null) {
      setInvalid(true)
      onError({ kind: 'error', title: 'Type the lap as minutes, seconds and thousandths, for example 1:23.456.' })
      return
    }
    if (lapMs < 10_000 || lapMs > 900_000) {
      setInvalid(true)
      onError({ kind: 'error', title: 'Lap time must be between 0:10.000 and 15:00.000.' })
      return
    }
    setInvalid(false)
    setSaving(true)
    try {
      const lap = await api.addLap(booking.id, Number(trackId), Number(carId), lapMs)
      onSaved({
        kind: 'ok',
        status: 201,
        title: `Saved ${formatLap(lap.lap_ms)} for ${booking.user.name} at ${lap.track.name} in the ${lap.car.name}.`,
      })
      setTime('')
    } catch (err) {
      setInvalid(err instanceof ApiError && err.field === 'lap_ms')
      onError({
        kind: 'error',
        status: err instanceof ApiError ? err.status : undefined,
        title: err instanceof Error ? err.message : 'The lap was not saved.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="lap-form" onSubmit={submit} aria-label={`Record a lap for ${booking.user.name}`}>
      <div className="field">
        <label htmlFor={ids.track}>Track</label>
        <select id={ids.track} required value={trackId} onChange={(event) => setTrackId(event.target.value)}>
          {tracks.map((track) => (
            <option key={track.id} value={track.id}>
              {track.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={ids.car}>Car</label>
        <select id={ids.car} required value={carId} onChange={(event) => setCarId(event.target.value)}>
          {cars.map((car) => (
            <option key={car.id} value={car.id}>
              {car.name}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={ids.time}>Lap time</label>
        <input
          id={ids.time}
          className="time-input"
          inputMode="decimal"
          autoComplete="off"
          placeholder="1:23.456"
          required
          value={time}
          aria-invalid={invalid}
          aria-describedby={ids.hint}
          onChange={(event) => setTime(event.target.value)}
        />
        <span className="visually-hidden" id={ids.hint}>
          Minutes, seconds and thousandths, for example 1:23.456
        </span>
      </div>
      <button type="submit" className="btn" disabled={saving}>
        {saving ? 'Saving' : 'Save lap'}
      </button>
    </form>
  )
}

export function StaffPage() {
  useTitle('Staff')
  const [params, setParams] = useSearchParams()
  const { date, invalidDate } = readQueryDate(params.get('date'))
  const { data, error, loading, reload } = useLoad((signal) => api.bookings(date, signal), [date])
  const tracks = useLoad((signal) => api.tracks(signal), [])
  const cars = useLoad((signal) => api.cars(signal), [])
  const [message, setMessage] = useState<NoticeMessage | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const today = useToday()
  const shownDate = data?.date ?? date ?? today
  const bookings = data?.bookings ?? []

  async function changeStatus(booking: Booking, status: StaffStatus) {
    setBusy(booking.id)
    try {
      const updated = await api.setStatus(booking.id, status)
      setMessage({ kind: 'ok', status: 200, title: DONE_MESSAGES[status](updated) })
      reload()
    } catch (err) {
      setMessage({
        kind: 'error',
        status: err instanceof ApiError ? err.status : undefined,
        title: err instanceof Error ? err.message : 'The status did not change.',
      })
    } finally {
      setBusy(null)
    }
  }

  const counts = {
    booked: bookings.filter((b) => b.status === 'booked').length,
    checked_in: bookings.filter((b) => b.status === 'checked_in').length,
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Staff</h1>
        <p>Check players in as they arrive, record their laps, then complete the session.</p>
      </div>

      <div className="filters">
        <DateStepper value={shownDate} onChange={(value) => setParams({ date: value }, { replace: true })} />
        <p className="dim" role="status" aria-live="polite">
          {data
            ? `${plural(bookings.length, 'booking', 'bookings')} on ${formatLongDay(shownDate)}. ${counts.booked} waiting, ${counts.checked_in} checked in.`
            : loading ? 'Loading bookings…' : null}
        </p>
      </div>

      <div className="stack-top">
        <Notice message={invalidDate ? { kind: 'info', title: "That link has an invalid date. You can choose another day above." } : null} />
        <Notice message={message} />
        <Notice message={error ? { kind: 'error', title: error.message } : null} />
      </div>

      {data && !bookings.length ? (
        <div className="empty">
          <p>No bookings on this day.</p>
        </div>
      ) : null}

      <ul className="booking-list stack-top" aria-busy={loading}>
        {bookings.map((booking) => {
          const actions = NEXT_ACTIONS[booking.status] ?? []
          const canRecord = booking.status === 'checked_in' || booking.status === 'completed'
          return (
            <li key={booking.id} className="booking">
              <div className="booking__when">
                <span className="booking__time time">
                  {timeOf(booking.start)}–{timeOf(booking.end)}
                </span>
                <span className="booking__day">{booking.duration_minutes} min</span>
              </div>
              <div className="booking__what">
                <span className="booking__rig">{booking.user.name}</span>
                <span className="dim">
                  {booking.rig.name} <StatusTag status={booking.status} />
                </span>
              </div>
              <div className="actions">
                {actions.map((action) => (
                  <button
                    key={action.status}
                    type="button"
                    className={`btn btn--small${action.status === 'no_show' ? ' btn--danger' : ''}`}
                    disabled={busy === booking.id}
                    onClick={() => changeStatus(booking, action.status)}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
              {booking.laps.length ? (
                <ul className="laps booking__laps" aria-label="Recorded laps">
                  {booking.laps.map((lap) => (
                    <li key={lap.id}>
                      <span className="time">{formatLap(lap.lap_ms)}</span>
                      <span className="dim">
                        {lap.track.name}, {lap.car.name}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {canRecord && tracks.data && cars.data ? (
                <LapForm
                  booking={booking}
                  tracks={tracks.data.tracks}
                  cars={cars.data.cars}
                  onSaved={(saved) => {
                    setMessage(saved)
                    reload()
                  }}
                  onError={setMessage}
                />
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
