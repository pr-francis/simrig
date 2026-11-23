/**
 * One parked car: its turntable, its contact shadow, and the light, paint and roll-in
 * tweens of its CarMotion. The same for a procedural car and a model file.
 */
import { useEffect, useMemo, useRef } from 'react'
import type { Group, Mesh, MeshBasicMaterial } from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import type { Car } from '../../api'
import { cssVar } from '../../lib/cssVar'
import { useStore } from '../../store'
import { DESIGNS, designFor } from '../cars/designs'
import { paintColours } from '../cars/palette'
import { bay, type CarMotion, type GarageMotion } from './controller'

const SHADOW = '#050608' // --color-pit
const RING_WIDTH = 0.04 // metres: a thin line of light on the floor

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

  // A model that finishes loading while its section is on screen rolls into the bay. Scrolling
  // to a car never does: the camera already travels to it along the row.
  useEffect(() => {
    if (arrive && useStore.getState().carId === car.id && !useStore.getState().reducedMotion) {
      motion.rollIn()
      invalidate()
    }
  }, [arrive, car.id, motion, invalidate])

  const turntable = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  const ringColour = useMemo(() => cssVar('--color-lights', '#ff2b1c'), [])
  const ringRadius = design.size.length * 0.54
  const position = useMemo(() => bay(index, count), [index, count])
  useFrame(({ scene }) => {
    const group = turntable.current
    if (!group) return
    const away = Math.abs(index - garage.pan.value)
    // Only the car the camera is on, and the one it is travelling to or from, are drawn: a
    // parked car at rest beside the camera would sit behind the page's words.
    group.visible = away < 0.97
    // The car turns a little towards the cursor, most while the camera is on it.
    const attention = 1 - Math.min(1, away)
    // A ring of light closes round the car as the camera arrives, and opens as it leaves.
    const light = ring.current
    if (light) {
      light.visible = attention > 0.02
      light.scale.setScalar(1.12 - 0.12 * attention)
      ;(light.material as MeshBasicMaterial).opacity = attention * attention * attention * 0.8
    }
    group.rotation.y = garage.yaw(car.id) + garage.lookX.value * 0.5 * attention
    // The body leans like a car on its springs: it dives as the camera pulls away to the next
    // car and rolls a little towards the cursor.
    motion.lean(
      Math.max(-0.04, Math.min(0.04, -garage.pan.velocity * 0.012)) * attention,
      garage.lookX.value * 0.012 * attention,
    )
    if (motion.update(away, scene.environment)) invalidate()
  })

  return (
    <group position={position}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.012, 0]} visible={false}>
        <ringGeometry args={[ringRadius, ringRadius + RING_WIDTH, 96]} />
        <meshBasicMaterial color={ringColour} transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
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
