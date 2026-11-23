import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { api } from './api'
import { useStore } from './store'
import { Footer, Header } from './components/Header'
import { RequireRole } from './components/bits'
import { StartLights } from './components/StartLights'
import { sceneFor } from './scenes/registry'
import { HomePage } from './pages/HomePage'
import { RigsPage } from './pages/RigsPage'
import { BookPage } from './pages/BookPage'
import { BookingsPage } from './pages/BookingsPage'
import { StaffPage } from './pages/StaffPage'
import { LeaderboardPage } from './pages/LeaderboardPage'
import { CreditsPage } from './pages/CreditsPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'

// three.js, React Three Fiber and drei load in their own chunk, only when a scene is needed.
const SceneCanvas = lazy(() => import('./scenes/SceneCanvas'))

function useSession() {
  const setUser = useStore((state) => state.setUser)
  useEffect(() => {
    const controller = new AbortController()
    api.me(controller.signal).then(
      (response) => setUser(response.user),
      () => {
        if (!controller.signal.aborted) setUser(null)
      },
    )
    return () => controller.abort()
  }, [setUser])
}

function useReducedMotionPreference() {
  const setReducedMotion = useStore((state) => state.setReducedMotion)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [setReducedMotion])
}

/** On navigation, start at the top and move focus to the new page for screen readers. */
function useRouteFocus(mainRef: RefObject<HTMLElement | null>) {
  const location = useLocation()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname, mainRef])
}

export default function App() {
  useSession()
  useReducedMotionPreference()
  const mainRef = useRef<HTMLElement>(null)
  useRouteFocus(mainRef)

  const location = useLocation()
  const sceneKey = sceneFor(location.pathname)
  const webgl = useStore((state) => state.webgl)
  const reducedMotion = useStore((state) => state.reducedMotion)
  const introSeen = useStore((state) => state.introSeen)
  const finishIntro = useStore((state) => state.finishIntro)

  const showIntro = location.pathname === '/' && !introSeen && !reducedMotion

  // The canvas mounts with the first scene route and then stays for the session. While
  // the start lights run it waits, so compiling shaders cannot stall the lights, but the
  // car and the studio light download in the background.
  const wantsCanvas = sceneKey !== null && !showIntro
  const [canvasMounted, setCanvasMounted] = useState(wantsCanvas)
  if (wantsCanvas && !canvasMounted) setCanvasMounted(true) // derived during render, no effect needed
  useEffect(() => {
    if (showIntro && webgl) void import('./scenes/preload').then((module) => module.preloadHomeScene())
  }, [showIntro, webgl])

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      {webgl && canvasMounted ? (
        <Suspense fallback={null}>
          <SceneCanvas sceneKey={sceneKey} />
        </Suspense>
      ) : null}
      {showIntro ? <StartLights onDone={finishIntro} /> : null}
      <main id="main" ref={mainRef} tabIndex={-1} data-scene={sceneKey ?? undefined}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/rigs" element={<RigsPage />} />
          <Route
            path="/book/:rigId"
            element={
              <RequireRole role="player">
                <BookPage />
              </RequireRole>
            }
          />
          <Route
            path="/bookings"
            element={
              <RequireRole role="player">
                <BookingsPage />
              </RequireRole>
            }
          />
          <Route
            path="/staff"
            element={
              <RequireRole role="staff">
                <StaffPage />
              </RequireRole>
            }
          />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/credits" element={<CreditsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
    </>
  )
}
