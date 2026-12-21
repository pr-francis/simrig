/** One car's leaderboards: each track's top five, side by side like timing screens. */
import { Link } from 'react-router'
import type { CSSProperties } from 'react'
import { api, type Car, type Track } from '../../api'
import { driverCode, formatGap, formatLap } from '../../lib/format'
import { useLoad } from '../../lib/hooks'
import { useStore } from '../../store'
import { SplitText } from '../SplitText'

/** One track's top five in the chosen car, with the gap to that circuit's pole lap. */
function TrackTower({ track, carId, order }: { track: Track; carId: number; order: number }) {
  const board = useLoad((signal) => api.leaderboard(track.id, carId, signal), [track.id, carId])
  const data = board.data
  const rows = data?.rows.slice(0, 5) ?? []
  return (
    <section
      className="board"
      aria-labelledby={`board-${track.id}`}
      data-reveal
      style={{ '--d': 240 + order * 120 } as CSSProperties}
    >
      <div className="board__head">
        <h3 id={`board-${track.id}`} className="board__track">
          {track.name}
        </h3>
        {data?.reference ? (
          <p className="board__pole">
            Pole <span className="code">{data.reference.driver_code}</span>{' '}
            <span className="time">{formatLap(data.reference.lap_ms)}</span>
          </p>
        ) : null}
      </div>
      {!data ? (
        board.error ? (
          <p className="board__empty">
            This leaderboard did not load.{' '}
            <button type="button" className="link-button" onClick={board.reload}>
              Try again
            </button>
          </p>
        ) : (
          <p className="loading">Loading.</p>
        )
      ) : rows.length ? (
        <div className="tower-wrap">
          <table className="tower tower--compact">
            <caption className="visually-hidden">
              Best lap per player at {track.name} in the {data.car.name}, and the gap to the pole lap.
            </caption>
            <thead>
              <tr>
                <th scope="col">Pos</th>
                <th scope="col">Driver</th>
                <th scope="col" className="num">Best lap</th>
                <th scope="col" className="num">vs Pro</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.user_id} className={row.is_me ? 'is-me' : undefined}>
                  <td>
                    <span className="pos">{row.position}</span>
                  </td>
                  <th scope="row">
                    <span className="code">{driverCode(row.name)}</span>
                  </th>
                  <td className={`num time${row.position === 1 ? ' time--fastest' : ''}`}>{formatLap(row.best_lap_ms)}</td>
                  <td className="num time">{row.gap_to_pro_ms === null ? '' : formatGap(row.gap_to_pro_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="board__empty">No laps recorded in the {data.car.name} yet.</p>
      )}
    </section>
  )
}

/** Show the leaderboards for the car that leads the race here. */
export function Leaderboards({ car, retryCars }: { car: Car | null; retryCars: (() => void) | null }) {
  const tracks = useLoad((signal) => api.tracks(signal), [])
  const garage = useStore((state) => state.garage)
  const carId = car?.id ?? null
  const retry = !garage && retryCars ? retryCars : tracks.error && !tracks.data ? tracks.reload : null
  return (
    <section className="screen" id="board" data-story aria-labelledby="board-title">
      <div className="wrap">
        <h2 id="board-title" aria-label={car ? `${car.name} leaderboards` : 'Leaderboards'}>
          <SplitText text={car ? `${car.name} leaderboards` : 'Leaderboards'} />
        </h2>
        <p className="section-intro" data-reveal style={{ '--d': 140 } as CSSProperties}>
          Compare each driver's best lap with the 2025 Formula 1 pole time at the same circuit.
        </p>
        {garage && !garage.length ? (
          <p className="board__empty">There are no cars in the lineup yet, so there are no leaderboards.</p>
        ) : retry ? (
          <p className="board__empty">
            The leaderboards did not load.{' '}
            <button type="button" className="link-button" onClick={retry}>
              Try again
            </button>
          </p>
        ) : tracks.data && carId !== null ? (
          <div className="boards" data-ui>
            {tracks.data.tracks.map((track, order) => (
              <TrackTower key={track.id} track={track} carId={carId} order={order} />
            ))}
          </div>
        ) : (
          <p className="loading">Loading the leaderboards.</p>
        )}
        <div className="screen__foot" data-reveal style={{ '--d': 800 } as CSSProperties}>
          <Link className="link" to={`/leaderboard?car=${carId ?? 1}`}>
            See the full leaderboard
          </Link>
        </div>
      </div>
    </section>
  )
}
