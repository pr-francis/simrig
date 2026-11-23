/**
 * Rigs free today: every rig as its day of half-hour slots. A rig's name opens its booking
 * form; on a wide screen a free slot does too, with that slot chosen. On a phone the strips
 * are a compact overview, so the whole day fits one row and the page stays short.
 */
import { Link } from 'react-router'
import { api, type RigsResponse } from '../../api'
import { formatLongDay, SETUP_LABELS } from '../../lib/format'
import { useLoad, useMediaQuery } from '../../lib/hooks'
import type { CSSProperties } from 'react'
import { SetupThumb } from '../bits'
import { SplitText } from '../SplitText'
import { SlotLegend, SlotStrip } from '../SlotStrip'

function DayBoard({ data }: { data: RigsResponse }) {
  const phone = useMediaQuery('(max-width: 40rem)')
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
              {rig.status === 'maintenance' ? (
                rig.name
              ) : (
                <Link className="link day-board__book" to={`/book/${rig.id}?date=${data.date}`}>
                  {rig.name}
                </Link>
              )}
              <span className="day-board__setup">{rig.status === 'maintenance' ? 'Under maintenance' : setup}</span>
            </p>
            <SlotStrip rig={rig} date={data.date} mode={phone ? 'view' : 'link'} />
          </li>
        )
      })}
    </ul>
  )
}

export function RigsToday() {
  const today = useLoad((signal) => api.rigs({}, signal), [])
  return (
    <section className="screen" id="today" data-story aria-labelledby="today-title">
      <div className="wrap">
        <h2 id="today-title" aria-label="Rigs free today">
          <SplitText text="Rigs free today" />
        </h2>
        <p className="section-intro" data-reveal style={{ '--d': 140 } as CSSProperties}>
          {today.data ? `${formatLongDay(today.data.date)}, open 10:00 to 22:00.` : 'Open 10:00 to 22:00.'} Pick a free
          half hour to book that rig.
        </p>
        {today.data ? (
          <DayBoard data={today.data} />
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
          <SlotLegend />
          <Link className="link" to="/rigs">
            See every rig and day
          </Link>
        </div>
      </div>
    </section>
  )
}
