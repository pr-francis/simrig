/** A parked car: from its model file when the cars table names one, else built in code. */
import { Suspense } from 'react'
import type { BayProps } from './Bay'
import { ModelBoundary, ModelCar } from './ModelCar'
import { ProceduralCar } from './ProceduralCar'

export function GarageCar(props: BayProps) {
  const path = props.car.model_path
  if (!path) return <ProceduralCar {...props} />
  return (
    <ModelBoundary name={props.car.name} path={path} fallback={<ProceduralCar {...props} />}>
      {/* The bay stays empty while the file loads; the car rolls in when it is ready. */}
      <Suspense fallback={null}>
        <ModelCar {...props} path={path} />
      </Suspense>
    </ModelBoundary>
  )
}
