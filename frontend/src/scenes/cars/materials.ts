/**
 * Car materials. The paint is one physical material whose livery is drawn in the
 * shader from the body's own coordinates, so a livery has no texture to load and stays
 * sharp at any distance. The three paint colours are uniforms: a paint change tweens
 * them without rebuilding anything.
 */
import {
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Material,
  type Texture,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { PAINT_LAYERS } from './paintFinish.ts'

export interface Livery {
  /** a unique id, so three.js compiles one shader program per livery */
  id: string
  /**
   * GLSL body of `vec4 livery(vec3 p, vec3 n)`: p is the body-space position (metres,
   * nose towards +z), n the body-space normal. Returns weights for the secondary colour,
   * the accent colour, white, and satin black.
   */
  glsl: string
}

export interface PaintColours {
  primary: string
  secondary: string
  accent: string
}

const PRELUDE = /* glsl */ `
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
uniform vec3 uWhite;
varying vec3 vLiveryPos;
varying vec3 vLiveryNormal;

// Anti-aliased step: the edge is as soft as one screen pixel, never more.
float aa(float edge, float x) {
  float w = max(fwidth(x), 1e-4) * 0.75;
  return smoothstep(edge - w, edge + w, x);
}
float band(float x, float a, float b) { return aa(a, x) * (1.0 - aa(b, x)); }
float box(vec2 p, vec2 centre, vec2 halfSize, float r) {
  vec2 d = abs(p - centre) - halfSize + r;
  float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  return 1.0 - aa(0.0, dist);
}
`

export interface CarMaterials {
  paint: MeshPhysicalMaterial
  glass: MeshPhysicalMaterial
  under: MeshStandardMaterial
  trim: MeshStandardMaterial
  carbon: MeshPhysicalMaterial
  tyre: MeshStandardMaterial
  rim: MeshStandardMaterial
  disc: MeshStandardMaterial
  caliper: MeshStandardMaterial
  lamp: MeshStandardMaterial
  tail: MeshStandardMaterial
  /** current and target paint colours, linear */
  colours: { primary: Color; secondary: Color; accent: Color }
  setLight: (intensity: number) => void
  /**
   * Give every lit material the studio environment directly. A material that borrows
   * scene.environment has its envMapIntensity overridden by the scene's, and the garage
   * needs per-car light.
   */
  setEnvironment: (texture: Texture | null) => void
  dispose: () => void
  all: Material[]
}

export interface MaterialOptions {
  livery: Livery
  colours: PaintColours
  rim?: string
  rimRoughness?: number
  caliper?: string
  /** paint finish */
  metalness?: number
  roughness?: number
}

export function createCarMaterials(options: MaterialOptions): CarMaterials {
  const colours = {
    primary: new Color(options.colours.primary),
    secondary: new Color(options.colours.secondary),
    accent: new Color(options.colours.accent),
  }
  const white = new Color('#f2f2ee')

  const layers = PAINT_LAYERS[options.metalness === 0 ? 'gloss' : 'metallic']
  const paint = new MeshPhysicalMaterial({
    ...layers,
    color: '#ffffff',
    metalness: options.metalness ?? layers.metalness,
    roughness: options.roughness ?? layers.roughness,
  })
  paint.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uPrimary = { value: colours.primary }
    shader.uniforms.uSecondary = { value: colours.secondary }
    shader.uniforms.uAccent = { value: colours.accent }
    shader.uniforms.uWhite = { value: white }
    // The livery's declarations go in front of three's own shader (three adds its version,
    // precision and defines in front of that later).
    shader.vertexShader =
      'varying vec3 vLiveryPos;\nvarying vec3 vLiveryNormal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLiveryPos = position;\nvLiveryNormal = normal;')
    shader.fragmentShader =
      `${PRELUDE}\nvec4 livery(vec3 p, vec3 n) {\n${options.livery.glsl}\n}\n` +
      shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec4 liveryW = livery(vLiveryPos, normalize(vLiveryNormal));
        vec3 paintColour = mix(uPrimary, uSecondary, liveryW.x);
        paintColour = mix(paintColour, uAccent, liveryW.y);
        paintColour = mix(paintColour, uWhite, liveryW.z);
        paintColour = mix(paintColour, vec3(0.012, 0.013, 0.015), liveryW.w);
        diffuseColor.rgb *= paintColour;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(roughnessFactor, 0.28, liveryW.z), 0.62, liveryW.w);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - max(liveryW.z, liveryW.w);`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        // Satin vinyl breaks the continuous gloss; white graphics keep a softer sheen.
        material.clearcoat *= mix(mix(1.0, 0.7, liveryW.z), 0.2, liveryW.w);
        material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.38, liveryW.w);`,
      )
  }
  paint.customProgramCacheKey = () => `livery:${options.livery.id}`

  // The fallback has no finished cabin to transmit through; use one dielectric reflection.
  const glass = new MeshPhysicalMaterial({
    color: '#080d14',
    metalness: 0,
    roughness: 0.075,
    ior: 1.52,
  })
  const under = new MeshStandardMaterial({ color: '#07080a', roughness: 0.9, metalness: 0 })
  const trim = new MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.55, metalness: 0.1 })
  const carbon = new MeshPhysicalMaterial({
    color: '#0e1012',
    roughness: 0.47,
    metalness: 0,
    clearcoat: 0.72,
    clearcoatRoughness: 0.15,
    side: DoubleSide,
  })
  const tyre = new MeshStandardMaterial({ color: '#141516', roughness: 0.88, metalness: 0 })
  const rim = new MeshStandardMaterial({
    color: options.rim ?? '#1c1e22',
    roughness: options.rimRoughness ?? 0.32,
    metalness: 0.9,
  })
  const disc = new MeshStandardMaterial({ color: '#4a4d52', roughness: 0.5, metalness: 0.85 })
  const caliper = new MeshStandardMaterial({ color: options.caliper ?? '#c9c6bd', roughness: 0.4, metalness: 0.2 })
  const lamp = new MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#dfe9ff',
    emissiveIntensity: 2.4,
    roughness: 0.2,
  })
  const tail = new MeshStandardMaterial({
    color: '#300000',
    emissive: '#ff1a0a',
    emissiveIntensity: 2.2,
    roughness: 0.3,
  })

  const all: Material[] = [paint, glass, under, trim, carbon, tyre, rim, disc, caliper, lamp, tail]
  const lit = [paint, glass, under, trim, carbon, tyre, rim, disc, caliper] as (MeshStandardMaterial | MeshPhysicalMaterial)[]
  const baseEmissive = new Map([
    [lamp, lamp.emissiveIntensity],
    [tail, tail.emissiveIntensity],
  ])

  return {
    paint,
    glass,
    under,
    trim,
    carbon,
    tyre,
    rim,
    disc,
    caliper,
    lamp,
    tail,
    colours,
    all,
    setLight(intensity: number) {
      for (const material of lit) material.envMapIntensity = intensity * 0.9
      for (const [material, base] of baseEmissive) material.emissiveIntensity = base * (0.15 + 0.85 * intensity)
    },
    setEnvironment(texture: Texture | null) {
      for (const material of lit) {
        if (material.envMap === texture) continue
        material.envMap = texture
        material.needsUpdate = true
      }
    },
    dispose() {
      for (const material of all) material.dispose()
    },
  }
}
