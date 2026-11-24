import { CircleGeometry, Color, Mesh, ShaderMaterial } from 'three'
import type { WheelRig } from '../cars/design'

const vertexShader = /* glsl */ `
  varying vec2 face;
  void main() {
    face = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

// The rim proxy is the angular average of an alloy-spoke profile. Attenuating the
// angular harmonics widens the streak along an arc under a Gaussian shutter.
const fragmentShader = /* glsl */ `
  uniform float angle;
  uniform float exposure;
  uniform float spokes;
  uniform vec3 alloy;
  varying vec2 face;
  void main() {
    float radius = length(face);
    float theta = atan(face.y, face.x);
    float fade = smoothstep(.24, 1.15, exposure);
    float grain = spokes * exposure * .26;
    float signal = exp(-.5 * grain * grain);
    float arcs = .50 + .36 * signal * cos(spokes * (theta - angle) + 3.8 * radius);
    float ring = 1. - smoothstep(.12, .34, abs(radius - .72));
    float barrel = .50 + .19 * ring + .25 * face.y - .12 * face.x;
    float lip = smoothstep(.88, .96, radius) * (1. - smoothstep(.96, 1., radius));
    float hub = 1. - smoothstep(.14, .28, radius);
    vec3 colour = mix(alloy * .21, alloy * barrel, arcs);
    colour = mix(colour, alloy * (.65 + .35 * face.y), max(lip, hub));
    float alpha = fade * (1. - smoothstep(.97, 1., radius)) * mix(.88, .97, hub);
    gl_FragColor = vec4(colour, alpha);
    #include <colorspace_fragment>
  }
`

/** A shallow rim face covers the sharp spokes at speed. The tyre keeps its original geometry. */
export function makeRimBlur(rim: NonNullable<WheelRig['rim']>) {
  const mesh = new Mesh(
    new CircleGeometry(1, 32),
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        angle: { value: 0 },
        exposure: { value: 0 },
        spokes: { value: rim.spokes },
        alloy: { value: new Color(rim.alloy) },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  mesh.position.x = rim.offset
  mesh.rotation.y = Math.sign(rim.offset) * Math.PI / 2
  mesh.scale.setScalar(rim.radius)
  mesh.visible = false
  return mesh
}
