/** Where the camera stands for a car: far enough to keep it whole at the canvas's aspect ratio. */
import type { Car } from '../../api'
import { DESIGNS, designFor } from '../cars/designs'
import { parseModelPath } from '../cars/gltf'

const BASE_DISTANCE = 13.6

/** Camera distance that keeps a car in frame at this aspect ratio. */
export function cameraDistance(width: number, height: number): number {
  const aspect = width / height
  return aspect >= 1.2 ? BASE_DISTANCE : BASE_DISTANCE * Math.min(1.7, 1.3 / aspect)
}

/** Fit a sphere around the turning car inside the shorter side of the desktop frame. */
export function fitCameraDistance(radius: number, viewportHeight: number, frameSize: number, fov: number) {
  const focalLength = viewportHeight / (2 * Math.tan((fov * Math.PI) / 360))
  const halfFrame = frameSize * 0.46 // leave a little room around the car
  return radius * Math.hypot(1, focalLength / halfFrame)
}

/** Pack enough space for a car at any turntable angle, looking near its mid-height. */
export function frameFor(car: Car) {
  const { width, length, height } = DESIGNS[designFor(car.class)].size
  const modelLength = car.model_path ? parseModelPath(car.model_path).options.length : length
  return {
    scale: Math.min(1.2, Math.max(0.96, length / 4.7)),
    lookY: height * 0.44,
    radius: Math.hypot(width / 2, Math.max(length, modelLength) / 2, height * 0.6),
  }
}
