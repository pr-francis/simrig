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

  /** cars in the home-page race, in the order of the cars table */
  garage: Car[] | null
  setGarage: (cars: Car[]) => void
  /** the leading car for the current section, by id */
  carId: number | null
  /** which story section is nearest the viewport, counted from the top of the page */
  storyIndex: number
  /** the leading car as an index into the lineup; null with no cars */
  storyCar: number | null
  /** the story has moved to another section (set by the scroll listener in lib/story.ts) */
  setStory: (section: number, car: number | null) => void
  /** a car took the lead without the story moving (the visitor pressed it) */
  setLeader: (car: number) => void
  /** chosen swatch per car id, an index into the car's palette */
  paints: Record<number, number>
  setPaint: (carId: number, index: number) => void
  /** false for a model-file car with no paint material: its swatches are hidden */
  paintable: Record<number, boolean>
  setPaintable: (carId: number, value: boolean) => void

}

export const useStore = create<AppState>()((set) => ({
  user: null,
  setUser: (user) => set({ user: user ?? false }),

  reducedMotion: prefersReducedMotion(),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),

  webgl: typeof document !== 'undefined' ? detectWebGL() : false,
  disableWebGL: () => set({ webgl: false }),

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
        carId: state.storyCar === null ? null : (garage[state.storyCar]?.id ?? null),
      }
    }),
  carId: null,
  storyIndex: 0,
  storyCar: null,
  setStory: (storyIndex, storyCar) =>
    set((state) => ({
      storyIndex,
      storyCar,
      carId: storyCar === null ? null : (state.garage?.[storyCar]?.id ?? null),
    })),
  setLeader: (storyCar) =>
    set((state) => ({ storyCar, carId: state.garage?.[storyCar]?.id ?? null })),
  paints: {},
  setPaint: (carId, index) => set((state) => ({ paints: { ...state.paints, [carId]: index } })),
  paintable: {},
  setPaintable: (carId, value) =>
    set((state) => (state.paintable[carId] === value ? state : { paintable: { ...state.paintable, [carId]: value } })),
}))
