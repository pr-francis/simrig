import {
  Color,
  FrontSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three'

const WINDOW_TINT = new Color('#182532')

/**
 * Asset names identify most windows. The fallback catches the anonymous, black,
 * fully transmissive windshield in the Countach without mistaking clear lamp lenses
 * or red tail-light glass for cabin glass.
 */
export function isWindowGlass(material: MeshStandardMaterial): boolean {
  const name = material.name.toLowerCase()
  if (/(window|windshield|windscreen|vidrios|mmat_glass)/.test(name)) return true
  const physical = material as MeshPhysicalMaterial
  return physical.isMeshPhysicalMaterial === true
    && physical.transmission >= 0.95
    && Math.max(material.color.r, material.color.g, material.color.b) < 0.15
}

/**
 * Keep window glass in the car's forward pass and light it from the same probe as
 * the paint. This avoids three.js transmission's extra scene render while retaining
 * a dielectric highlight and stronger reflection at grazing angles.
 */
export function finishWindowGlass(material: MeshStandardMaterial): MeshPhysicalMaterial {
  let glass: MeshPhysicalMaterial
  if (material instanceof MeshPhysicalMaterial) {
    glass = material.clone()
  } else {
    glass = new MeshPhysicalMaterial()
    const defines = glass.defines
    MeshStandardMaterial.prototype.copy.call(glass, material)
    glass.defines = defines
  }

  glass.color.copy(WINDOW_TINT)
  glass.metalness = 0
  glass.roughness = 0.12
  glass.ior = 1.52
  glass.specularIntensity = 1
  glass.specularColor.set('white')
  glass.transmission = 0
  glass.transmissionMap = null
  glass.thickness = 0
  glass.thicknessMap = null
  glass.transparent = true
  glass.opacity = 0.24
  glass.depthWrite = false
  // The imported windows are closed shells marked double-sided. Drawing both faces
  // stacks the tint and reflection; the outward face is enough at whole-car distance.
  glass.side = FrontSide
  glass.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `// Automotive glazing reflects more towards its silhouette (Schlick Fresnel).
      float glassFacing = saturate(dot(geometryNormal, geometryViewDir));
      diffuseColor.a = mix(diffuseColor.a, 0.72, pow(1.0 - glassFacing, 3.0));
      #include <opaque_fragment>`,
    )
  }
  glass.customProgramCacheKey = () => 'garage:window-glass-v1'
  glass.needsUpdate = true
  return glass
}

/**
 * Lamp lenses and other see-through parts that are not cabin glass. three.js draws the
 * whole scene a second time, every frame, for any material with transmission, only so these
 * lenses can show a refracted copy of what lies behind them. On the race strip they are a
 * few pixels across. They are already blended (alphaMode BLEND), so with transmission off
 * they still show the lamp behind them through their tint, in the car's own pass; side by
 * side, still frames differ in a few dozen pixels, by a few percent.
 */
export function isTransmissiveLens(material: MeshStandardMaterial): boolean {
  const physical = material as MeshPhysicalMaterial
  return physical.isMeshPhysicalMaterial === true && physical.transmission > 0 && material.transparent
}

export function finishLens(material: MeshPhysicalMaterial): MeshPhysicalMaterial {
  const lens = material.clone()
  lens.transmission = 0
  lens.transmissionMap = null
  lens.thickness = 0
  lens.thicknessMap = null
  lens.needsUpdate = true
  return lens
}
