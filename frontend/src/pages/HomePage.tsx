/** The home story loads the race lineup; each section loads its own content. */
import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../api'
import { raceQuality, useStore } from '../store'
import { useLoad, useTitle } from '../lib/hooks'
import { raceLeader, useScrollStory } from '../lib/story'
import { BookingSteps } from '../components/home/BookingSteps'
import { Hero } from '../components/home/Hero'
import { WhoAreWe } from '../components/home/WhoAreWe'
import { Leaderboards } from '../components/home/Leaderboards'
import { RigsToday } from '../components/home/RigsToday'
import { HomeCursor } from '../components/home/HomeCursor'
import { GraphicsShortcuts } from '../components/home/GraphicsShortcuts'
import { StoryHud } from '../components/home/StoryHud'

// Development only: ?cars=worst, one or empty swaps the garage's cars for test lists
// (lab/garageFixtures.ts). Production builds drop this, and the module with it.
const DataToggle = import.meta.env.DEV ? lazy(() => import('../lab/DataToggle')) : null

export function HomePage() {
  useTitle('')
  const setGarage = useStore((state) => state.setGarage)
  const cars = useLoad((signal) => api.cars(signal), [])
  const [params] = useSearchParams()
  const testCars = DataToggle ? params.get('cars') : null
  const garage = useStore((state) => state.garage)
  const raceEnabled = useStore(raceQuality) !== 'off'
  const carCount = garage?.length ?? 0
  const showRace = raceEnabled && (garage ? carCount > 0 : !cars.error)
  useScrollStory(carCount)
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-race', showRace)
    return () => { delete document.documentElement.dataset.race }
  }, [showRace])
  // The page snaps from section to section while it is on screen (styles/home/screens.css).
  useEffect(() => {
    document.documentElement.dataset.snap = ''
    return () => {
      delete document.documentElement.dataset.snap
    }
  }, [])
  useEffect(() => {
    if (testCars && testCars !== 'demo') return // the dev toggle has set the garage
    if (cars.data) setGarage(cars.data.cars)
  }, [cars.data, setGarage, testCars])

  return (
    <>
      <Hero />
      <WhoAreWe />
      <RigsToday />
      <Leaderboards retryCars={cars.error ? cars.reload : null} car={garage?.[raceLeader(3, carCount) ?? 0] ?? null} />
      <BookingSteps car={garage?.[raceLeader(4, carCount) ?? 0] ?? null} />
      <StoryHud />
      <GraphicsShortcuts />
      <HomeCursor />
      {DataToggle && testCars ? (
        <Suspense fallback={null}>
          <DataToggle />
        </Suspense>
      ) : null}
    </>
  )
}
