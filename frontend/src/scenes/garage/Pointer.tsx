/**
 * Moving the cursor eases the garage's look position, which swings the camera and turns
 * the car under the stationary studio lights (CameraRig and Bay read it each frame).
 * It listens on the window, so it works over the page's text too, and ignores touch, where
 * a drag turns the car instead (Turntable). Under reduced motion it does nothing.
 */
import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useStore } from '../../store'
import type { GarageMotion } from './controller'

export function Pointer({ garage }: { garage: GarageMotion }) {
  const invalidate = useThree((s) => s.invalidate)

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

  return null
}
