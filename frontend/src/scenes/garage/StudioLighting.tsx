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
export function StudioLighting() {
  const map = useMemo(() => diffuser(), [])
  useEffect(() => () => map.dispose(), [map])
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.9}>
      <Environment files="/env/studio.hdr" background="only" backgroundIntensity={0.45} backgroundBlurriness={0.25} />
      <Lightformer position={[-2.5, 5, 1.5]} scale={[9, 4]}>
        <meshBasicMaterial color={[4, 4, 4]} map={map} transparent depthWrite={false} toneMapped={false} />
      </Lightformer>
      <Lightformer position={[5, 2.5, -2]} scale={[7, 2.5]}>
        <meshBasicMaterial color={[2.5, 2.5, 2.5]} map={map} transparent depthWrite={false} toneMapped={false} />
      </Lightformer>
    </Environment>
  )
}
