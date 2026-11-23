/**
 * Car lab, development only (npm run dev, then open /lab.html). Shows one car from four
 * angles under the home page's studio light, for checking a design:
 *   /lab.html?car=gt&paint=1&views=front,side,rear,top
 * It is not part of the production build.
 */
import { useEffect, useMemo } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei'
import { DataTexture, EquirectangularReflectionMapping, NeutralToneMapping, Vector3 } from 'three'
import { DESIGNS } from '../scenes/cars/designs'
import { buildCar } from '../scenes/cars/design'
import { paintColours } from '../scenes/cars/palette'
import type { DesignId } from '../scenes/cars/design'

const params = new URLSearchParams(window.location.search)
const designId = (params.get('car') ?? 'gt') as DesignId
const paintIndex = Number(params.get('paint') ?? 0)
const views = (params.get('views') ?? 'front,side,rear,top').split(',')
const yaw = Number(params.get('yaw') ?? 0)
const palette = (params.get('palette') ?? '').split(',').filter(Boolean).map((hex) => `#${hex}`)

const darkEnv = new DataTexture(new Uint8Array([70, 70, 70, 255]), 1, 1)
darkEnv.mapping = EquirectangularReflectionMapping
darkEnv.needsUpdate = true

const CAMERAS: Record<string, { az: number; polar: number; dist: number }> = {
  front: { az: 0.9, polar: 1.29, dist: 10.4 },
  side: { az: Math.PI / 2, polar: 1.5, dist: 9.5 },
  rear: { az: 2.45, polar: 1.25, dist: 10.4 },
  top: { az: 0.6, polar: 0.55, dist: 10.5 },
  nose: { az: 0.25, polar: 1.4, dist: 8 },
  low: { az: 1.2, polar: 1.5, dist: 7.5 },
}

function Rig({ name }: { name: string }) {
  const camera = useThree((state) => state.camera)
  useEffect(() => {
    const c = CAMERAS[name] ?? CAMERAS.front
    const target = new Vector3(0, 0.55, 0)
    camera.position.copy(target).add(new Vector3().setFromSphericalCoords(c.dist, c.polar, c.az))
    camera.lookAt(target)
  }, [camera, name])
  return null
}

function Car() {
  const design = DESIGNS[designId]
  const built = useMemo(() => buildCar(design, paintColours(palette.length ? palette : design.palette, paintIndex), { steer: 0.2 }), [design])
  useEffect(() => () => built.dispose(), [built])
  return <primitive object={built.root} rotation-y={yaw} />
}

function View({ name }: { name: string }) {
  return (
    <div className="view">
      <Canvas
        frameloop="demand"
        dpr={1}
        camera={{ fov: 30, near: 0.1, far: 80 }}
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping
        }}
      >
        <color attach="background" args={['#050608']} />
        <Environment files="/env/studio.hdr" environmentIntensity={0.9} resolution={256}>
          <Lightformer form="rect" intensity={3} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 1.4, 1]} />
          <Lightformer form="rect" intensity={1.6} position={[-7, 2.2, 0]} rotation-y={Math.PI / 2} scale={[10, 0.6, 1]} />
          <Lightformer form="rect" intensity={1.6} position={[7, 2.2, 0]} rotation-y={-Math.PI / 2} scale={[10, 0.6, 1]} />
          <Lightformer form="ring" intensity={2} position={[0, 3, -9]} scale={4} />
        </Environment>
        <Car />
        <fog attach="fog" args={['#050608', 14, 29]} />
        <mesh rotation-x={-Math.PI / 2}>
          <planeGeometry args={[60, 60]} />
          <MeshReflectorMaterial
            resolution={512}
            blur={[320, 90]}
            mixBlur={1}
            mixStrength={40}
            mixContrast={1}
            mirror={0.75}
            depthScale={1}
            minDepthThreshold={0.35}
            maxDepthThreshold={1.3}
            color="#141a22"
            metalness={0}
            roughness={1}
            envMap={darkEnv}
          />
        </mesh>
        <ContactShadows frames={1} position={[0, 0.001, 0]} scale={[7, 8]} blur={2.4} far={1.6} opacity={0.85} resolution={512} color="#050608" />
        <Rig name={name} />
      </Canvas>
      <span>
        {designId} / {name}
      </span>
    </div>
  )
}

export default function Lab() {
  return (
    <>
      {views.map((name) => (
        <View key={name} name={name} />
      ))}
    </>
  )
}
