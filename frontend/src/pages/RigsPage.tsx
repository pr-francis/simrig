import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { api, ApiError, type Rig, type Setup } from '../api'
import { SlotLegend, SlotStrip } from '../components/SlotStrip'
import { DateStepper } from '../components/bits'
import { Notice } from '../components/Notice'
import { useLoad, useTitle } from '../lib/hooks'
import { formatLongDay, readQueryDate, SETUP_LABELS } from '../lib/format'
import { useToday } from '../lib/useToday'

const SETUP_OPTIONS: { value: Setup | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'single', label: 'Single screen' },
  { value: 'triple', label: 'Triple screen' },
  { value: 'vr', label: 'VR' },
]

function readSetup(value: string | null): Setup | null {
  return value === 'single' || value === 'triple' || value === 'vr' ? value : null
}

function summary(rig: Rig): string {
  if (rig.status !== 'active') return 'Under maintenance, so it cannot be booked.'
  if (rig.free_slots === 0) return 'No free slots on this day.'
  const first = rig.slots.find((slot) => slot.state === 'free')
  const slots = rig.free_slots === 1 ? '1 free slot' : `${rig.free_slots} free slots`
  return `${slots}. First free at ${first?.start}.`
}

function RigCard({ rig, date }: { rig: Rig; date: string }) {
  const setup =
    rig.setup_type !== 'vr' && rig.has_vr ? `${SETUP_LABELS[rig.setup_type]} with VR headset` : SETUP_LABELS[rig.setup_type]
  return (
    <li className="rig">
      <div className="rig__meta">
        <h2 className="rig__name">{rig.name}</h2>
        <p className="rig__setup">{setup}</p>
        <p className="rig__spec">{rig.spec}</p>
        {rig.status === 'maintenance' ? (
          <span className="tag tag--maintenance">Under maintenance</span>
        ) : (
          <p className="rig__summary">{summary(rig)}</p>
        )}
      </div>
      <SlotStrip rig={rig} date={date} mode="link" />
    </li>
  )
}

export function RigsPage() {
  useTitle('Rigs')
  const [params, setParams] = useSearchParams()
  const setup = readSetup(params.get('setup'))
  const vr = params.get('vr') === '1'
  const { date, invalidDate } = readQueryDate(params.get('date'))
  const setupName = useId()
  const today = useToday()

  const { data, error, loading } = useLoad((signal) => api.rigs({ setup, vr, date }, signal), [setup, vr, date])
  const shownDate = data?.date ?? date ?? today

  function update(changes: { setup?: Setup | null; vr?: boolean; date?: string }) {
    const next = new URLSearchParams(params)
    if (changes.setup !== undefined) {
      if (changes.setup) next.set('setup', changes.setup)
      else next.delete('setup')
    }
    if (changes.vr !== undefined) {
      if (changes.vr) next.set('vr', '1')
      else next.delete('vr')
    }
    if (changes.date !== undefined) next.set('date', changes.date)
    setParams(next, { replace: true })
  }

  const rigs = data?.rigs ?? []
  const count = rigs.length === 1 ? '1 rig' : `${rigs.length} rigs`

  return (
    <div className="page">
      <div className="page-head">
        <h1>Rigs</h1>
        <p>Choose a setup and a day, then pick a free slot to book that rig.</p>
      </div>

      <form className="filters" aria-label="Filter rigs" onSubmit={(event) => event.preventDefault()}>
        <fieldset>
          <legend>Setup</legend>
          <div className="segmented">
            {SETUP_OPTIONS.map((option) => (
              <label key={option.label}>
                <input
                  type="radio"
                  name={setupName}
                  value={option.value}
                  checked={(setup ?? '') === option.value}
                  onChange={() => update({ setup: readSetup(option.value) })}
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={vr} onChange={(event) => update({ vr: event.target.checked })} />
          VR headset available
        </label>
        <DateStepper value={shownDate} onChange={(value) => update({ date: value })} min={today} />
      </form>

      <div className="rigs-status">
        <p role="status" aria-live="polite">
          {data ? `${count} on ${formatLongDay(shownDate)}.` : loading ? 'Loading rigs…' : null}
        </p>
        <SlotLegend />
      </div>

      <Notice message={invalidDate ? { kind: 'info', title: "That link has an invalid date. You can choose another day above." } : null} />
      <Notice message={error ? { kind: 'error', title: error.message, status: error instanceof ApiError ? error.status : undefined } : null} />

      {data && rigs.length === 0 ? (
        <div className="empty">
          <h2>No rig matches these filters</h2>
          <p>
            {setup && vr
              ? `None of the ${SETUP_LABELS[setup].toLowerCase()} rigs has a VR headset.`
              : 'Nothing in the lab matches this combination.'}{' '}
            Try another setup or turn off the VR filter.
          </p>
          <button type="button" className="btn" onClick={() => setParams(date ? { date } : {}, { replace: true })}>
            Clear filters
          </button>
        </div>
      ) : null}

      {rigs.length ? (
        <ul className="rig-list" aria-busy={loading}>
          {rigs.map((rig) => (
            <RigCard key={rig.id} rig={rig} date={shownDate} />
          ))}
        </ul>
      ) : null}
    </div>
  )
}
