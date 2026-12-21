/**
 * A car from a glTF model file (a .glb or .gltf under frontend/public/models, named in the
 * cars table's model_path) in place of a procedural design. The model is cloned, turned so
 * its long side runs along the car's axis, scaled to a car's length, centred on the
 * turntable and set on the floor. The materials whose names contain "paint" (or the #paint=
 * option) share one colour, which the swatches repaint; every material gets the garage's
 * light.
 *
 * Options ride on the model_path after a #, which the browser never sends to the server:
 *   /models/my-car.glb#rotate=180         nose the other way (degrees about the vertical)
 *   /models/my-car.glb#length=4.2         metres from nose to tail (default 4.6)
 *   /models/my-car.glb#paint=Body         the material(s) the swatches repaint
 *   /models/my-car.glb#metal=0.65         how metallic the repainted paint looks, 0 to 1
 *   /models/my-car.glb#finish=metallic   opt the selected paint into a layered finish
 *   /models/my-car.glb#hide=Ground,Plane  leave out parts that are not the car
 * Join several with &: /models/my-car.glb#rotate=180&length=4.2
 *
 * adaptGltf reports what it did in one block of text, which the garage prints to the
 * browser console, so a model that sits wrong can be put right from its model_path alone.
 */
import {
  Box3,
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Matrix4,
  Vector3,
  type InstancedMesh,
  type Line,
  type Material,
  type Mesh,
  type MeshPhysicalMaterial,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three'
import type { BuiltCar } from './design'
import type { CarMaterials } from './materials'
import { finishLens, finishWindowGlass, isTransmissiveLens, isWindowGlass } from './glassFinish.ts'
import { rigImportedWheels } from './importedWheels.ts'
import { finishModelPaint, type PaintFinish } from './paintFinish.ts'

export const CAR_LENGTH = 4.6 // metres, the procedural cars' length

// Paint slots are properties of these assets, not of the database that happened to
// seed them. Older installations and fresh ones should render the same model alike.
const BUNDLED_MODELS: Record<string, { paint: string; finish: PaintFinish; rotate?: number }> = {
  '/models/2004_porsche_carrera_gt.glb': { paint: 'c1_paint', finish: 'metallic' },
  '/models/2005_pagani_zonda_f.glb': { paint: 'pagaanivehicle_exterior_mm_ext1', finish: 'metallic' },
  '/models/2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb': { paint: 'mmat_carpaint_blue1', finish: 'gloss' },
  '/models/2021_lamborghini_countach_lpi_800-4.glb': { paint: 'material.012', finish: 'gloss', rotate: 180 },
}

export interface ModelOptions {
  /** degrees about the vertical, applied after the long side is turned onto the car's axis */
  rotate: number
  /** metres from nose to tail */
  length: number
  /** lower-case name, or part of one, of the material(s) the swatches repaint */
  paint: string
  /** lower-case names, or parts of them, of nodes to leave out (a ground plane, a backdrop) */
  hide: string[]
  /** metalness of the paint material(s), 0 to 1; null keeps the model's own */
  metal: number | null
  /** null keeps the model's own finish */
  finish: PaintFinish | null
}

/** Split a model_path into the file to fetch and the options after its #. */
export function parseModelPath(path: string): { url: string; options: ModelOptions } {
  const hash = path.indexOf('#')
  const url = hash === -1 ? path : path.slice(0, hash)
  const params = new URLSearchParams(hash === -1 ? '' : path.slice(hash + 1))
  const bundled = BUNDLED_MODELS[url]
  const rotate = Number(params.get('rotate') ?? bundled?.rotate ?? 0)
  const length = Number(params.get('length') ?? CAR_LENGTH)
  const metal = params.get('metal') === null ? Number.NaN : Number(params.get('metal'))
  const finish = params.get('finish')?.trim().toLowerCase() ?? bundled?.finish
  return {
    url,
    options: {
      rotate: Number.isFinite(rotate) ? rotate : (bundled?.rotate ?? 0),
      length: Number.isFinite(length) && length > 1 && length < 12 ? length : CAR_LENGTH,
      paint: params.get('paint')?.trim().toLowerCase() || bundled?.paint || 'paint',
      hide: (params.get('hide') ?? '')
        .split(',')
        .map((name) => name.trim().toLowerCase())
        .filter(Boolean),
      metal: Number.isFinite(metal) && metal >= 0 && metal <= 1 ? metal : null,
      finish: finish === 'gloss' || finish === 'metallic' ? finish : null,
    },
  }
}

export interface AdaptedModel {
  car: BuiltCar
  /** the swatches have a material to repaint */
  paintable: boolean
  /** what the adapter found and did, line by line, for the console */
  report: string
}

function isStandard(material: Material): material is MeshStandardMaterial {
  return (material as MeshStandardMaterial).isMeshStandardMaterial === true
}

const size3 = (v: Vector3) => `${v.x.toFixed(2)} x ${v.y.toFixed(2)} x ${v.z.toFixed(2)}`

/**
 * A mesh's exact bounds in world space, from its vertices (with morphs, skinning and every
 * instance). Bounds taken from geometry boxes run far too big on quantized files, where a
 * wheel's box can come out as large as the car.
 */
function meshBounds(mesh: Mesh, into: Box3): Box3 {
  const position = mesh.geometry.getAttribute('position')
  if (!position) return into
  const instanced = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh) : null
  const matrices: Matrix4[] = []
  if (instanced) {
    for (let k = 0; k < instanced.count; k++) {
      const matrix = new Matrix4()
      instanced.getMatrixAt(k, matrix)
      matrices.push(matrix.premultiply(mesh.matrixWorld))
    }
  } else {
    matrices.push(mesh.matrixWorld)
  }
  const local = new Vector3()
  const point = new Vector3()
  for (let i = 0; i < position.count; i++) {
    mesh.getVertexPosition(i, local)
    for (const matrix of matrices) into.expandByPoint(point.copy(local).applyMatrix4(matrix))
  }
  return into
}

