import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { api, ApiError, type Leaderboard } from '../api'
import { Notice } from '../components/Notice'
import { useLoad, useTitle } from '../lib/hooks'
import { driverCode, formatGap, formatLap } from '../lib/format'

function Tower({ board }: { board: Leaderboard }) {
  const reference = board.reference
  if (!board.rows.length) {
    return (
      <div className="empty">
        <h2>No laps yet</h2>
        <p>
          Nobody has a recorded lap at {board.track.name} in the {board.car.name}. Book a rig and set the first one.
        </p>
      </div>
    )
  }
  return (
    <div className="tower-wrap">
      <table className="tower">
        <caption>
          Best lap per player at {board.track.name} in the {board.car.name}.
          {reference
            ? ` The vs Pro column is the gap to ${reference.driver_code}'s ${reference.season} pole lap, ${formatLap(reference.lap_ms)}.`
            : ''}
        </caption>
        <thead>
          <tr>
            <th scope="col" className="tower__pos">
              Pos
            </th>
            <th scope="col">Driver</th>
            <th scope="col" className="num">
              Best lap
            </th>
            <th scope="col" className="num hide-narrow">
              Gap
            </th>
            <th scope="col" className="num hide-narrow">
              Interval
            </th>
            <th scope="col" className="num">
              vs Pro
            </th>
            <th scope="col" className="num hide-narrow">
              Laps
            </th>
          </tr>
        </thead>
        <tbody>
          {board.rows.map((row) => {
            const fastest = row.position === 1
            return (
              <tr key={row.user_id} className={row.is_me ? 'is-me' : undefined}>
                <td>
                  <span className="pos">{row.position}</span>
                </td>
                <th scope="row">
                  <span className="code">{driverCode(row.name)}</span>{' '}
                  <span className="tower__name hide-narrow">{row.name}</span>{' '}
                  {row.is_me ? <span className="chip chip--you">You</span> : null}
                </th>
                <td className="num">
                  <span className={`time${fastest ? ' time--fastest' : ''}`}>{formatLap(row.best_lap_ms)}</span>
                  {fastest ? (
                    <>
                      {' '}
                      <span className="chip chip--fastest">Fastest</span>
                    </>
                  ) : null}
                </td>
                <td className="num time hide-narrow">{fastest ? 'Leader' : formatGap(row.gap_to_leader_ms)}</td>
                <td className="num time hide-narrow">{row.interval_ms === null ? '' : formatGap(row.interval_ms)}</td>
                <td className="num time">{row.gap_to_pro_ms === null ? 'n/a' : formatGap(row.gap_to_pro_ms)}</td>
                <td className="num time hide-narrow">{row.laps}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function LeaderboardPage() {
  useTitle('Leaderboard')
  const [params, setParams] = useSearchParams()
  const trackId = Number(params.get('track') ?? 1)
  const carId = Number(params.get('car') ?? 1)
  const trackName = useId()
  const carSelect = useId()

  const tracks = useLoad((signal) => api.tracks(signal), [])
  const cars = useLoad((signal) => api.cars(signal), [])
  const board = useLoad((signal) => api.leaderboard(trackId, carId, signal), [trackId, carId])

  function choose(changes: { track?: number; car?: number }) {
    const next = new URLSearchParams(params)
    if (changes.track !== undefined) next.set('track', String(changes.track))
    if (changes.car !== undefined) next.set('car', String(changes.car))
    setParams(next, { replace: true })
  }

  const reference = board.data?.reference

  return (
    <div className="page">
      <div className="page-head">
        <h1>Leaderboard</h1>
        <p>
          Every player's best recorded lap for a track and car, and how far it is from a real Formula 1 pole lap at the
          same circuit.
        </p>
      </div>

      <form className="filters" aria-label="Choose track and car" onSubmit={(event) => event.preventDefault()}>
        <fieldset>
          <legend>Track</legend>
          <div className="segmented">
            {(tracks.data?.tracks ?? []).map((track) => (
              <label key={track.id}>
                <input
                  type="radio"
                  name={trackName}
                  value={track.id}
                  checked={track.id === trackId}
                  onChange={() => choose({ track: track.id })}
                />
                {track.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor={carSelect}>Car</label>
          <select id={carSelect} value={carId} onChange={(event) => choose({ car: Number(event.target.value) })}>
            {(cars.data?.cars ?? []).map((car) => (
              <option key={car.id} value={car.id}>
                {car.name}
              </option>
            ))}
          </select>
        </div>
        {reference ? (
          <p className="pro-ref">
            <span className="dim">Pro reference</span>
            <span className="code">{reference.driver_code}</span>
            <span className="time">{formatLap(reference.lap_ms)}</span>
            <span className="dim">{reference.season} pole lap</span>
          </p>
        ) : null}
      </form>

      <div className="stack-top" aria-busy={board.loading}>
        {board.error ? (
          <Notice
            message={{
              kind: 'error',
              title: board.error.message,
              status: board.error instanceof ApiError ? board.error.status : undefined,
            }}
          />
        ) : null}
        {board.data ? <Tower board={board.data} /> : board.loading ? <p className="loading">Loading the timing tower.</p> : null}
      </div>
    </div>
  )
}
