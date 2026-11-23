/** Where the camera stands for a car: far enough to keep it whole at the canvas's aspect ratio. */
import type { Car } from '../../api'
import { DESIGNS, designFor } from '../cars/designs'

const BASE_DISTANCE = 13.6

/** Camera distance that keeps a car in frame at this aspect ratio. */
export function cameraDistance(width: number, height: number): number {
  const aspect = width / height
  return aspect >= 1.2 ? BASE_DISTANCE : BASE_DISTANCE * Math.min(2.2, 1.3 / aspect)
}

/** Longer cars sit a little further from the camera; the camera looks at mid-height. */
export function frameFor(car: Car) {
  const design = DESIGNS[designFor(car.class)]
  return {
    scale: Math.min(1.2, Math.max(0.96, design.size.length / 4.7)),
    lookY: design.size.height * 0.44,
  }
}
