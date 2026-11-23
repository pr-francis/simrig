/**
 * Home: a scroll story. A welcome section (its own picture, no car), then one car per section:
 * who we are, today's free rigs, a car's leaderboards and how booking works. The 3D garage draws behind
 * the page and its camera moves to the next car as each section takes the screen
 * (lib/story.ts). Each section is its own component in components/home and loads its own
 * data; this page loads the cars the garage parks and starts the story.
 */
import { lazy, Suspense, useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../api'
import { useStore } from '../store'
import { useLoad, useTitle } from '../lib/hooks'
import { useScrollStory } from '../lib/story'
import { BookingSteps } from '../components/home/BookingSteps'
import { Hero } from '../components/home/Hero'
import { WhoAreWe } from '../components/home/WhoAreWe'
import { Leaderboards } from '../components/home/Leaderboards'
import { RigsToday } from '../components/home/RigsToday'
import { HomeCursor } from '../components/home/HomeCursor'
import { StoryHud } from '../components/home/StoryHud'

// Which car (an index into the garage) each section has: the welcome section has none, then
// each section takes the next car in the garage, so every car gets its turn. The leaderboards
// section has the third, the BMW, the car with most of the seeded laps.
const STORY_CARS: readonly (number | null)[] = [null, 0, 1, 2, 3]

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
  useScrollStory(STORY_CARS, garage?.length ?? 0)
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
      <div className="garage-frame" aria-hidden="true" />
      <Hero />
      <WhoAreWe />
      <RigsToday />
      <Leaderboards car={garage?.[STORY_CARS[3] ?? 0] ?? null} />
      <BookingSteps car={garage?.[STORY_CARS[4] ?? 0] ?? null} />
      <StoryHud />
      <HomeCursor />
      {DataToggle && testCars ? (
        <Suspense fallback={null}>
          <DataToggle />
        </Suspense>
      ) : null}
    </>
  )
}
