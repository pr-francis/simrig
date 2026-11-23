/** Shared facts about the home-page car, kept apart from the component for fast refresh. */
import { useGLTF } from '@react-three/drei'

export const CAR_URL = '/models/car.glb'
/** The body colour the palette swatches repaint. */
export const PAINT_MATERIAL = 'Paint 1 Carmine'

/** Start downloading the car before the scene mounts (e.g. while the start lights run). */
export function preloadCar() {
  useGLTF.preload(CAR_URL, false, true)
}
