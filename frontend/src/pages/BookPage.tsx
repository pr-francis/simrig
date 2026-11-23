import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { api, ApiError } from '../api'
import { SlotLegend, SlotStrip } from '../components/SlotStrip'
import { Notice, type NoticeMessage } from '../components/Notice'
import { useLoad, useTitle } from '../lib/hooks'
import { formatDay, isIsoDate, readQueryDate, SETUP_LABELS, SLOT_LABELS, timeOf } from '../lib/format'
import { useToday } from '../lib/useToday'

const DURATIONS = [30, 60, 90, 120]

export function BookPage() {
  const { rigId } = useParams()
  const [params, setParams] = useSearchParams()
  const { key: locationKey } = useLocation()
  const activeLocation = useRef<string | null>(locationKey)
  const navigate = useNavigate()
  const id = Number(rigId)
  const today = useToday()
  const { date: queryDate, invalidDate } = readQueryDate(params.get('date'))
  const date = queryDate ?? today
  const start = invalidDate ? '' : params.get('start') ?? ''

  const [preferredDuration, setPreferredDuration] = useState(60)
  const [message, setMessage] = useState<NoticeMessage | null>(null)
  const [invalidField, setInvalidField] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [fresh, setFresh] = useState<{ from: string; to: string } | null>(null)
  const context = `${rigId}:${date}`
  const [noticeContext, setNoticeContext] = useState(context)
  if (noticeContext !== context) {
    setNoticeContext(context)
    setMessage(null)
    setInvalidField(null)
    setFresh(null)
  }
  const ids = { rig: useId(), date: useId(), start: useId(), duration: useId(), durationHint: useId() }

  const rig = useLoad((signal) => api.rig(id, date, signal), [id, date])
  const rigs = useLoad((signal) => api.rigs({ date }, signal), [date])
  const day = rig.data
  const current = day?.rig
  const slots = current?.slots ?? []
  const startIndex = slots.findIndex((slot) => slot.start === start)
  const chosen = slots[startIndex]
  const remainingSlots = chosen?.state === 'free' ? slots.slice(startIndex) : []
  const firstUnavailable = remainingSlots.findIndex((slot) => slot.state !== 'free')
  const freeSlotCount = firstUnavailable === -1 ? remainingSlots.length : firstUnavailable
  const durations = day
    ? DURATIONS.filter((minutes) => minutes % day.slot_minutes === 0 && minutes <= freeSlotCount * day.slot_minutes)
    : []
  const duration = durations.includes(preferredDuration) ? preferredDuration : durations.at(-1)
  useTitle(current ? `Book ${current.name}` : 'Book a rig')

  useLayoutEffect(() => {
    activeLocation.current = locationKey
    return () => {
      activeLocation.current = null
    }
  }, [locationKey])

  function setQuery(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    if (invalidDate) {
      next.set('date', date)
      next.delete('start')
    }
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !day || rig.loading || rig.error || duration === undefined) return

    setSubmitting(true)
    setMessage(null)
    setInvalidField(null)
    try {
      const booking = await api.createBooking(id, `${date}T${start}`, duration)
      if (activeLocation.current === null) return
      rig.reload()
      if (activeLocation.current !== locationKey) return

      setMessage({
        kind: 'ok',
        status: 201,
        title: `Booked ${booking.rig.name} for ${formatDay(date)}, ${timeOf(booking.start)} to ${timeOf(booking.end)}.`,
        detail: (
          <p>
            View <Link to="/bookings">your bookings</Link>. Staff will check you in when you arrive.
          </p>
        ),
      })
      setFresh({ from: timeOf(booking.start), to: timeOf(booking.end) })
      setQuery({ start: '' })
    } catch (error) {
      if (activeLocation.current !== locationKey) return
      if (error instanceof ApiError) {
        if (error.status === 401) {
          navigate(`/login?next=${encodeURIComponent(`/book/${id}?date=${date}&start=${start}`)}`)
          return
        }
        setInvalidField(error.field ?? null)
        setMessage({
          kind: 'error',
          status: error.status,
          title: error.message,
        })
      } else {
        setMessage({ kind: 'error', title: "Couldn't book this session. Try again." })
      }
    } finally {
      if (activeLocation.current !== null) setSubmitting(false)
    }
  }

  if (!Number.isInteger(id)) {
    return (
      <div className="page">
        <h1>Rig not found</h1>
        <p>
          <Link to="/rigs">Back to the rigs</Link>
        </p>
      </div>
    )
  }

  return (
    <div className="page">
      <div className="page-head">
        <p>
          <Link to={`/rigs?date=${date}`}>Rigs</Link>
        </p>
        <h1>{current ? `Book ${current.name}` : 'Book a rig'}</h1>
        {current ? (
          <p>
            {SETUP_LABELS[current.setup_type]}
            {current.has_vr && current.setup_type !== 'vr' ? ' with VR headset' : ''}. {current.spec}.
          </p>
        ) : null}
      </div>

      <Notice message={invalidDate ? { kind: 'info', title: 'That link has an invalid date. Choose a date and start time to book.' } : null} />
      {rig.error ? (
        <Notice
          message={{
            kind: 'error',
            title: rig.error.message,
            status: rig.error instanceof ApiError ? rig.error.status : undefined,
          }}
        />
      ) : null}

      <div className="book-layout">
        <section className="panel" aria-labelledby="day-title">
          <h2 id="day-title" className="panel__title">
            {formatDay(date)}
          </h2>
          {current ? (
            <SlotStrip
              rig={current}
              date={date}
              mode="select"
              selected={start}
              disabled={submitting}
              onSelect={(value) => setQuery({ start: value })}
              fresh={fresh}
            />
          ) : rig.loading ? <p className="loading">Loading slots…</p> : null}
          <SlotLegend />
          <h3 className="panel__subtitle">Before you book</h3>
          <ul className="rules" id="booking-rules">
            <li>Sessions start on the hour or half hour, last 30, 60, 90 or 120 minutes, and end by closing{day ? ` at ${day.closing}` : ''}.</li>
            <li>A session cannot overlap another booking on the same rig.</li>
            <li>You can hold two upcoming bookings at a time.</li>
          </ul>
        </section>

        <form className="form panel" onSubmit={submit} aria-describedby="booking-rules">
          <div className="field">
            <label htmlFor={ids.rig}>Rig</label>
            <select
              id={ids.rig}
              value={id}
              aria-invalid={invalidField === 'rig_id'}
              disabled={submitting}
              onChange={(event) => navigate(`/book/${event.target.value}?date=${date}${start ? `&start=${start}` : ''}`)}
            >
              {(rigs.data?.rigs ?? (current ? [current] : [])).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}, {SETUP_LABELS[option.setup_type]}
                  {option.status === 'maintenance' ? ' (maintenance)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor={ids.date}>Date</label>
            <input
              id={ids.date}
              type="date"
              value={date}
              min={today}
              required
              disabled={submitting}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (isIsoDate(value)) setQuery({ date: value, start: '' })
              }}
            />
          </div>

          <div className="field">
            <label htmlFor={ids.start}>Start time</label>
            <select
              id={ids.start}
              value={start}
              required
              disabled={submitting}
              aria-invalid={invalidField === 'start'}
              onChange={(event) => setQuery({ start: event.target.value })}
            >
              <option value="">Choose a start time</option>
              {slots.map((slot) => (
                <option key={slot.start} value={slot.start} disabled={slot.state !== 'free'}>
                  {slot.start}
                  {slot.state === 'free' ? '' : `, ${SLOT_LABELS[slot.state].toLowerCase()}`}
                </option>
              ))}
            </select>
            {chosen && chosen.state !== 'free' ? (
              <p className="hint hint--warn">
                {start} is no longer free on this rig. Choose another start time.
              </p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor={ids.duration}>Duration in minutes</label>
            <select
              id={ids.duration}
              required
              disabled={submitting || duration === undefined}
              value={duration ?? ''}
              aria-invalid={invalidField === 'duration_minutes'}
              aria-describedby={ids.durationHint}
              onChange={(event) => setPreferredDuration(Number(event.target.value))}
            >
              {duration === undefined ? <option value="">Choose a free start time first</option> : null}
              {durations.map((value) => (
                <option key={value} value={value}>{value} minutes</option>
              ))}
            </select>
            <p className="hint" id={ids.durationHint}>
              Durations depend on the consecutive free slots after your start time.
            </p>
          </div>

          <div className="actions">
            <button type="submit" className="btn btn--primary" disabled={submitting || duration === undefined || rig.loading || !!rig.error}>
              {submitting ? 'Booking…' : 'Book this session'}
            </button>
            {!start ? <span className="hint">Choose a start time first.</span> : null}
          </div>

          <Notice message={message} />
        </form>
      </div>
    </div>
  )
}