/** The model's exact bounds: every vertex of every mesh that draws. */
function measure(root: Object3D): Box3 {
  root.updateMatrixWorld(true)
  const box = new Box3()
  root.traverseVisible((object) => {
    if ((object as Mesh).isMesh) meshBounds(object as Mesh, box)
  })
  return box
}

/** The biggest meshes on their own, for the console when a model's proportions look wrong. */
function biggestParts(root: Object3D, count: number): string[] {
  const parts: { name: string; size: Vector3 }[] = []
  root.traverseVisible((object) => {
    if (!(object as Mesh).isMesh) return
    const size = meshBounds(object as Mesh, new Box3()).getSize(new Vector3())
    parts.push({ name: object.name || object.parent?.name || '(unnamed)', size })
  })
  const span = (v: Vector3) => Math.max(v.x, v.y, v.z)
  return parts
    .sort((a, b) => span(b.size) - span(a.size))
    .slice(0, count)
    .map((part) => `"${part.name}" (${size3(part.size)})`)
}

/**
 * Fit a loaded model to the garage. initialPaint, when given, is the colour the swatches
 * have chosen for this car, so the model first draws in it rather than in its own paint.
 */
export function adaptGltf(
  source: Object3D, options: ModelOptions, initialPaint: string | null = null, url = '', animateWheels = true,
): AdaptedModel {
  const model = source.clone(true)
  const lines: string[] = []

  // Parts named in #hide= leave before anything is measured, or a ground plane would
  // count as the car's size.
  if (options.hide.length) {
    const hidden: Object3D[] = []
    model.traverse((object) => {
      if (object !== model && options.hide.some((name) => object.name.toLowerCase().includes(name))) hidden.push(object)
    })
    for (const object of hidden) object.removeFromParent()
    lines.push(`left out ${hidden.length} part(s) named like ${options.hide.map((name) => `"${name}"`).join(', ')}`)
  }

  // Own copies of the materials, so repainting this car never touches the cached model.
  const lit: MeshStandardMaterial[] = []
  const paints: MeshStandardMaterial[] = []
  let windows = 0
  let lenses = 0
  const owned: Material[] = []
  const { finish } = options
  model.traverse((object) => {
    const mesh = object as Mesh
    const line = object as Line
    if (line.isLine && !Array.isArray(line.material) && line.material.transparent && line.material.side === DoubleSide) {
      // Outlines that come with a model: an own copy drawn in one pass, as below.
      line.material = line.material.clone()
      line.material.forceSinglePass = true
      owned.push(line.material)
    }
    if (!mesh.isMesh) return
    const copy = (material: Material) => {
      const paint = isStandard(material) && material.name.toLowerCase().includes(options.paint) ? material : null
      const window = isStandard(material) && isWindowGlass(material)
      const lens = !window && isStandard(material) && isTransmissiveLens(material)
      const clone = window
        ? finishWindowGlass(material)
        : lens
          ? finishLens(material as MeshPhysicalMaterial)
          : paint && finish ? finishModelPaint(paint, finish) : material.clone()
      if (lens) lenses += 1
      // A blended, double-sided material makes three.js draw it twice a frame (back faces, then
      // front) and recompile-check it before each pass. One pass draws both faces.
      if (clone.transparent && clone.side === DoubleSide) clone.forceSinglePass = true
      owned.push(clone)
      if (isStandard(clone)) {
        lit.push(clone)
        if (paint) paints.push(clone)
        if (window) windows += 1
      }
      return clone
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material)
  })

  // Long side along z (the turntable's nose direction), a car's length, centred, on the floor.
  // Measured twice, as authored and once turned; scaling and moving need no new measure.
  const authored = measure(model)
  if (authored.isEmpty()) throw new Error('the model has nothing to draw (no meshes, or every part was hidden)')
  let size = authored.getSize(new Vector3())
  lines.push(`size as authored ${size3(size)} (x, y, z)`)
  const sideways = size.x > size.z
  model.rotation.y = (sideways ? -Math.PI / 2 : 0) + (options.rotate * Math.PI) / 180
  const turned = measure(model)
  const scale = options.length / Math.max(turned.max.z - turned.min.z, 1e-3)
  model.scale.multiplyScalar(scale)
  const box = turned.clone()
  box.min.multiplyScalar(scale)
  box.max.multiplyScalar(scale)
  const centre = box.getCenter(new Vector3())
  model.position.x -= centre.x
  model.position.z -= centre.z
  model.position.y -= box.min.y
  model.updateMatrixWorld(true)
  size = box.getSize(new Vector3())
  lines.push(
    `${sideways ? 'long side was on x, turned onto z' : 'long side on z'}` +
      `${options.rotate ? `, then turned ${options.rotate} degrees` : ''}; scaled x${scale.toPrecision(3)} ` +
      `to ${options.length} m long (now ${size3(size)} m)`,
  )
  // A car is long and low. Much wider or taller than that usually means a ground plane or
  // a backdrop came with the file.
  if (size.x > options.length * 0.75 || size.y > options.length * 0.6) {
    lines.push(
      `proportions look unlike a car: if the file has a ground, a backdrop or a second object, leave it out ` +
        `with #hide=<name>. Biggest parts: ${biggestParts(model, 5).join(', ')}`,
    )
  }

  // Only swatchable paint shares a colour. A car without a palette keeps each authored tint.
  const shared = new Color(initialPaint ?? 'white')
  for (const material of paints) {
    if (initialPaint) {
      material.color = shared
      // A tint baked into the vertices would multiply into the chosen swatch.
      material.vertexColors = false
    }
    if (options.metal !== null) material.metalness = options.metal
  }
  const names = [...new Set(lit.map((material) => material.name || '(unnamed)'))]
  lines.push(
    paints.length
      ? `${initialPaint ? 'swatches repaint' : 'found'} ${paints.length} material(s): ` +
        [...new Set(paints.map((m) => `"${m.name}"`))].join(', ') + (finish ? ` (${finish} finish)` : '')
      : `no material named like "${options.paint}", so this car keeps its own paint and shows no swatches ` +
          `(its materials: ${names.slice(0, 12).join(', ')}${names.length > 12 ? ', ...' : ''}; pick one with #paint=<name>)`,
  )
  if (windows) lines.push(`forward IBL glass on ${windows} window material(s)`)
  if (lenses) lines.push(`lenses without transmission on ${lenses} material(s), so the scene is drawn once a frame`)

  const root = new Group()
  root.name = 'car:model'
  const body = new Group()
  body.add(model)
  root.add(body)
  const wheelGeometry: BufferGeometry[] = []
  const wheels = rigImportedWheels(body, model, url, wheelGeometry, animateWheels)
  // The animated wheel pivots live outside the imported model. Its remaining
  // nodes keep their fitted local transforms as the parent moves down the road.
  model.traverse((node) => {
    if (node.matrixAutoUpdate) node.updateMatrix()
    node.matrixAutoUpdate = false
  })
  if (wheels.length) lines.push(`rigged ${wheels.length} rolling wheels`)

  const colours = { primary: shared, secondary: new Color(), accent: new Color() }
  const baseEmissive = new Map(lit.map((material) => [material, material.emissiveIntensity]))
  const materials = {
    colours,
    all: owned,
    setLight(intensity: number) {
      for (const material of lit) {
        material.envMapIntensity = intensity * 0.9
        material.emissiveIntensity = (baseEmissive.get(material) ?? 1) * (0.15 + 0.85 * intensity)
      }
    },
    setEnvironment(texture: Texture | null) {
      for (const material of lit) {
        if (material.envMap === texture) continue
        material.envMap = texture
        material.needsUpdate = true
      }
    },
    dispose() {
      for (const material of owned) material.dispose()
    },
  } as unknown as CarMaterials

  return {
    car: {
      root,
      body,
      materials,
      wheels,
      dispose() {
        // The source meshes and textures belong to the cached loader result.
        for (const geometry of wheelGeometry) geometry.dispose()
        materials.dispose()
      },
    },
    paintable: paints.length > 0,
    report: lines.join('\n  '),
  }
}
