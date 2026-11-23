import { useState } from 'react'
import { Link } from 'react-router'
import { api, ApiError, type Booking, type Lap } from '../api'
import { Notice, type NoticeMessage } from '../components/Notice'
import { StatusTag } from '../components/bits'
import { useLoad, useTitle } from '../lib/hooks'
import { dateOf, formatDay, formatLap, timeOf } from '../lib/format'
import { useMountTime } from '../lib/useToday'

/** The fastest lap for each track and car across all of a player's sessions. */
function personalBests(bookings: Booking[]): Set<number> {
  const best = new Map<string, Lap>()
  for (const booking of bookings) {
    for (const lap of booking.laps) {
      const key = `${lap.track.id}:${lap.car.id}`
      const current = best.get(key)
      if (!current || lap.lap_ms < current.lap_ms) best.set(key, lap)
    }
  }
  return new Set([...best.values()].map((lap) => lap.id))
}

function LapList({ laps, bests }: { laps: Lap[]; bests: Set<number> }) {
  if (!laps.length) return null
  return (
    <ul className="laps booking__laps" aria-label="Recorded laps">
      {laps.map((lap) => {
        const pb = bests.has(lap.id)
        return (
          <li key={lap.id}>
            <span className={`time${pb ? ' time--pb' : ''}`}>{formatLap(lap.lap_ms)}</span>
            <span className="dim">
              {lap.track.name}, {lap.car.name}
            </span>
            {pb ? <span className="chip chip--pb">Personal best</span> : null}
          </li>
        )
      })}
    </ul>
  )
}

export function BookingsPage() {
  useTitle('My bookings')
  const { data, error, loading, reload } = useLoad((signal) => api.bookings(null, signal), [])
  const [message, setMessage] = useState<NoticeMessage | null>(null)
  const [confirming, setConfirming] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const bookings = data?.bookings ?? []
  const now = useMountTime()
  const isUpcoming = (b: Booking) =>
    (b.status === 'booked' || b.status === 'checked_in') && new Date(b.end).getTime() > now
  const upcoming = bookings.filter(isUpcoming)
  const history = bookings.filter((b) => !isUpcoming(b)).reverse()
  const bests = personalBests(bookings)

  async function cancel(booking: Booking) {
    setBusy(true)
    try {
      const result = await api.cancelBooking(booking.id)
      setMessage({
        kind: 'ok',
        status: 200,
        title: `Cancelled ${result.rig.name} on ${formatDay(dateOf(result.start))} at ${timeOf(result.start)}.`,
        detail: <p>The slot is free again for everyone.</p>,
      })
      reload()
    } catch (err) {
      setMessage({
        kind: 'error',
        status: err instanceof ApiError ? err.status : undefined,
        title: err instanceof Error ? err.message : 'The booking could not be cancelled.',
      })
    } finally {
      setBusy(false)
      setConfirming(null)
    }
  }

  function row(booking: Booking) {
    const cancellable = booking.status === 'booked' && new Date(booking.start).getTime() > now
    return (
      <li key={booking.id} className="booking">
        <div className="booking__when">
          <span className="booking__day">{formatDay(dateOf(booking.start))}</span>
          <span className="booking__time time">
            {timeOf(booking.start)}–{timeOf(booking.end)}
          </span>
        </div>
        <div className="booking__what">
          <span className="booking__rig">{booking.rig.name}</span>
          <StatusTag status={booking.status} />
        </div>
        <div className="actions">
          {cancellable && confirming !== booking.id ? (
            <button type="button" className="btn btn--small" onClick={() => setConfirming(booking.id)}>
              Cancel booking
            </button>
          ) : null}
          {cancellable && confirming === booking.id ? (
            <>
              <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => cancel(booking)}>
                Yes, cancel it
              </button>
              <button type="button" className="btn btn--small" onClick={() => setConfirming(null)}>
                Keep it
              </button>
            </>
          ) : null}
        </div>
        <LapList laps={booking.laps} bests={bests} />
      </li>
    )
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>My bookings</h1>
        <p>Your sessions and the laps staff recorded for you. You can hold two upcoming bookings at a time.</p>
      </div>

      <Notice message={message} />
      {error ? <Notice message={{ kind: 'error', title: error.message }} /> : null}

      <section className="section section--first" aria-labelledby="upcoming-title">
        <h2 id="upcoming-title">Upcoming</h2>
        {loading && !data ? <p className="loading">Loading your bookings.</p> : null}
        {data && !upcoming.length ? (
          <div className="empty">
            <p>You have no upcoming sessions.</p>
            <Link className="btn btn--primary" to="/rigs">
              Find a free rig
            </Link>
          </div>
        ) : null}
        {upcoming.length ? <ul className="booking-list">{upcoming.map(row)}</ul> : null}
      </section>

      <section className="section" aria-labelledby="history-title">
        <h2 id="history-title">History</h2>
        {data && !history.length ? <p className="dim">Past, cancelled and completed sessions will show here.</p> : null}
        {history.length ? <ul className="booking-list">{history.map(row)}</ul> : null}
      </section>
    </div>
  )
}
