/**
 * Development only: flips the garage between the API's cars and the test lists in
 * garageFixtures.ts. The choice lives in the URL (?cars=...), so a reload keeps it.
 * HomePage loads this file only on the dev server; production builds leave it out.
 */
import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useStore } from '../store'
import { GARAGE_FIXTURES } from './garageFixtures'
import './data-toggle.css'

const STATES: [string, string][] = [
  ['demo', 'Demo data'],
  ['worst', 'Worst case'],
  ['one', 'One car'],
  ['empty', 'No cars'],
]

export default function DataToggle() {
  const [params] = useSearchParams()
  const current = params.get('cars') ?? 'demo'
  const setGarage = useStore((state) => state.setGarage)
  useEffect(() => {
    const list = GARAGE_FIXTURES[current]
    if (list) setGarage(list)
  }, [current, setGarage])

  return (
    <nav className="data-toggle" aria-label="Garage test data">
      {STATES.map(([id, label]) => (
        <Link key={id} to={`?cars=${id}`} replace aria-current={current === id ? 'true' : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
