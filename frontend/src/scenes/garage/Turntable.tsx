/**
 * Sideways drags turn the chosen car: it tracks the pointer 1:1 while the pointer is down,
 * then keeps the flick's spin and slows to a stop. A click is not a drag: it spins the car
 * once. A second finger does not take over, and under reduced motion a release just stops.
 */
import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useStore } from '../../store'
import type { GarageMotion } from './controller'
import { frameTime } from './motion'

export function Turntable({ garage }: { garage: GarageMotion }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => {
    const element = gl.domElement
    let pointer = -1
    let startX = 0
    let lastX = 0
    let moved = false
    let samples: { x: number; t: number }[] = []
    const perPixel = () => 2.6 / Math.max(320, element.clientHeight)

    function down(event: PointerEvent) {
      if (pointer !== -1) return // a second finger does not take over the drag
      if (event.pointerType === 'mouse' && event.button !== 0) return
      pointer = event.pointerId
      startX = event.clientX
      lastX = event.clientX
      moved = false
      samples = [{ x: event.clientX, t: event.timeStamp }]
    }

    function move(event: PointerEvent) {
      if (event.pointerId !== pointer) return
      const id = useStore.getState().carId
      if (id === null) return
      if (!moved) {
        // A tap is not a drag: wait for a few pixels of travel.
        if (Math.abs(event.clientX - startX) < 4) return
        moved = true
        garage.grab()
        element.setPointerCapture(pointer)
        element.dataset.dragging = 'true'
        useStore.getState().setAutoRotate(false)
        lastX = event.clientX
      }
      garage.turn(id, (event.clientX - lastX) * perPixel())
      lastX = event.clientX
      samples.push({ x: event.clientX, t: event.timeStamp })
      while (samples.length > 2 && event.timeStamp - samples[0].t > 90) samples.shift()
      invalidate()
    }

    function up(event: PointerEvent, cancelled = false) {
      if (event.pointerId !== pointer) return
      pointer = -1
      if (!moved) {
        // A click spins the car one way or the other, by which side of the screen it was on.
        if (!cancelled && !useStore.getState().reducedMotion) {
          garage.kick(event.clientX > window.innerWidth * 0.6 ? -11 : 11)
          invalidate()
        }
        return
      }
      let spin = 0
      if (!cancelled && !useStore.getState().reducedMotion && samples.length > 1) {
        const first = samples[0]
        const last = samples[samples.length - 1]
        // A drag that stopped before the release has no flick left in it.
        if (event.timeStamp - last.t < 80) spin = ((last.x - first.x) / Math.max(16, last.t - first.t)) * 1000 * perPixel()
      }
      garage.release(spin)
      delete element.dataset.dragging
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId)
      invalidate()
    }
    const cancel = (event: PointerEvent) => up(event, true)

    element.addEventListener('pointerdown', down)
    element.addEventListener('pointermove', move)
    element.addEventListener('pointerup', up)
    element.addEventListener('pointercancel', cancel)
    return () => {
      element.removeEventListener('pointerdown', down)
      element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up)
      element.removeEventListener('pointercancel', cancel)
    }
  }, [gl, garage, invalidate])

  useFrame((_, delta) => {
    const { carId, autoRotate, heroInView, reducedMotion } = useStore.getState()
    if (carId === null) return
    if (garage.stepTurntable(carId, frameTime(delta), autoRotate && heroInView && !reducedMotion)) invalidate()
  })

  return null
}
