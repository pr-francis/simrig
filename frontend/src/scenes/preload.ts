/** Fetch and decode the home scene's assets early, e.g. while the start lights run. */
import { useEnvironment } from '@react-three/drei'
import { preloadCar } from './models/CarModel'

export const STUDIO_HDR = '/env/studio.hdr'

export function preloadHomeScene() {
  preloadCar()
  useEnvironment.preload({ files: STUDIO_HDR })
}
