/**
 * The garage around the cars: a studio light rig, a dark floor that mirrors the cars
 * softly, and fog that starts just behind the row, so the floor fades into the page but
 * never a car.
 */
import { useEffect, useMemo } from 'react'
import { DataTexture, EquirectangularReflectionMapping } from 'three'
import { useThree } from '@react-three/fiber'
import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei'
import { cssVar } from '../../lib/cssVar'
import { cameraDistance } from './framing'

const FLOOR_LIGHT = 70 // 0-255: brightness of the floor's own flat environment
const STUDIO_HDR = '/env/studio.hdr'

export function Stage() {
  const size = useThree((state) => state.size)
  const narrow = size.width < 640
  const fogNear = cameraDistance(size.width, size.height) * 1.1 + 4
  const colours = useMemo(
    () => ({ pit: cssVar('--color-pit', '#050608'), floor: cssVar('--color-monitor-hi', '#141a22') }),
    [],
  )
  // The studio environment would light the floor grey with bright bands (the scene's
  // environment intensity overrides the material's own). The floor gets a dim, even
  // environment instead: just enough light for the mirrored cars to show in it.
  const darkEnv = useMemo(() => {
    const texture = new DataTexture(new Uint8Array([FLOOR_LIGHT, FLOOR_LIGHT, FLOOR_LIGHT, 255]), 1, 1)
    texture.mapping = EquirectangularReflectionMapping
    texture.needsUpdate = true
    return texture
  }, [])
  useEffect(() => () => darkEnv.dispose(), [darkEnv])

  return (
    <>
      <fog attach="fog" args={[colours.pit, fogNear, fogNear + 15]} />

      <Environment files={STUDIO_HDR} environmentIntensity={0.9} resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 1.4, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[-7, 2.2, 0]} rotation-y={Math.PI / 2} scale={[10, 0.6, 1]} />
        <Lightformer form="rect" intensity={1.6} position={[7, 2.2, 0]} rotation-y={-Math.PI / 2} scale={[10, 0.6, 1]} />
        <Lightformer form="ring" intensity={2} position={[0, 3, -9]} scale={4} />
      </Environment>

      <mesh rotation-x={-Math.PI / 2} position={[0, -0.002, 0]}>
        <planeGeometry args={[80, 80]} />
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
    </>
  )
}
