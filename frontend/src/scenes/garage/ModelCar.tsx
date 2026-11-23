/**
 * A car from a model file: the cars table's model_path, a .glb or .gltf under
 * frontend/public/models, with options after a # (see cars/gltf.ts). Each model loads on its
 * own and prints one [SimRig garage] line to the console saying how it was fitted. A file
 * that fails to load costs only its own bay, which falls back to its class's built-in car.
 */
import { Component, useEffect, useMemo, type ReactNode } from 'react'
import { useGLTF } from '@react-three/drei'
import { log } from '../../lib/log'
import { useStore } from '../../store'
import { adaptGltf, parseModelPath } from '../cars/gltf'
import { paintColours } from '../cars/palette'
import { Bay, type BayProps } from './Bay'
import { CarMotion } from './controller'

// Draco-compressed models decode with these local files (frontend/public/draco), never a CDN.
const DRACO_PATH = '/draco/'

export function ModelCar(props: BayProps & { path: string }) {
  const { car } = props
  const { url, options } = useMemo(() => parseModelPath(props.path), [props.path])
  const gltf = useGLTF(url, DRACO_PATH, true)
  const setPaintable = useStore((s) => s.setPaintable)
  const setModelReady = useStore((s) => s.setModelReady)
  const adapted = useMemo(() => {
    const chosen = useStore.getState().paints[car.id] ?? 0
    // A model takes only its own palette: with none, it keeps the paint it was made in.
    const initial = car.palette.length ? paintColours(car.palette, chosen).primary : null
    return adaptGltf(gltf.scene, options, initial)
  }, [gltf, options, car.palette, car.id])
  const motion = useMemo(() => new CarMotion(adapted.car), [adapted])

  useEffect(() => {
    log.info('garage', `${car.name} from ${url}\n  ${adapted.report}`)
    setPaintable(car.id, adapted.paintable)
    setModelReady(car.id)
  }, [adapted, car.id, car.name, url, setPaintable, setModelReady])

  return <Bay {...props} motion={motion} palette={adapted.paintable ? car.palette : []} arrive />
}

interface BoundaryProps {
  name: string
  path: string
  fallback: ReactNode
  children: ReactNode
}

/** Catches a model that fails to load or fit, and shows the fallback in its bay instead. */
export class ModelBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    log.warn(
      'garage',
      `the model for ${this.props.name} (${this.props.path}) did not load, so its bay shows the built-in car.\n` +
        '  Check that the file is in frontend/public/models, that model_path starts with /models/, and that it is ' +
        'a .glb or .gltf. Draco and meshopt compression load; KTX2 (Basis) textures do not.',
      error,
    )
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
