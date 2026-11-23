/**
 * Slides the camera along the row of cars as the page scrolls (lib/story.ts says how far),
 * swings it a little with the cursor, and keeps the car framed beside the page's text.
 */
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { Vector3 } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Car } from '../../api'
import { story, subscribeStory } from '../../lib/story'
import { useStore } from '../../store'
import { aimCamera, type GarageMotion } from './controller'
import { cameraDistance, frameFor } from './framing'
import { frameTime } from './motion'

export function CameraRig({ cars, garage }: { cars: Car[]; garage: GarageMotion }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const frames = useMemo(() => cars.map(frameFor), [cars])
  const scratch = useMemo(() => new Vector3(), [])

  // A scroll draws a frame, so the canvas can sit idle between scrolls.
  useEffect(() => subscribeStory(invalidate), [invalidate])

  useLayoutEffect(() => {
    // Render an offset window so the car sits right of the page's text on wide screens
    // and above it on narrow ones.
    const wide = size.width >= 1024
    const offsetX = wide ? -size.width * 0.2 : 0
    const offsetY = wide ? size.height * 0.04 : size.height * 0.26
    camera.setViewOffset(size.width, size.height, offsetX, offsetY, size.width, size.height)
    camera.updateProjectionMatrix()
    invalidate()
    return () => camera.clearViewOffset()
  }, [camera, size, invalidate])

  useFrame((_, delta) => {
    if (!frames.length) return
    const reduced = useStore.getState().reducedMotion
    const last = cars.length - 1
    // Under reduced motion the camera cuts to the nearest car instead of travelling. On the
    // welcome section (-1) it stands one bay before the first car, where no car is drawn.
    garage.aim(Math.min(last, Math.max(-1, reduced ? Math.round(story.progress) : story.progress)), reduced)
    const dt = frameTime(delta)
    const moving = garage.stepPan(dt)
    const looking = garage.stepLook(dt)
    const at = Math.min(last, Math.max(0, garage.pan.value))
    const i = Math.floor(at)
    const f = at - i
    const a = frames[i]
    const b = frames[Math.min(last, i + 1)]
    const distance = cameraDistance(size.width, size.height) * (a.scale + (b.scale - a.scale) * f)
    aimCamera(camera, garage.pan.value, cars.length, a.lookY + (b.lookY - a.lookY) * f, distance, scratch, garage.lookX.value, garage.lookY.value)
    if (moving || looking) invalidate()
  })
  return null
}
