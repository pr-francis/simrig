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
  /** the car the garage shows, by id */
  carId: number | null
  selectCar: (id: number) => void
  /** chosen swatch per car id, an index into the car's palette */
  paints: Record<number, number>
  setPaint: (carId: number, index: number) => void
  /** false for a model-file car with no paint material: its swatches are hidden */
  paintable: Record<number, boolean>
  setPaintable: (carId: number, value: boolean) => void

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
        // Start on the GT car: the most familiar shape in the row.
        carId:
          state.carId !== null && garage.some((car) => car.id === state.carId)
            ? state.carId
            : ((garage.find((car) => car.class === 'GT') ?? garage[0])?.id ?? null),
      }
    }),
  carId: null,
  selectCar: (carId) => set({ carId }),
  paints: {},
  setPaint: (carId, index) => set((state) => ({ paints: { ...state.paints, [carId]: index } })),
  paintable: {},
  setPaintable: (carId, value) =>
    set((state) => (state.paintable[carId] === value ? state : { paintable: { ...state.paintable, [carId]: value } })),

  sceneReady: false,
  setSceneReady: (sceneReady) => set({ sceneReady }),
}))
