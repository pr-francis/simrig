/**
 * Shared state for pages and the 3D canvas (Zustand).
 * Page-local data (a list being edited, a form) stays in the page's own state.
 */
import { create } from 'zustand'
import type { User } from './api'

const INTRO_KEY = 'simrig:intro-seen'

function readSession(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeSession(key: string): void {
  try {
    window.sessionStorage.setItem(key, '1')
  } catch {
    /* storage can be unavailable (private mode, embedded views); the intro just replays */
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    // Hand the probe context back at once; browsers cap how many can be alive.
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}

interface AppState {
  /** null until /api/me answers, then the user or false when logged out */
  user: User | null | false
  setUser: (user: User | null) => void

  reducedMotion: boolean
  setReducedMotion: (value: boolean) => void

  /** false when WebGL is missing or the 3D scene failed; pages show the poster instead */
  webgl: boolean
  disableWebGL: () => void

  introSeen: boolean
  finishIntro: () => void

  /** the home hero is on screen, so the turntable should keep rendering */
  heroInView: boolean
  setHeroInView: (value: boolean) => void

  autoRotate: boolean
  setAutoRotate: (value: boolean) => void

  /** car paint from cars.palette, as a hex colour; null until a swatch is chosen */
  paint: string | null
  setPaint: (hex: string | null) => void

  /** the scene has drawn its first frame with the car in it */
  sceneReady: boolean
  setSceneReady: (value: boolean) => void
}

export const useStore = create<AppState>()((set) => ({
  user: null,
  setUser: (user) => set({ user: user ?? false }),

  reducedMotion: prefersReducedMotion(),
  setReducedMotion: (reducedMotion) =>
    set((state) => ({ reducedMotion, autoRotate: reducedMotion ? false : state.autoRotate })),

  webgl: typeof document !== 'undefined' ? detectWebGL() : false,
  disableWebGL: () => set({ webgl: false }),

  introSeen: readSession(INTRO_KEY),
  finishIntro: () => {
    writeSession(INTRO_KEY)
    set({ introSeen: true })
  },

  heroInView: true,
  setHeroInView: (heroInView) => set({ heroInView }),

  autoRotate: !prefersReducedMotion(),
  setAutoRotate: (autoRotate) => set({ autoRotate }),

  paint: null,
  setPaint: (paint) => set({ paint }),

  sceneReady: false,
  setSceneReady: (sceneReady) => set({ sceneReady }),
}))
