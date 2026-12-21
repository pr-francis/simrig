import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three'

export type PaintFinish = 'gloss' | 'metallic'

// Separate the broad colour coat from the sharper, untinted lacquer reflection.
// These are visual presets for the garage, not measured manufacturer finishes.
export const PAINT_LAYERS = {
  gloss: { metalness: 0, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.16 },
  metallic: { metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.16 },
} as const

/** Clone the selected paint slot. Texture channels still mask the two lobes; even with
 * an ORM map, the base must not be a second mirror underneath the varnish. */
export function finishModelPaint(material: MeshStandardMaterial, finish: PaintFinish): MeshPhysicalMaterial {
  let physical: MeshPhysicalMaterial
  if (material instanceof MeshPhysicalMaterial) {
    physical = material.clone()
  } else {
    physical = new MeshPhysicalMaterial()
    // Copy the shared fields without replacing the physical material's shader defines.
    const defines = physical.defines
    MeshStandardMaterial.prototype.copy.call(physical, material)
    physical.defines = defines
  }
  const layers = PAINT_LAYERS[finish]
  if (!physical.metalnessMap) physical.metalness = layers.metalness
  physical.roughness = physical.roughnessMap ? Math.max(physical.roughness, layers.roughness) : layers.roughness
  if (physical.clearcoat === 0 && !physical.clearcoatMap) {
    physical.clearcoat = layers.clearcoat
    physical.clearcoatRoughness = layers.clearcoatRoughness
  } else {
    physical.clearcoatRoughness = Math.max(physical.clearcoatRoughness, layers.clearcoatRoughness)
  }
  // The probe's bright panels describe reflections. Reduce their diffuse
  // contribution on panels facing the dark track, particularly near the sills.
  // The fitted car sits at y=0 in both the race and the Lite capture scene.
  physical.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', /* glsl */ `
      #include <aomap_fragment>
      vec3 up = viewMatrix[1].xyz;
      float elevation = cameraPosition.y - dot(vViewPosition, up);
      float sky = smoothstep(-.45, .93, dot(geometryNormal, up));
      float clearance = smoothstep(.08, .65, elevation);
      reflectedLight.indirectDiffuse *= (.12 + .43 * sky) * (.38 + .62 * clearance);
      reflectedLight.indirectSpecular *= .55 + .45 * clearance;
    `)
  }
  physical.customProgramCacheKey = () => 'race:paint-ground-v1'
  return physical
}
