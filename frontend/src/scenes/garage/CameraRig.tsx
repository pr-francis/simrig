/**
 * Slides the camera along the row of cars as the page scrolls (lib/story.ts says how far),
 * swings it a little with the cursor, and keeps the car framed beside the page's text.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Fog, PerspectiveCamera, Vector3 } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import type { Car } from '../../api'
import { story, subscribeStory } from '../../lib/story'
import { useStore } from '../../store'
import { aimCamera, type GarageMotion } from './controller'
import { cameraDistance, fitCameraDistance, frameFor } from './framing'
import { frameTime } from './motion'

export function CameraRig({ cars, garage }: { cars: Car[]; garage: GarageMotion }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const frames = useMemo(() => cars.map(frameFor), [cars])
  const scratch = useMemo(() => new Vector3(), [])
  const frameSize = useRef(0)

  // A scroll draws a frame, so the canvas can sit idle between scrolls.
  useEffect(() => subscribeStory(invalidate), [invalidate])

  useLayoutEffect(() => {
    const frame = document.querySelector('.garage-frame')
    function fit() {
      const rect = frame?.getBoundingClientRect()
      const { width, height, left, top } = size
      const wide = rect && rect.width > 0 && rect.height > 0
      frameSize.current = wide ? Math.min(rect.width, rect.height) : 0
      const offsetX = wide ? width / 2 - (rect.left - left + rect.width / 2) : 0
      const offsetY = wide ? height / 2 - (rect.top - top + rect.height / 2) : height * 0.26
      camera.setViewOffset(width, height, offsetX, offsetY, width, height)
      invalidate()
    }
    fit()
    const observer = new ResizeObserver(fit)
    if (frame) observer.observe(frame)
    return () => {
      observer.disconnect()
      camera.clearViewOffset()
    }
  }, [camera, size, invalidate])

  useFrame(({ scene }, delta) => {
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
    const base = cameraDistance(size.width, size.height) * (a.scale + (b.scale - a.scale) * f)
    const radius = a.radius + (b.radius - a.radius) * f
    const distance = frameSize.current && camera instanceof PerspectiveCamera
      ? Math.max(base, fitCameraDistance(radius, size.height, frameSize.current, camera.fov))
      : base
    if (scene.fog instanceof Fog) {
      scene.fog.near = distance + 4
      scene.fog.far = distance + 19
    }
    aimCamera(camera, garage.pan.value, cars.length, a.lookY + (b.lookY - a.lookY) * f, distance, scratch, garage.lookX.value, garage.lookY.value)
    if (moving || looking) invalidate()
    // The bays read the new pan position in this same frame, including when reduced motion jumps.
  }, -1)
  return null
}
