import { Fragment, type CSSProperties } from 'react'
import { Link } from 'react-router'
import type { Rig, Slot } from '../api'
import { SLOT_LABELS } from '../lib/format'

interface SlotStripProps {
  rig: Rig
  date: string
  /** 'link': free slots open the booking form. 'select': free slots call onSelect.
      'view': the day drawn compact, with nothing to press (an overview on a phone). */
  mode: 'link' | 'select' | 'view'
  selected?: string | null
  disabled?: boolean
  onSelect?: (start: string) => void
  /** the half hours of a booking just made, HH:MM from (inclusive) to (exclusive): they pop in */
  fresh?: { from: string; to: string } | null
}

const HOUR_MARKS = ['10:00', '12:00', '14:00', '16:00', '18:00', '20:00']
const ROW_LENGTH = 6 // on phones the day wraps into rows of three hours, six cells a row

function describe(slot: Slot): string {
  return `${slot.start} to ${slot.end}, ${SLOT_LABELS[slot.state].toLowerCase()}`
}

/**
 * A rig's day as a row of half-hour cells, drawn like a lap's mini-sectors.
 * Colour is never the only signal: every cell has a text name, taken and closed
 * cells are hatched, your own cells carry a dot, and the legend spells it out.
 */
export function SlotStrip({ rig, date, mode, selected, disabled, onSelect, fresh }: SlotStripProps) {
  const style = { '--slots': rig.slots.length } as CSSProperties
  const isFreshSlot = (slot: Slot) => !!fresh && slot.state === 'mine' && slot.start >= fresh.from && slot.start < fresh.to
  const firstFresh = rig.slots.findIndex(isFreshSlot)
  return (
    <div className={mode === 'view' ? 'strip strip--view' : 'strip'}>
      <div className="strip__hours" style={style} aria-hidden="true">
        {HOUR_MARKS.map((mark) => (
          <span key={mark}>{mark}</span>
        ))}
      </div>
      <ul className="strip__cells" style={style} aria-label={`${rig.name}, half-hour slots on ${date}`}>
        {rig.slots.map((slot, index) => {
          const classes = `slot slot--${slot.state}${selected === slot.start ? ' slot--selected' : ''}`
          let cell
          if (slot.state === 'free' && mode === 'link') {
            cell = (
              <Link
                className={classes}
                to={`/book/${rig.id}?date=${date}&start=${slot.start}`}
                title={describe(slot)}
                aria-label={`Book ${rig.name} at ${slot.start}`}
              />
            )
          } else if (slot.state === 'free' && mode === 'select') {
            cell = (
              <button
                type="button"
                className={classes}
                title={describe(slot)}
                aria-label={`Start at ${slot.start}`}
                aria-pressed={selected === slot.start}
                disabled={disabled}
                onClick={() => onSelect?.(slot.start)}
              />
            )
          } else {
            const isFresh = isFreshSlot(slot)
            cell = (
              <span
                className={classes}
                role="img"
                aria-label={describe(slot)}
                title={describe(slot)}
                data-fresh={isFresh ? '' : undefined}
                style={isFresh ? ({ '--i': index - firstFresh } as CSSProperties) : undefined}
              />
            )
          }
          return (
            <Fragment key={slot.start}>
              {index % ROW_LENGTH === 0 ? (
                <li className="strip__label time" aria-hidden="true">
                  {slot.start}
                </li>
              ) : null}
              <li style={{ '--c': index } as CSSProperties}>{cell}</li>
            </Fragment>
          )
        })}
      </ul>
    </div>
  )
}

export function SlotLegend() {
  return (
    <ul className="legend" aria-label="What the slot colours mean">
      <li>
        <span className="slot slot--free" aria-hidden="true" /> Free
      </li>
      <li>
        <span className="slot slot--mine" aria-hidden="true" /> Yours
      </li>
      <li>
        <span className="slot slot--taken" aria-hidden="true" /> Taken
      </li>
      <li>
        <span className="slot slot--past" aria-hidden="true" /> Already started
      </li>
      <li>
        <span className="slot slot--closed" aria-hidden="true" /> Rig closed
      </li>
    </ul>
  )
}
