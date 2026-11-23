/**
 * The cursor plays with the car. Moving it over the page:
 *   - eases the garage's look position, which swings the camera and turns the car towards
 *     the cursor (CameraRig and Bay read it each frame);
 *   - carries a warm light round the car, so the paint's highlights and the glass glint
 *     follow it.
 * It listens on the window, so it works over the page's text too, and ignores touch, where
 * a drag turns the car instead (Turntable). Under reduced motion it does nothing.
 */
import { useEffect, useMemo, useRef } from 'react'
import { Vector3, type PointLight } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { useStore } from '../../store'
import { bay, type GarageMotion } from './controller'

const LIGHT_COLOUR = '#ffd9bf'
const LIGHT_RESTING = 0.45 // share of full strength while the cursor is still or away

export function Pointer({ garage, count }: { garage: GarageMotion; count: number }) {
  const invalidate = useThree((s) => s.invalidate)
  const camera = useThree((s) => s.camera)
  const light = useRef<PointLight>(null)
  const scratch = useMemo(() => ({ focus: new Vector3(), right: new Vector3(), up: new Vector3(), back: new Vector3() }), [])

  useEffect(() => {
    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || useStore.getState().reducedMotion) return
      garage.lookX.target = (event.clientX / window.innerWidth) * 2 - 1
      garage.lookY.target = (event.clientY / window.innerHeight) * 2 - 1
      invalidate()
    }
    function leave() {
      garage.lookX.target = 0
      garage.lookY.target = 0
      invalidate()
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [garage, invalidate])

  // The light hangs in front of the car the camera is on, above the cursor's side of it.
  useFrame(() => {
    const lamp = light.current
    if (!lamp) return
    const { focus, right, up, back } = scratch
    bay(garage.pan.value, count, focus)
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    back.setFromMatrixColumn(camera.matrixWorld, 2)
    const x = garage.lookX.value
    const y = garage.lookY.value
    lamp.position.copy(focus).addScaledVector(right, x * 6).addScaledVector(up, 2.6 - y * 3).addScaledVector(back, 3.5)
    lamp.intensity = 70 * (LIGHT_RESTING + (1 - LIGHT_RESTING) * Math.min(1, Math.hypot(x, y)))
  })

  return <pointLight ref={light} color={LIGHT_COLOUR} intensity={70 * LIGHT_RESTING} distance={22} decay={2} />
}
