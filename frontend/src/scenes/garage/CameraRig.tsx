/** Pans the camera along the row on a spring and keeps the chosen car framed beside the hero text. */
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { Vector3 } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Car } from '../../api'
import { useStore } from '../../store'
import { aimCamera, type GarageMotion } from './controller'
import { cameraDistance, frameFor } from './framing'
import { frameTime } from './motion'

export function CameraRig({ cars, garage }: { cars: Car[]; garage: GarageMotion }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const carId = useStore((s) => s.carId)
  const reducedMotion = useStore((s) => s.reducedMotion)
  const index = Math.max(0, cars.findIndex((car) => car.id === carId))
  const frames = useMemo(() => cars.map(frameFor), [cars])
  const scratch = useMemo(() => new Vector3(), [])

  useEffect(() => {
    garage.aim(index, reducedMotion)
    invalidate()
  }, [garage, index, reducedMotion, invalidate])

  useLayoutEffect(() => {
    // Render an offset window so the car sits right of the headline on wide screens
    // and above it on narrow ones.
    const wide = size.width >= 900
    const offsetX = wide ? -size.width * 0.2 : 0
    const offsetY = wide ? size.height * 0.11 : size.height * 0.26
    camera.setViewOffset(size.width, size.height, offsetX, offsetY, size.width, size.height)
    camera.updateProjectionMatrix()
    invalidate()
    return () => camera.clearViewOffset()
  }, [camera, size, invalidate])

  useFrame((_, delta) => {
    if (!frames.length) return
    const moving = garage.stepPan(frameTime(delta))
    const at = Math.min(cars.length - 1, Math.max(0, garage.pan.value))
    const i = Math.floor(at)
    const f = at - i
    const a = frames[i]
    const b = frames[Math.min(cars.length - 1, i + 1)]
    const distance = cameraDistance(size.width, size.height) * (a.scale + (b.scale - a.scale) * f)
    aimCamera(camera, garage.pan.value, cars.length, a.lookY + (b.lookY - a.lookY) * f, distance, scratch)
    if (moving) invalidate()
  })
  return null
}
