import { CircleGeometry, Color, Mesh, ShaderMaterial } from 'three'
import type { WheelRig } from '../cars/design'

const vertexShader = /* glsl */ `
  varying vec2 face;
  void main() {
    face = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

// Both paths use the same shutter. Integrate a periodic spoke pattern with a
// Gaussian shutter: only the spokes move. The wheel arch, reflected strip of
// sky and specular highlights on the lathed lip stay fixed in camera space.
export const rimSurface = /* glsl */ `
  vec4 rollingAlloy(vec2 p, float angle, float exposure, vec3 alloy, float spokes, float pixel) {
    float r = length(p);
    vec2 n = p / max(.001, r);
    float theta = atan(p.y, p.x + .00001);
    float phase = spokes * (theta - angle + .17 * r * r);
    float sigma = spokes * exposure * .30;
    float footprint = pixel * spokes / max(.22, r);
    float signal = exp(-.5 * sigma * sigma - .08 * footprint * footprint);
    float coverage = .37 + .46 * signal * cos(phase)
                         + .17 * pow(signal, 4.) * cos(2. * phase);
    float arch = 1. - .68 * smoothstep(.14, .98, p.y);
    float sky = clamp(.48 + .50 * n.y - .22 * n.x, 0., 1.);
    vec3 light = mix(vec3(.28,.24,.22), vec3(.76,.88,1.08), sky);
    // The steel rotor is visible through the blurred spokes. Darken its
    // recessed edge and leave the centre cap and rim flanges well defined.
    float rotor = smoothstep(.24,.37,r) * (1. - smoothstep(.63,.75,r));
    vec3 base = vec3(.008,.010,.014) + rotor * light * .095;
    vec3 colour = mix(base, alloy * light * (.52 + .34 * r), coverage);
    float glint = pow(abs(dot(n, vec2(.46,.888))), 10.);
    float band = max(.045, pixel * .52);
    float lip = 1. - smoothstep(.012, .042 + band, abs(r - .91));
    float hub = 1. - smoothstep(.13, .21 + band, r);
    colour *= 1. - .55 * smoothstep(.68,.84,r);
    // A valve stem breaks rotational symmetry even when the exposure
    // covers an entire spoke interval. Its shadow spreads along the lip.
    float alignment = dot(n, vec2(cos(angle), sin(angle)));
    float arc = .018 + .09 * exposure * exposure + pixel * pixel;
    float valve = exp((alignment - 1.) / arc) * .095 * inversesqrt(arc);
    colour += (lip * (1. - valve) + hub * .65) * (alloy * .62 + .08) * (.28 + glint * 1.65);
    float alpha = smoothstep(.14, .75, exposure) * (1. - smoothstep(.94, 1.04, r));
    return vec4(colour * arch, alpha);
  }
`

const fragmentShader = /* glsl */ `
  uniform float angle;
  uniform float exposure;
  uniform float spokes;
  uniform vec3 alloy;
  varying vec2 face;
  ${rimSurface}
  void main() {
    vec4 rim = rollingAlloy(face, angle, exposure, alloy, spokes, fwidth(face.x));
    gl_FragColor = vec4(rim.rgb, rim.a * .94);
    #include <tonemapping_fragment>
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
    }),
  )
  mesh.position.x = rim.offset
  mesh.rotation.y = Math.sign(rim.offset) * Math.PI / 2
  mesh.scale.setScalar(rim.radius)
  mesh.visible = false
  return mesh
}
