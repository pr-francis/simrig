/**
 * Shared state for pages and the 3D canvas (Zustand).
 * Page-local data (a list being edited, a form) stays in the page's own state.
 */
import { create } from 'zustand'
import type { Car, User } from './api'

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

  /** the home hero is on screen, so the turntable should keep rendering */
  heroInView: boolean
  setHeroInView: (value: boolean) => void

  autoRotate: boolean
  setAutoRotate: (value: boolean) => void

  /** the cars in the home-page garage, in the order of the cars table */
  garage: Car[] | null
  setGarage: (cars: Car[]) => void
  /** the car the scroll story is showing, by id: the one of the section nearest the viewport */
  carId: number | null
  /** which story section that is, counted from the top of the page */
  storyIndex: number
  /** the story has moved to another section (set by the scroll listener in lib/story.ts) */
  setStory: (index: number) => void
  /** chosen swatch per car id, an index into the car's palette */
  paints: Record<number, number>
  setPaint: (carId: number, index: number) => void
  /** false for a model-file car with no paint material: its swatches are hidden */
  paintable: Record<number, boolean>
  setPaintable: (carId: number, value: boolean) => void

  /** a model car has been fitted and drawn, so its poster can fade out */
  modelsReady: Record<number, boolean>
  setModelReady: (carId: number) => void

  /** the scene has drawn its first frame with the car in it */
  sceneReady: boolean
  setSceneReady: (value: boolean) => void
}

export const useStore = create<AppState>()((set) => ({
  user: null,
  setUser: (user) => set({ user: user ?? false }),

  reducedMotion: prefersReducedMotion(),
  setReducedMotion: (reducedMotion) =>
    set((state) => ({
      reducedMotion,
      autoRotate: reducedMotion ? false : state.autoRotate,
    })),

  webgl: typeof document !== 'undefined' ? detectWebGL() : false,
  disableWebGL: () => set({ webgl: false }),

  heroInView: true,
  setHeroInView: (heroInView) => set({ heroInView }),

  // The car rests until the visitor drags it round: an idle page draws no frames.
  autoRotate: false,
  setAutoRotate: (autoRotate) => set({ autoRotate }),

  garage: null,
  setGarage: (cars) =>
    set((state) => {
      // One palette for the swatches and the 3D paint alike: lower case, each colour once,
      // three at most (a car's paint has three slots).
      const garage = cars.map((car) => ({
        ...car,
        palette: [...new Set(car.palette.map((hex) => hex.toLowerCase()))].slice(0, 3),
      }))
      return {
        garage,
        // The story shows the car of the section the page is at (the first, until it scrolls).
        carId: garage[Math.min(state.storyIndex, garage.length - 1)]?.id ?? null,
      }
    }),
  carId: null,
  storyIndex: 0,
  setStory: (index) =>
    set((state) => ({ storyIndex: index, carId: state.garage?.[Math.min(index, state.garage.length - 1)]?.id ?? state.carId })),
  paints: {},
  setPaint: (carId, index) => set((state) => ({ paints: { ...state.paints, [carId]: index } })),
  paintable: {},
  setPaintable: (carId, value) =>
    set((state) => (state.paintable[carId] === value ? state : { paintable: { ...state.paintable, [carId]: value } })),

  modelsReady: {},
  setModelReady: (carId) =>
    set((state) => (state.modelsReady[carId] ? state : { modelsReady: { ...state.modelsReady, [carId]: true } })),

  sceneReady: false,
  setSceneReady: (sceneReady) => set({ sceneReady }),
}))
