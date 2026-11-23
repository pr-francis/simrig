/**
 * Home: the car turntable. A studio HDR (self-hosted, no drei presets) plus a few
 * light strips for crisp paint reflections, a dark glossy floor with soft contact
 * shadows, and OrbitControls that only turn horizontally.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DataTexture, EquirectangularReflectionMapping, Spherical, Vector3 } from 'three'
import { useThree } from '@react-three/fiber'
import {
  ContactShadows,
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  OrbitControls,
} from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useStore } from '../store'
import { cssVar } from '../lib/cssVar'
import { CarModel } from './models/CarModel'
import { STUDIO_HDR } from './preload'

const POLAR_ANGLE = 1.29 // radians from straight up: a low three-quarter view
const TARGET: [number, number, number] = [0, 0.52, 0]
const CAR_POSITION: [number, number, number] = [0, 0, -0.24]
const SHADOW_POSITION: [number, number, number] = [0, 0.001, -0.24]
const BASE_DISTANCE = 10.4
const FLOOR_LIGHT = 70 // 0-255: brightness of the floor's own flat environment
const INITIAL_AZIMUTH = 0.9 // radians around the car from its nose: front three-quarter

/** Camera distance that keeps the whole car in frame at this aspect ratio. */
function cameraDistance(width: number, height: number): number {
  const aspect = width / height
  return aspect >= 1.2 ? BASE_DISTANCE : BASE_DISTANCE * Math.min(2.2, 1.3 / aspect)
}

/** Keep the whole car in frame on any aspect ratio, and shift it clear of the hero text. */
function Framing() {
  const camera = useThree((state) => state.camera)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const placed = useRef(false)

  useLayoutEffect(() => {
    const target = new Vector3(...TARGET)
    const wide = size.width >= 900
    const distance = cameraDistance(size.width, size.height)

    // Keep the angle the visitor has turned to; start from a front three-quarter view.
    const current = new Spherical().setFromVector3(camera.position.clone().sub(target))
    const azimuth = placed.current ? current.theta : INITIAL_AZIMUTH
    placed.current = true
    camera.position.copy(target).add(new Vector3().setFromSphericalCoords(distance, POLAR_ANGLE, azimuth))
    camera.lookAt(target)

    // Render an offset window so the car sits right of the headline on wide screens
    // and above it on narrow ones, while it still turns around its own centre.
    const offsetX = wide ? -size.width * 0.19 : 0
    const offsetY = wide ? size.height * 0.07 : size.height * 0.2
    camera.setViewOffset(size.width, size.height, offsetX, offsetY, size.width, size.height)
    camera.updateProjectionMatrix()
    invalidate()
    return () => {
      camera.clearViewOffset()
    }
  }, [camera, size, invalidate])

  return null
}

/** The car in the chosen paint. Subscribing here, not in HomeScene, means a paint
 * change re-renders only the car, not the environment map or the contact shadow. */
function PaintedCar() {
  const paint = useStore((state) => state.paint)
  return <CarModel paint={paint} position={CAR_POSITION} />
}

/** OrbitControls locked to horizontal turns, with the auto-rotate switch. */
function Turntable({ reducedMotion }: { reducedMotion: boolean }) {
  const autoRotate = useStore((state) => state.autoRotate)
  const setAutoRotate = useStore((state) => state.setAutoRotate)
  const controls = useRef<OrbitControlsImpl>(null)

  useEffect(() => {
    // OrbitControls sets touch-action: none, which would trap vertical swipes on
    // phones. Allow vertical scrolling; horizontal drags still turn the car.
    const element = controls.current?.domElement as HTMLElement | undefined
    if (element) element.style.touchAction = 'pan-y'
  }, [])

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={TARGET}
      enablePan={false}
      enableZoom={false}
      minPolarAngle={POLAR_ANGLE}
      maxPolarAngle={POLAR_ANGLE}
      enableDamping={!reducedMotion}
      dampingFactor={0.08}
      rotateSpeed={0.55}
      autoRotate={autoRotate && !reducedMotion}
      autoRotateSpeed={0.7}
      onStart={() => setAutoRotate(false)}
    />
  )
}

export default function HomeScene() {
  const reducedMotion = useStore((state) => state.reducedMotion)
  const setSceneReady = useStore((state) => state.setSceneReady)
  const size = useThree((state) => state.size)
  const narrow = size.width < 640
  // Fog starts just behind the car, so it fades the floor into the page but never the car.
  const fogNear = cameraDistance(size.width, size.height) + 4
  const colours = useMemo(
    () => ({ pit: cssVar('--color-pit', '#050608'), floor: cssVar('--color-monitor-hi', '#141a22') }),
    [],
  )
  // The studio environment would light the floor grey with bright bands (the scene's
  // environment intensity overrides the material's own). The floor gets a dim, even
  // environment instead: just enough light for the mirrored car to show in it.
  const darkEnv = useMemo(() => {
    const texture = new DataTexture(new Uint8Array([FLOOR_LIGHT, FLOOR_LIGHT, FLOOR_LIGHT, 255]), 1, 1)
    texture.mapping = EquirectangularReflectionMapping
    texture.needsUpdate = true
    return texture
  }, [])
  useEffect(() => () => darkEnv.dispose(), [darkEnv])

  useEffect(() => {
    setSceneReady(true)
    return () => setSceneReady(false)
  }, [setSceneReady])

  return (
    <>
      <fog attach="fog" args={[colours.pit, fogNear, fogNear + 15]} />

      <Environment files={STUDIO_HDR} environmentIntensity={0.9} resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 1.4, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[-7, 2.2, 0]} rotation-y={Math.PI / 2} scale={[10, 0.6, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[7, 2.2, 0]} rotation-y={-Math.PI / 2} scale={[10, 0.6, 1]} />
        <Lightformer form="ring" intensity={2} position={[0, 3, -9]} scale={4} />
      </Environment>

      <PaintedCar />

      <mesh rotation-x={-Math.PI / 2} position={[0, -0.002, 0]}>
        <planeGeometry args={[60, 60]} />
        <MeshReflectorMaterial
          resolution={narrow ? 256 : 512}
          blur={[320, 90]}
          mixBlur={1}
          mixStrength={40}
          mixContrast={1}
          mirror={0.75}
          depthScale={1}
          minDepthThreshold={0.35}
          maxDepthThreshold={1.3}
          color={colours.floor}
          metalness={0}
          roughness={1}
          envMap={darkEnv}
        />
      </mesh>

      <ContactShadows
        frames={1}
        position={SHADOW_POSITION}
        scale={[6.5, 8]}
        blur={2.4}
        far={1.6}
        opacity={0.85}
        resolution={512}
        color={colours.pit}
      />

      <Turntable reducedMotion={reducedMotion} />
      <Framing />
    </>
  )
}
