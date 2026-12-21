import { Box3, BufferAttribute, BufferGeometry, Group, InterleavedBufferAttribute, Matrix4, Mesh, Vector3, type Object3D } from 'three'
import type { WheelRig } from './design'

/** Measured in metres on a fitted 4.6 m car. Rim face is the outer x coordinate. */
type Axle = {
  x: number; y: number; z: number; radius: number; face: number; rim: number
  straighten?: number; stagger?: number
}

type Part = 'rolling' | 'brakes' | 'mixedBmw' | 'mixedCountach'
type Profile = {
  reference: { origin: [number, number, number]; scale: number; yaw?: number }
  axles: [Axle, Axle]
  mesh: (name: string) => Part | undefined
  spokes: number
  alloy: string
}

const profiles: Record<string, Profile> = {
  '/models/2004_porsche_carrera_gt.glb': {
    reference: { origin: [0, 0.011070, -0.066539], scale: 98.831492 },
    axles: [
      { x: 0.768, y: 0.352, z: -1.414, radius: 0.352, face: 0.947, rim: 0.279 },
      { x: 0.793, y: 0.333, z: 1.286, radius: 0.331, face: 0.937, rim: 0.263 },
    ],
    mesh: (name) => name.includes('Wheel1A_3DWheel1A') ? 'rolling' : undefined,
    spokes: 5,
    alloy: '#b1b1ae',
  },
  '/models/2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb': {
    reference: { origin: [-0.000001, 0.115502, -0.066672], scale: 98.461157 },
    axles: [
      { x: 0.785, y: 0.326, z: -1.230, radius: 0.325, face: 0.923, rim: 0.252 },
      { x: 0.785, y: 0.326, z: 1.489, radius: 0.325, face: 0.923, rim: 0.252 },
    ],
    mesh: (name) => {
      if (name.includes('SM_Brake_FL')) return 'mixedBmw'
      if (/Tire_High|SM_Disk_L/.test(name)) return 'rolling'
    },
    spokes: 10,
    alloy: '#a8a9ab',
  },
  '/models/2005_pagani_zonda_f.glb': {
    reference: { origin: [-0.000157, 0.007842, -0.146135], scale: 104.419675 },
    axles: [
      { x: 0.909, y: 0.365, z: -1.570, radius: 0.363, face: 1.078, rim: 0.288 },
      { x: 0.853, y: 0.350, z: 1.278, radius: 0.350, face: 0.992, rim: 0.277 },
    ],
    mesh: (name) => /^shared1LOD_A_(TYRE_REAR|WHEEL_REAR|ROTOR)_/.test(name) ? 'rolling' : undefined,
    spokes: 10,
    alloy: '#95989a',
  },
  '/models/2021_lamborghini_countach_lpi_800-4.glb': {
    reference: { origin: [-0.995561, 0.566813, -0.108842], scale: 0.468058, yaw: Math.PI },
    axles: [
      { x: 0.841, y: 0.348, z: -1.478, radius: 0.348, face: 1.023, rim: 0.286 },
      { x: 0.850, y: 0.329, z: 1.177, radius: 0.318, face: 1.002, rim: 0.260, straighten: 38.6, stagger: 0.017 },
    ],
    mesh: (name) => {
      if (/^Object_(22|31|35)$/.test(name)) return 'rolling'
      if (name === 'Object_41') return 'brakes'
      if (name === 'Object_16') return 'mixedCountach'
    },
    spokes: 5,
    alloy: '#4a4c52',
  },
}

function wheelIndex(point: Vector3) {
  return (point.z > 0 ? 2 : 0) + (point.x > 0 ? 1 : 0)
}

/** The exports merge separate objects by material. Weld UV seams for classification only. */
function componentBounds(points: Vector3[], triangles: number[]) {
  const parents = points.map((_, i) => i)
  const firstAt = new Map<string, number>()
  function find(i: number): number {
    while (i !== parents[i]) {
      parents[i] = parents[parents[i]]
      i = parents[i]
    }
    return i
  }
  function join(a: number, b: number) {
    parents[find(b)] = find(a)
  }
  points.forEach(({ x, y, z }, index) => {
    const key = `${Math.round(x * 10000)},${Math.round(y * 10000)},${Math.round(z * 10000)}`
    const first = firstAt.get(key)
    if (first === undefined) firstAt.set(key, index)
    else join(first, index)
  })
  for (let i = 0; i < triangles.length; i += 3) {
    join(triangles[i], triangles[i + 1])
    join(triangles[i], triangles[i + 2])
  }
  const boxes = new Map<number, Box3>()
  points.forEach((point, i) => {
    const root = find(i)
    const box = boxes.get(root) ?? new Box3()
    box.expandByPoint(point)
    boxes.set(root, box)
  })
  return (index: number) => boxes.get(find(index))!
}

/** Keep the original packed positions, normals and UVs with an independent index/vertex buffer. */
function geometrySubset(source: BufferGeometry, indices: number[]): BufferGeometry {
  const result = new BufferGeometry()
  const vertices: number[] = []
  const local = new Map<number, number>()
  result.setIndex(indices.map((index) => {
    const present = local.get(index)
    if (present !== undefined) return present
    const next = vertices.length
    local.set(index, next)
    vertices.push(index)
    return next
  }))
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const { array, itemSize, normalized } = attribute
    const data = array.slice(0, vertices.length * itemSize)
    const interleaved = attribute instanceof InterleavedBufferAttribute
    const stride = interleaved ? attribute.data.stride : itemSize
    const offset = interleaved ? attribute.offset : 0
    vertices.forEach((index, row) => {
      for (let column = 0; column < itemSize; column++) {
        data[row * itemSize + column] = array[index * stride + offset + column]
      }
    })
    result.setAttribute(name, new BufferAttribute(data, itemSize, normalized))
  }
  return result
}

