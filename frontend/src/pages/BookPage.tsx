import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api, ApiError } from '../api'
import { SlotLegend, SlotStrip } from '../components/SlotStrip'
import { Notice, type NoticeMessage } from '../components/Notice'
import { useLoad, useTitle } from '../lib/hooks'
import { formatDay, SETUP_LABELS, SLOT_LABELS, timeOf } from '../lib/format'
import { useToday } from '../lib/useToday'

const DURATIONS = [30, 60, 90, 120]

export function BookPage() {
  const { rigId } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const id = Number(rigId)
  const today = useToday()
  const date = params.get('date') ?? today
  const start = params.get('start') ?? ''

  const [duration, setDuration] = useState('60')
  const [message, setMessage] = useState<NoticeMessage | null>(null)
  const [invalidField, setInvalidField] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [fresh, setFresh] = useState<{ from: string; to: string; date: string } | null>(null)
  const ids = { rig: useId(), date: useId(), start: useId(), duration: useId(), durationHint: useId() }

  const rig = useLoad((signal) => api.rig(id, date, signal), [id, date])
  const rigs = useLoad((signal) => api.rigs({ date }, signal), [date])
  // useLoad keeps the previous response while a different date or rig loads.
  const day = rig.data?.date === date && rig.data.rig.id === id ? rig.data : null
  const current = day?.rig
  const slots = current?.slots ?? []
  const startIndex = slots.findIndex((slot) => slot.start === start)
  const chosen = slots[startIndex]
  useTitle(current ? `Book ${current.name}` : 'Book a rig')

  function setQuery(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!day || rig.loading || rig.error) return

    const minutes = Number(duration)
    // Some browsers tolerate small rounding errors when checking a number input's step.
    const slotCount = minutes / day.slot_minutes
    if (!DURATIONS.includes(minutes) || !Number.isInteger(slotCount)) {
      setInvalidField('duration_minutes')
      setMessage({ kind: 'error', title: `Choose a duration in whole ${day.slot_minutes}-minute slots.` })
      return
    }
    const session = slots.slice(startIndex, startIndex + slotCount)
    let problem: string | undefined
    if (!chosen || chosen.state !== 'free') {
      problem = 'Choose a free start time.'
    } else if (session.length < slotCount) {
      problem = `This session would end after closing at ${day.closing}. Choose an earlier start or a shorter duration.`
    } else if (session.some((slot) => slot.state !== 'free')) {
      problem = 'Part of this session is already booked. Choose a different start time or a shorter duration.'
    }
    if (problem) {
      setInvalidField('start')
      setMessage({ kind: 'error', title: problem })
      return
    }

    setSubmitting(true)
    setMessage(null)
    setInvalidField(null)
    try {
      const booking = await api.createBooking(id, `${date}T${start}`, minutes)
      setMessage({
        kind: 'ok',
        status: 201,
        title: `Booked. ${booking.rig.name}, ${formatDay(date)}, ${timeOf(booking.start)} to ${timeOf(booking.end)}.`,
        detail: (
          <p>
            It is on <Link to="/bookings">your bookings page</Link>. Staff will check you in when you arrive.
          </p>
        ),
      })
      setFresh({ from: timeOf(booking.start), to: timeOf(booking.end), date })
      setQuery({ start: '' })
      rig.reload()
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) {
          navigate(`/login?next=${encodeURIComponent(`/book/${id}?date=${date}&start=${start}`)}`)
          return
        }
        setInvalidField(error.field ?? null)
        setMessage({
          kind: 'error',
          status: error.status,
          title: error.status === 409 ? 'That booking clashes.' : 'That booking is not valid.',
          detail: <p>{error.message}</p>,
        })
      } else {
        setMessage({ kind: 'error', title: 'Something went wrong.', detail: <p>{String(error)}</p> })
      }
    } finally {
      setSubmitting(false)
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
              onSelect={(value) => setQuery({ start: value })}
              fresh={fresh && fresh.date === date ? fresh : null}
            />
          ) : (
            <p className="loading">Loading the day.</p>
          )}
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
              onChange={(event) => event.target.value && setQuery({ date: event.target.value, start: '' })}
            />
          </div>

          <div className="field">
            <label htmlFor={ids.start}>Start time</label>
            <select
              id={ids.start}
              value={start}
              required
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
            <input
              id={ids.duration}
              type="number"
              inputMode="numeric"
              min={30}
              max={120}
              step={30}
              required
              list={`${ids.duration}-list`}
              value={duration}
              aria-invalid={invalidField === 'duration_minutes'}
              aria-describedby={ids.durationHint}
              onChange={(event) => setDuration(event.target.value)}
            />
            <datalist id={`${ids.duration}-list`}>
              {DURATIONS.map((value) => (
                <option key={value} value={value} />
              ))}
            </datalist>
            <p className="hint" id={ids.durationHint}>
              30, 60, 90 or 120 minutes.
            </p>
          </div>

          <div className="actions">
            <button type="submit" className="btn btn--primary" disabled={submitting || !day || rig.loading || !!rig.error}>
              {submitting ? 'Booking' : 'Book this session'}
            </button>
            {!start ? <span className="hint">Choose a start time first.</span> : null}
          </div>

          <Notice message={message} />
        </form>
      </div>
    </div>
  )
}
