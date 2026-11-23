import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router'
import { api, type Car, type Leaderboard, type RigsResponse, type Setup } from '../api'
import { useStore } from '../store'
import { useLoad, useTitle } from '../lib/hooks'
import { driverCode, formatGap, formatLap, SETUP_LABELS } from '../lib/format'

const PAINT_NAMES: Record<string, string> = {
  '#d50000': 'Carmine',
  '#c9c6bd': 'Pearl',
  '#3a3c40': 'Graphite',
}

function useHeroVisibility(ref: RefObject<HTMLElement | null>) {
  const setHeroInView = useStore((state) => state.setHeroInView)
  useEffect(() => {
    const element = ref.current
    if (!element || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setHeroInView(entry.isIntersecting), {
      threshold: 0.05,
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      setHeroInView(true)
    }
  }, [ref, setHeroInView])
}

function SceneControls({ car }: { car: Car | undefined }) {
  const autoRotate = useStore((state) => state.autoRotate)
  const setAutoRotate = useStore((state) => state.setAutoRotate)
  const reducedMotion = useStore((state) => state.reducedMotion)
  const paint = useStore((state) => state.paint)
  const setPaint = useStore((state) => state.setPaint)
  const palette = car?.palette ?? []

  return (
    <div className="scene-controls" data-interactive>
      {!reducedMotion ? (
        <button type="button" className="btn btn--small" aria-pressed={!autoRotate} onClick={() => setAutoRotate(!autoRotate)}>
          {autoRotate ? 'Pause turntable' : 'Turn the car'}
        </button>
      ) : null}
      {palette.length ? (
        <div className="swatches" role="group" aria-label={`Paint for the ${car?.name ?? 'car'}`}>
          {palette.map((hex, index) => {
            const name = PAINT_NAMES[hex] ?? `Colour ${index + 1}`
            const pressed = paint === hex || (paint === null && index === 0)
            return (
              <button
                key={hex}
                type="button"
                className="swatch"
                style={{ '--swatch': hex } as CSSProperties}
                aria-pressed={pressed}
                aria-label={name}
                title={name}
                onClick={() => setPaint(hex)}
              />
            )
          })}
        </div>
      ) : null}
      <span>Drag sideways to turn the car.</span>
    </div>
  )
}

function TodayTable({ data }: { data: RigsResponse }) {
  const setups: Setup[] = ['single', 'triple', 'vr']
  return (
    <div className="tower-wrap">
      <table className="tower">
        <caption>Free half-hour slots left today, by setup</caption>
        <thead>
          <tr>
            <th scope="col">Setup</th>
            <th scope="col" className="num">Rigs open</th>
            <th scope="col" className="num">Free slots</th>
            <th scope="col">Next free</th>
          </tr>
        </thead>
        <tbody>
          {setups.map((setup) => {
            const rigs = data.rigs.filter((rig) => rig.setup_type === setup)
            const open = rigs.filter((rig) => rig.status === 'active')
            const free = open.reduce((sum, rig) => sum + rig.free_slots, 0)
            const next = open
              .flatMap((rig) => rig.slots.filter((slot) => slot.state === 'free').map((slot) => slot.start))
              .sort()[0]
            return (
              <tr key={setup}>
                <th scope="row">
                  <Link to={`/rigs?setup=${setup}`}>{SETUP_LABELS[setup]}</Link>
                </th>
                <td className="num time">{open.length}</td>
                <td className="num time">{free}</td>
                <td className="time">{next ?? 'None left today'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function MiniTower({ board }: { board: Leaderboard }) {
  const rows = board.rows.slice(0, 5)
  const reference = board.reference
  if (!rows.length) {
    return <p className="dim">Nobody has a recorded lap here yet.</p>
  }
  return (
    <div className="tower-wrap">
      <table className="tower">
        <caption>
          {board.track.name}, {board.car.name}.
          {reference ? ` The vs Pro column is the gap to ${reference.driver_code}'s ${reference.season} pole lap.` : ''}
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
                <span className="code">{driverCode(row.name)}</span> <span className="tower__name hide-narrow">{row.name}</span>
              </th>
              <td className={`num time${row.position === 1 ? ' time--fastest' : ''}`}>{formatLap(row.best_lap_ms)}</td>
              <td className="num time">{row.gap_to_pro_ms === null ? '' : formatGap(row.gap_to_pro_ms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function HomePage() {
  useTitle('')
  const heroRef = useRef<HTMLElement>(null)
  useHeroVisibility(heroRef)
  const webgl = useStore((state) => state.webgl)
  const sceneReady = useStore((state) => state.sceneReady)
  const [posterFailed, setPosterFailed] = useState(false)

  const today = useLoad((signal) => api.rigs({}, signal), [])
  // Monza (track 1) in the Formula Hybrid (car 1), both from seed.sql
  const board = useLoad((signal) => api.leaderboard(1, 1, signal), [])
  const cars = useLoad((signal) => api.cars(signal), [])
  const showcase = cars.data?.cars.find((car) => car.model_path)

  // The poster covers the hero until the 3D car has drawn, then fades out. Without
  // WebGL it simply stays.
  const posterHidden = webgl && sceneReady

  return (
    <>
      <section className="hero" ref={heroRef} aria-labelledby="hero-title">
        {!posterFailed ? (
          <picture className="hero__poster" data-hidden={posterHidden}>
            <source media="(max-width: 56rem)" srcSet="/posters/car-portrait.avif" type="image/avif" />
            <img src="/posters/car.avif" alt="" onError={() => setPosterFailed(true)} />
          </picture>
        ) : null}
        <div className="hero__inner">
          <h1 id="hero-title" className="hero__title">
            Six rigs.
            <br />
            One leaderboard.
          </h1>
          <p className="hero__lede">
            Book a 30 to 120 minute session on a single-screen, triple-screen or VR rig. Staff time your laps, and
            the leaderboard shows how far you are from a real Formula 1 pole lap.
          </p>
          <div className="actions">
            <Link className="btn btn--primary" to="/rigs">
              Find a free rig
            </Link>
            <Link className="btn" to="/leaderboard">
              See the leaderboard
            </Link>
          </div>
          {webgl ? <SceneControls car={showcase} /> : null}
        </div>
      </section>

      <div className="home-board">
        <div className="page">
          <div className="home-grid">
            <section aria-labelledby="today-title">
              <h2 id="today-title">Today at the lab</h2>
              <p className="section-intro">
                Open 10:00 to 22:00. Every rig books in half-hour steps.
              </p>
              {today.data ? <TodayTable data={today.data} /> : <p className="loading">Loading today's slots.</p>}
            </section>
            <section aria-labelledby="board-title">
              <h2 id="board-title">Fastest at Monza</h2>
              <p className="section-intro">
                Each player's best lap in the Formula Hybrid car.
              </p>
              {board.data ? <MiniTower board={board.data} /> : <p className="loading">Loading the leaderboard.</p>}
              <p className="after-table">
                <Link to="/leaderboard">Full leaderboard</Link>
              </p>
            </section>
          </div>

          <section className="section" aria-labelledby="how-title">
            <h2 id="how-title">How a session works</h2>
            <ol className="steps">
              <li>
                <h3>Book a slot</h3>
                <p>Pick a rig and a free start time, then choose 30, 60, 90 or 120 minutes. You can hold two upcoming sessions.</p>
              </li>
              <li>
                <h3>Check in at the lab</h3>
                <p>Staff check you in when you arrive. Sessions nobody turns up for are marked as no-shows.</p>
              </li>
              <li>
                <h3>Set your laps</h3>
                <p>Staff record your lap times with the track and car, and your best lap goes onto the leaderboard.</p>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </>
  )
}
