/**
 * One parked car: its turntable, its contact shadow, and the light, paint and roll-in
 * tweens of its CarMotion. The same for a procedural car and a model file.
 */
import { useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import type { Car } from '../../api'
import { useStore } from '../../store'
import { DESIGNS, designFor } from '../cars/designs'
import { paintColours } from '../cars/palette'
import { bay, type CarMotion, type GarageMotion } from './controller'

const SHADOW = '#050608' // --color-pit

export interface BayProps {
  car: Car
  index: number
  count: number
  garage: GarageMotion
}

interface Props extends BayProps {
  motion: CarMotion
  /** the colours the swatches choose between; empty when the car keeps its own paint */
  palette: readonly string[]
  /** roll in when it first appears: a model file that finished loading after the garage drew */
  arrive?: boolean
}

export function Bay({ car, index, count, garage, motion, palette, arrive = false }: Props) {
  const design = DESIGNS[designFor(car.class)]
  const paintIndex = useStore((s) => s.paints[car.id] ?? 0)
  const selected = useStore((s) => s.carId === car.id)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => () => motion.car.dispose(), [motion])

  // A swatch repaints the car. The first run is skipped: the car was built in its paint.
  const firstPaint = useRef(true)
  useEffect(() => {
    if (firstPaint.current) {
      firstPaint.current = false
      return
    }
    if (!palette.length) return
    motion.repaint(paintColours(palette, paintIndex), useStore.getState().reducedMotion)
    invalidate()
  }, [paintIndex, palette, motion, invalidate])

  // Rolling into the bay when chosen. Not on the first load, where the poster hands over
  // to a car that is already parked, unless the car is a model that arrives after it.
  const wasSelected = useRef(arrive ? false : selected)
  useEffect(() => {
    if (selected && !wasSelected.current && !useStore.getState().reducedMotion) {
      motion.rollIn()
      invalidate()
    }
    wasSelected.current = selected
  }, [selected, motion, invalidate])

  const turntable = useRef<Group>(null)
  const position = useMemo(() => bay(index, count), [index, count])
  useFrame(({ scene }) => {
    const group = turntable.current
    if (!group) return
    const away = Math.abs(index - garage.pan.value)
    group.visible = away < 1.6 // cars well off screen are not drawn
    group.rotation.y = garage.yaw(car.id)
    if (motion.update(away, scene.environment)) invalidate()
  })

  return (
    <group position={position}>
      <group ref={turntable}>
        <primitive object={motion.car.root} />
        <ContactShadows
          frames={1}
          position={[0, 0.001, 0]}
          scale={[design.size.width + 2.4, design.size.length + 2.4]}
          blur={2.4}
          far={1.6}
          opacity={0.85}
          resolution={512}
          color={SHADOW}
        />
      </group>
    </group>
  )
}
