import { Component, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Box3, MathUtils } from 'three'
import type { Texture, Vector4 } from 'three'
import type { Car } from '../../api'
import { log } from '../../lib/log'
import { useStore } from '../../store'
import { buildCar, type BuiltCar } from '../cars/design'
import { DESIGNS, designFor } from '../cars/designs'
import { adaptGltf, parseModelPath } from '../cars/gltf'
import { paintColours } from '../cars/palette'
import { carView } from './carView'
import { makeRimBlur } from './rimBlur'

export interface RaceDrive { speed: number; shutter: number; lamp: number; axles: Vector4; bounds: RefObject<Box3 | null> }

function Body({ car, built, palette, drive }: { car: Car; built: BuiltCar; palette: readonly string[]; drive: RaceDrive }) {
  const paint = useStore((state) => state.paints[car.id] ?? 0)
  const invalidate = useThree((state) => state.invalidate)
  const environment = useRef<Texture | null>(null)
  const cached = useStore((state) => state.quality !== 'full')
  const gl = useThree((state) => state.gl)
  const scene = useThree((state) => state.scene)
  // Measure before mounting. From here on only the parent moves along the road.
  const bounds = useMemo(() => new Box3().setFromObject(built.root), [built])
  useImperativeHandle(drive.bounds, () => bounds, [bounds])
  const view = useMemo(() => cached ? carView(bounds, scene, gl, built.wheels) : null, [bounds, cached, scene, gl, built])
  const dirty = useRef(true)
  useLayoutEffect(() => {
    environment.current = null
    dirty.current = true
    invalidate()
    return () => view?.dispose()
  }, [built, view, invalidate])

  useLayoutEffect(() => {
    // The ground shader uses the measured tire contact locations in car space.
    for (const { pivot } of built.wheels) {
      const { x, z } = pivot.position
      if (x >= 0) continue
      const slot = z < 0 ? 0 : 2
      drive.axles.setComponent(slot, -x).setComponent(slot + 1, z)
    }
  }, [built, drive])

  const rims = useMemo(() => cached ? [] : built.wheels.map((wheel) => wheel.rim ? makeRimBlur(wheel.rim) : null), [built, cached])
  useEffect(() => {
    built.wheels.forEach((wheel, index) => {
      const rim = rims[index]
      if (rim) wheel.pivot.add(rim)
    })
    return () => {
      for (const rim of rims) {
        if (!rim) continue
        rim.removeFromParent()
        rim.geometry.dispose()
        rim.material.dispose()
      }
      built.dispose()
    }
  }, [built, rims])
  useLayoutEffect(() => {
    if (palette.length) {
      const colours = paintColours(palette, paint)
      built.materials.colours.primary.set(colours.primary)
      built.materials.colours.secondary.set(colours.secondary)
      built.materials.colours.accent.set(colours.accent)
      dirty.current = true
      invalidate()
    }
  }, [built, invalidate, paint, palette])

  useFrame((_, delta) => {
    // Some imported materials carry their own environment. Give all of them the race lighting.
    if (scene.environment !== environment.current) {
      built.materials.setEnvironment(scene.environment)
      environment.current = scene.environment
      dirty.current = true
    }
    const distance = drive.speed * Math.min(delta, 0.05)
    const exposureDistance = drive.speed * drive.shutter
    if (view) {
      view.rims?.advance(distance, exposureDistance, drive.lamp)
      if (dirty.current) {
        view.draw(built.root)
        dirty.current = false
      }
      return
    }
    built.wheels.forEach((wheel, index) => {
      const angle = MathUtils.euclideanModulo(wheel.spin.rotation.x + distance / wheel.radius, 2 * Math.PI)
      wheel.spin.rotation.set(angle, 0, 0)
      const rim = rims[index]
      if (rim) {
        const exposure = exposureDistance / wheel.radius
        rim.visible = exposure > 0.24
        rim.material.uniforms.exposure.value = exposure
        rim.material.uniforms.angle.value = angle * Math.sign(rim.position.x)
      }
    })
  })
  if (!view) return <primitive object={built.root} />
  return (
    <sprite position={view.centre} scale={view.scale}>
      <spriteMaterial map={view.texture} transparent depthWrite={false} onBeforeCompile={view.rims?.compile} />
    </sprite>
  )
}

function ProceduralBody({ car, drive }: { car: Car; drive: RaceDrive }) {
  const design = DESIGNS[designFor(car.class)]
  const palette = car.palette.length ? car.palette : design.palette
  const built = useMemo(
    () => buildCar(design, paintColours(palette, useStore.getState().paints[car.id] ?? 0)),
    [car.id, design, palette],
  )
  const setPaintable = useStore((state) => state.setPaintable)
  useEffect(() => setPaintable(car.id, true), [car.id, setPaintable])
  return <Body car={car} built={built} palette={palette} drive={drive} />
}

function ModelBody({ car, path, drive }: { car: Car; path: string; drive: RaceDrive }) {
  const { url, options } = useMemo(() => parseModelPath(path), [path])
  const gltf = useGLTF(url, '/draco/', true)
  const setPaintable = useStore((state) => state.setPaintable)
  const animateWheels = useStore((state) => state.quality === 'full')
  const adapted = useMemo(() => {
    const chosen = useStore.getState().paints[car.id] ?? 0
    const paint = car.palette.length ? paintColours(car.palette, chosen).primary : null
    return adaptGltf(gltf.scene, options, paint, url, animateWheels)
  }, [gltf, options, car.palette, car.id, url, animateWheels])

  useEffect(() => {
    log.info('race', `${car.name} from ${url}\n  ${adapted.report}`)
    setPaintable(car.id, adapted.paintable)
  }, [adapted, car.id, car.name, url, setPaintable])
  return <Body car={car} built={adapted.car} palette={adapted.paintable ? car.palette : []} drive={drive} />
}

class ModelBoundary extends Component<{ name: string; fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    log.warn('race', `could not load ${this.props.name}; using the built-in car.`, error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function RaceCar({ car, drive }: { car: Car; drive: RaceDrive }) {
  const fallback = <ProceduralBody car={car} drive={drive} />
  if (!car.model_path) return fallback
  return (
    <ModelBoundary key={car.model_path} name={car.name} fallback={fallback}>
      <ModelBody car={car} path={car.model_path} drive={drive} />
    </ModelBoundary>
  )
}
