import { useEffect, useMemo } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { DataTexture, LinearFilter, MathUtils } from 'three'

// Feather the cards in the probe, rather than blurring the car's normals. A hard
// rectangle reflected across a curved door draws a line that reads like another seam.
function diffuser() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y)
      pixels[(y * size + x) * 4 + 3] = Math.round(255 * MathUtils.smoothstep(edge, 0, size * 0.22))
    }
  }
  const texture = new DataTexture(pixels, size, size)
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

/** One reflection probe for the garage and the car lab. The HDR supplies fill;
 * a large overhead softbox and an offset side panel describe the body contours. */
export function StudioLighting({ track = false }: { track?: boolean }) {
  const map = useMemo(() => diffuser(), [])
  useEffect(() => () => map.dispose(), [map])
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.9}>
      <Environment files="/env/studio.hdr" background="only" backgroundIntensity={track ? 0.14 : 0.45} backgroundBlurriness={0.25} />
      {track && (
        <>
          {/* Dark ground and narrow trackside light banks reflected in the doors. */}
          <Lightformer position={[0, -2, 0]} scale={[40, 40]} color="#171b24" />
          <Lightformer position={[0, 0.9, 5]} scale={[15, 0.32]} color="#bedcff" intensity={3.6} map={map} />
          <Lightformer position={[-5, 1.4, -2]} scale={[1.1, 4]} color="#ffbf83" intensity={4} map={map} />
        </>
      )}
      <Lightformer position={[-2.5, 5, 1.5]} scale={track ? [10, 1.25] : [9, 4]}>
        <meshBasicMaterial color={track ? [3.6, 4.1, 5] : [4, 4, 4]} map={map} transparent depthWrite={false} toneMapped={false} />
      </Lightformer>
      <Lightformer position={[5, 2.5, -2]} scale={track ? [6, 0.7] : [7, 2.5]}>
        <meshBasicMaterial color={[2.5, 2.5, 2.5]} map={map} transparent depthWrite={false} toneMapped={false} />
      </Lightformer>
    </Environment>
  )
}
