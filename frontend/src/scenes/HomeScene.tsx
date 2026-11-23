/**
 * Home: the garage. Every car from the cars table is parked in a row across the view;
 * scrolling the page slides the camera along the row on a spring (one car per section), and
 * the studio light follows the camera, so the car you are looking at is lit and its
 * neighbours fall into shadow. The cursor swings the camera and turns the car a little;
 * dragging sideways turns it fully, and it keeps the drag's momentum when you let go.
 *
 * The parts, one per file in scenes/garage:
 *   Stage          the light rig, the mirrored floor and the fog
 *   GarageCar      one parked car: a ProceduralCar, or a ModelCar from a .glb file
 *   Bay            a car's turntable, shadow, paint and roll-in
 *   CameraRig      the camera's travel along the row, driven by the scroll
 *   Turntable      the drag that turns the chosen car
 *   Pointer        the cursor's pull on the camera and the car
 *   controller.ts  the springs and tweens all of these drive (no React)
 */
import { useEffect, useMemo } from 'react'
import type { Car } from '../api'
import { useStore } from '../store'
import { CameraRig } from './garage/CameraRig'
import { GarageMotion } from './garage/controller'
import { GarageCar } from './garage/GarageCar'
import { Pointer } from './garage/Pointer'
import { Stage } from './garage/Stage'
import { Turntable } from './garage/Turntable'

function Garage({ cars }: { cars: Car[] }) {
  const garage = useMemo(() => new GarageMotion(), [])
  return (
    <>
      {cars.map((car, index) => (
        <GarageCar key={car.id} car={car} index={index} count={cars.length} garage={garage} />
      ))}
      <CameraRig cars={cars} garage={garage} />
      <Turntable garage={garage} />
      <Pointer garage={garage} count={cars.length} />
    </>
  )
}

export default function HomeScene() {
  const setSceneReady = useStore((state) => state.setSceneReady)
  const garage = useStore((state) => state.garage)

  useEffect(() => {
    if (!garage) return
    setSceneReady(true)
    return () => setSceneReady(false)
  }, [garage, setSceneReady])

  return (
    <>
      <Stage />
      {garage?.length ? <Garage cars={garage} /> : null}
    </>
  )
}