function splitPart(mesh: Mesh, canonical: Matrix4, kind: Part, axles: [Axle, Axle]) {
  const positions = mesh.geometry.getAttribute('position')
  const points = Array.from({ length: positions.count }, (_, index) =>
    mesh.getVertexPosition(index, new Vector3()).applyMatrix4(canonical))
  const index = mesh.geometry.getIndex()
  const triangles = Array.from({ length: index?.count ?? points.length }, (_, i) => index?.getX(i) ?? i)
  const bounds = kind === 'mixedBmw' || kind === 'mixedCountach' ? componentBounds(points, triangles) : null
  const rotating = Array.from({ length: 4 }, () => [] as number[])
  const fixed = Array.from({ length: 4 }, () => [] as number[])
  const unchanged: number[] = []
  const midpoint = new Vector3()
  const span = new Vector3()
  for (let i = 0; i < triangles.length; i += 3) {
    const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2]
    const part = bounds?.(a)
    if (part) part.getCenter(midpoint)
    else midpoint.copy(points[a]).add(points[b]).add(points[c]).divideScalar(3)
    const wheel = wheelIndex(midpoint)
    let target = rotating[wheel]
    if (kind === 'brakes') target = fixed[wheel]
    if (part && kind === 'mixedBmw') {
      const inner = Math.min(Math.abs(part.min.x), Math.abs(part.max.x))
      if (part.getSize(span).y < 0.4 && inner < 0.854) target = fixed[wheel]
    }
    if (part && kind === 'mixedCountach') {
      const axle = axles[Math.floor(wheel / 2)]
      part.getSize(span)
      if (Math.abs(midpoint.x) < 0.74 || Math.abs(midpoint.z - axle.z) > 0.33 ||
        Math.abs(midpoint.y - axle.y) > 0.29 || span.z > 0.62 || span.y > 0.62) {
        target = unchanged
      }
    }
    target.push(a, b, c)
  }
  return { rotating, fixed, unchanged }
}

/**
 * Split the known wheel-bearing meshes after the normal GLB fitting. Parts keep their
 * materials, and the brake calipers can steer with the hub without rolling with the rim.
 */
export function rigImportedWheels(
  body: Group, model: Object3D, url: string, owned: BufferGeometry[], animate = true,
): WheelRig[] {
  const profile = profiles[url]
  if (!profile) return []

  // Carry the measured axle positions into this fit, including #rotate, #length and #hide.
  const reference = new Matrix4().makeRotationY(profile.reference.yaw ?? 0)
    .scale(new Vector3().setScalar(profile.reference.scale))
    .setPosition(...profile.reference.origin)
  const fit = new Matrix4().multiplyMatrices(model.matrixWorld, reference.invert())
  const toCanonical = fit.clone().invert()
  const scale = new Vector3().setFromMatrixScale(fit).x
  const rotation = new Matrix4().extractRotation(fit)
  const wheels = profile.axles.flatMap((axle, i) => [-1, 1].map((side) => {
    const pivot = new Group()
    const spin = new Group()
    const fixed = new Group()
    const centre = new Vector3(axle.x * side, axle.y, axle.z - side * (axle.stagger ?? 0))
    pivot.position.copy(centre.applyMatrix4(fit))
    pivot.setRotationFromMatrix(rotation)
    pivot.add(spin, fixed)
    pivot.updateMatrix()
    const toPivot = new Matrix4().makeRotationY((axle.straighten ?? 0) * Math.PI / 180)
      .multiply(pivot.matrix.clone().invert())
    const rim = {
      offset: side * (axle.face - axle.x) * scale,
      radius: axle.rim * scale,
      alloy: profile.alloy,
      spokes: profile.spokes,
    }
    return { pivot, spin, fixed, toPivot, rim, radius: axle.radius * scale, steers: i === 1 }
  }))

  // Lite needs the rim positions, but only a model authored with steering
  // lock (the Countach) needs its wheel geometry separated and straightened.
  if (!animate && !profile.axles.some((axle) => axle.straighten)) return wheels

  // Collect before editing the graph. Skip unfamiliar or skinned assets rather than moving their body parts.
  const sources: { mesh: Mesh; kind: Part }[] = []
  model.traverse((object) => {
    const kind = profile.mesh(object.name)
    const mesh = object as Mesh
    if (kind && mesh.isMesh && !Array.isArray(mesh.material)) sources.push({ mesh, kind })
  })
  const parts = sources.map(({ mesh, kind }) => ({
    mesh, ...splitPart(mesh, toCanonical.clone().multiply(mesh.matrixWorld), kind, profile.axles),
  }))
  if (!wheels.every((_, i) => parts.some(({ rotating }) => rotating[i].length))) return []
  for (const { mesh, rotating, fixed, unchanged } of parts) {
    wheels.forEach((wheel, i) => {
      function attach(triangles: number[], parent: Group) {
        if (!triangles.length) return
        const geometry = geometrySubset(mesh.geometry, triangles)
        owned.push(geometry)
        const fragment = new Mesh(geometry, mesh.material)
        fragment.name = mesh.name
        fragment.matrixAutoUpdate = false
        fragment.matrix.multiplyMatrices(wheel.toPivot, mesh.matrixWorld)
        parent.add(fragment)
      }
      attach(rotating[i], wheel.spin)
      attach(fixed[i], wheel.fixed)
    })
    if (unchanged.length) {
      mesh.geometry = geometrySubset(mesh.geometry, unchanged)
      owned.push(mesh.geometry)
    } else {
      mesh.removeFromParent()
    }
  }
  for (const { pivot } of wheels) body.add(pivot)
  return wheels
}
