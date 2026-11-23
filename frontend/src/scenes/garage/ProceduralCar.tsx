/** A car built in code from its class's design, already in the paint chosen earlier. */
import { useMemo } from 'react'
import { useStore } from '../../store'
import { buildCar } from '../cars/design'
import { DESIGNS, designFor } from '../cars/designs'
import { paintColours } from '../cars/palette'
import { Bay, type BayProps } from './Bay'
import { CarMotion } from './controller'

const STEER = 0.2 // front wheels turned a little, the way a car is parked in a showroom

export function ProceduralCar(props: BayProps) {
  const { car } = props
  const design = DESIGNS[designFor(car.class)]
  const palette = car.palette.length ? car.palette : design.palette
  const motion = useMemo(
    () => new CarMotion(buildCar(design, paintColours(palette, useStore.getState().paints[car.id] ?? 0), { steer: STEER })),
    [design, palette, car.id],
  )
  return <Bay {...props} motion={motion} palette={palette} />
}
