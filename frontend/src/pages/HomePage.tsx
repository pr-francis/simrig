/**
 * Home: a scroll story with one car per section: the hero, today's free rigs, a car's
 * leaderboards and how booking works. The 3D garage draws behind the page and its camera
 * moves to the next car as each section takes the screen (lib/story.ts). Each section is
 * its own component in components/home and loads its own data; this page loads the cars
 * the garage parks and starts the story.
 */
import { lazy, Suspense, useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../api'
import { useStore } from '../store'
import { useLoad, useTitle } from '../lib/hooks'
import { useScrollStory } from '../lib/story'
import { BookingSteps } from '../components/home/BookingSteps'
import { Hero } from '../components/home/Hero'
import { Leaderboards } from '../components/home/Leaderboards'
import { RigsToday } from '../components/home/RigsToday'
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
  useScrollStory(garage?.length ?? 0)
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
      <RigsToday />
      <Leaderboards car={garage?.[2] ?? null} />
      <BookingSteps car={garage?.[3] ?? null} />
      <StoryHud />
      {DataToggle && testCars ? (
        <Suspense fallback={null}>
          <DataToggle />
        </Suspense>
      ) : null}
    </>
  )
}
