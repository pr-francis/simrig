/**
 * Rigs free today: every rig as its day of half-hour slots. A rig's name opens its booking
 * form; on a wide screen a free slot does too, with that slot chosen. On a phone the strips
 * are a compact overview, so the whole day fits one row and the page stays short.
 */
import { Link } from 'react-router'
import { api, type RigsResponse } from '../../api'
import { addDays, formatLongDay, SETUP_LABELS } from '../../lib/format'
import { useLoad, useMediaQuery } from '../../lib/hooks'
import type { CSSProperties } from 'react'
import { SetupThumb } from '../bits'
import { SplitText } from '../SplitText'
import { SlotLegend, SlotStrip } from '../SlotStrip'

function DayBoard({ data, compact }: { data: RigsResponse; compact: boolean }) {
  return (
    <ul className="day-board" data-ui>
      {data.rigs.map((rig, index) => {
        const setup =
          rig.setup_type !== 'vr' && rig.has_vr ? `${SETUP_LABELS[rig.setup_type]} with VR` : SETUP_LABELS[rig.setup_type]
        return (
          <li
            key={rig.id}
            className="day-board__rig"
            data-reveal
            style={{ '--d': 240 + index * 70 } as CSSProperties}
            data-maintenance={rig.status === 'maintenance' ? '' : undefined}
          >
            <SetupThumb setup={rig.setup_type} />
            <p className="day-board__name">
              {rig.free_slots === 0 ? (
                rig.name
              ) : (
                <Link className="link day-board__book" to={`/book/${rig.id}?date=${data.date}`}>
                  {rig.name}
                </Link>
              )}
              <span className="day-board__setup">{rig.status === 'maintenance' ? 'Under maintenance' : setup}</span>
            </p>
            <SlotStrip rig={rig} date={data.date} mode={compact ? 'view' : 'link'} />
          </li>
        )
      })}
    </ul>
  )
}

export function RigsToday() {
  const today = useLoad((signal) => api.rigs({}, signal), [])
  const compact = useMediaQuery('(max-width: 40rem)')
  const noSlots = today.data !== null && !today.data.rigs.some((rig) => rig.free_slots > 0)
  return (
    <section className="screen" id="today" data-story aria-labelledby="today-title">
      <div className="wrap">
        <h2 id="today-title" aria-label="Today's availability">
          <SplitText text="Today's availability" />
        </h2>
        {today.data ? (
          <>
            <p className="section-intro" data-reveal style={{ '--d': 140 } as CSSProperties}>
              {noSlots
                ? 'No sessions left today.'
                : `${formatLongDay(today.data.date)}, open ${today.data.opening} to ${today.data.closing}. ${compact ? 'Tap a rig name to choose a time.' : 'Choose a free slot to book that rig.'}`}
            </p>
            {noSlots ? (
              <Link className="link" to={`/rigs?date=${addDays(today.data.date, 1)}`}>See tomorrow’s availability</Link>
            ) : (
              <DayBoard data={today.data} compact={compact} />
            )}
          </>
        ) : today.error ? (
          <p className="board__empty">
            Today's slots did not load.{' '}
            <button type="button" className="link-button" onClick={today.reload}>
              Try again
            </button>
          </p>
        ) : (
          <p className="loading">Loading today's slots.</p>
        )}
        <div className="screen__foot" data-reveal style={{ '--d': 700 } as CSSProperties}>
          {today.data && !noSlots ? <SlotLegend /> : null}
          <Link className="link" to="/rigs">
            See every rig and day
          </Link>
        </div>
      </div>
    </section>
  )
}
