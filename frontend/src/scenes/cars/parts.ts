/**
 * Parts shared by every car: wheels, wings, plates, struts and lamps. Everything is
 * built once from a few numbers and merged per material, so a car is a handful of
 * draw calls rather than hundreds.
 */
import {
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  CatmullRomCurve3,
  Euler,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CarMaterials } from './materials'

/** Collects geometry per material and merges it into one mesh each. */
export class PartBin {
  private bins = new Map<Material, BufferGeometry[]>()

  add(material: Material, geometry: BufferGeometry, matrix?: Matrix4) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    // Strip attributes that not every part has, so the merge never fails.
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    if (!g.attributes.normal) g.computeVertexNormals()
    if (matrix) g.applyMatrix4(matrix)
    const list = this.bins.get(material) ?? []
    list.push(g)
    this.bins.set(material, list)
  }

  build(target: Group) {
    for (const [material, list] of this.bins) {
      const merged = mergeGeometries(list, false)
      list.forEach((g) => g.dispose())
      if (!merged) continue
      merged.computeBoundingSphere()
      target.add(new Mesh(merged, material))
    }
    this.bins.clear()
  }
}

export function place(
  position: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
) {
  return new Matrix4().compose(
    new Vector3(...position),
    new Quaternion().setFromEuler(new Euler(...rotation)),
    new Vector3(...scale),
  )
}

// --- Wheels -----------------------------------------------------------------------------

export interface WheelSpec {
  /** tyre outer radius */
  radius: number
  /** tyre width */
  width: number
  /** rim radius, where the tyre meets the wheel */
  rim: number
  spokes: number
  style: 'split' | 'blade' | 'disc' | 'turbine'
  /** how far the rim face sits inside the tyre's outer edge */
  dish?: number
  /** coloured band on the sidewall */
  band?: Material
}

function rimShape(spec: WheelSpec): Shape {
  const outer = spec.rim * 0.985
  const lip = spec.rim * 0.9
  const hub = spec.rim * 0.26
  const shape = new Shape()
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false)
  if (spec.style === 'disc') return shape

  const n = spec.spokes
  const pitch = (Math.PI * 2) / n
  // Spoke half-widths in metres at the hub and at the lip.
  const atHub = spec.style === 'split' ? 0.016 : spec.style === 'turbine' ? 0.01 : 0.03
  const atLip = spec.style === 'split' ? 0.012 : spec.style === 'turbine' ? 0.022 : 0.02
  for (let i = 0; i < n; i += 1) {
    const a = i * pitch
    const twist = spec.style === 'turbine' ? pitch * 0.35 : 0
    const outerStart = a + atLip / lip
    const outerEnd = a + pitch - atLip / lip
    const innerStart = a + atHub / hub - twist
    const innerEnd = a + pitch - atHub / hub - twist
    if (spec.style === 'split' && i % 2 === 1) {
      // Twin spokes: the gap inside a pair is a slim slot.
      const hole = new Path()
      hole.moveTo(Math.cos(outerStart) * lip, Math.sin(outerStart) * lip)
      hole.absarc(0, 0, lip, outerStart, outerEnd, false)
      hole.lineTo(Math.cos(innerEnd) * hub * 1.25, Math.sin(innerEnd) * hub * 1.25)
      hole.absarc(0, 0, hub * 1.25, innerEnd, innerStart, true)
      hole.closePath()
      shape.holes.push(hole)
      continue
    }
    const hole = new Path()
    hole.moveTo(Math.cos(outerStart) * lip, Math.sin(outerStart) * lip)
    hole.absarc(0, 0, lip, outerStart, outerEnd, false)
    hole.lineTo(Math.cos(innerEnd) * hub, Math.sin(innerEnd) * hub)
    hole.absarc(0, 0, hub, innerEnd, innerStart, true)
    hole.closePath()
    shape.holes.push(hole)
  }
  return shape
}

function tyreProfile(spec: WheelSpec): Vector2[] {
  const hw = spec.width / 2
  const r = spec.rim
  const R = spec.radius
  const sr = Math.min(0.045, (R - r) * 0.42)
  const steps = 6
  // From the inner sidewall (-y) round the tread to the outer sidewall (+y), so the
  // lathe faces point outwards.
  const pts: Vector2[] = [new Vector2(r * 1.01, -hw * 0.9), new Vector2(r + (R - r) * 0.45, -hw * 1.02)]
  for (let i = 0; i <= steps; i += 1) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / steps)
    pts.push(new Vector2(R - sr + Math.cos(a) * sr, -hw + sr + Math.sin(a) * sr))
  }
  for (let i = 0; i <= steps; i += 1) {
    const a = (Math.PI / 2) * (i / steps)
    pts.push(new Vector2(R - sr + Math.cos(a) * sr, hw - sr + Math.sin(a) * sr))
  }
  pts.push(new Vector2(r + (R - r) * 0.45, hw * 1.02), new Vector2(r * 1.01, hw * 0.9))
  return pts
}

/**
 * A wheel with its axle along +x (rim face towards +x). Returns the spinning part and
 * the fixed caliper separately, so a rolling wheel does not spin its brake.
 */
export function buildWheel(spec: WheelSpec, materials: CarMaterials): { spin: Group; fixed: Group } {
  const spin = new Group()
  const fixed = new Group()
  const bin = new PartBin()
  const toAxleX = new Matrix4().makeRotationZ(-Math.PI / 2) // lathe and cylinder y-axis -> x-axis

  const tyre = new LatheGeometry(tyreProfile(spec), 72)
  bin.add(materials.tyre, tyre, toAxleX)

  if (spec.band) {
    const band = new LatheGeometry(
      [
        new Vector2(spec.rim + (spec.radius - spec.rim) * 0.55, spec.width / 2 + 0.002),
        new Vector2(spec.rim + (spec.radius - spec.rim) * 0.66, spec.width / 2 + 0.002),
      ],
      72,
    )
    bin.add(spec.band, band, toAxleX)
  }

  const dish = spec.dish ?? 0.035
  const face = new ExtrudeGeometry(rimShape(spec), {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 64,
  })
  // Shape xy -> wheel yz, extrusion -> +x.
  bin.add(materials.rim, face, new Matrix4().makeTranslation(spec.width / 2 - dish - 0.028, 0, 0).multiply(new Matrix4().makeRotationY(Math.PI / 2)))

  const barrel = new CylinderGeometry(spec.rim * 0.99, spec.rim * 0.99, spec.width * 0.86, 64, 1, true)
  bin.add(materials.rim, barrel, toAxleX)

  const hub = new CylinderGeometry(spec.rim * 0.2, spec.rim * 0.24, 0.05, 32)
  bin.add(materials.rim, hub, new Matrix4().makeTranslation(spec.width / 2 - dish + 0.002, 0, 0).multiply(toAxleX))
  const nut = new CylinderGeometry(spec.rim * 0.1, spec.rim * 0.1, 0.05, 6)
  bin.add(materials.caliper, nut, new Matrix4().makeTranslation(spec.width / 2 - dish + 0.02, 0, 0).multiply(toAxleX))

  const disc = new CylinderGeometry(spec.rim * 0.8, spec.rim * 0.8, 0.032, 48)
  bin.add(materials.disc, disc, new Matrix4().makeTranslation(-0.02, 0, 0).multiply(toAxleX))
  const back = new CylinderGeometry(spec.rim * 0.98, spec.rim * 0.98, 0.01, 48)
  bin.add(materials.under, back, new Matrix4().makeTranslation(-spec.width * 0.3, 0, 0).multiply(toAxleX))
  bin.build(spin)

  // The caliper grips the disc at the back of the wheel and does not turn with it.
  const fixedBin = new PartBin()
  const caliperShape = new Shape()
  const r0 = spec.rim * 0.62
  const r1 = spec.rim * 0.86
  const a0 = Math.PI * 0.62
  const a1 = Math.PI * 0.98
  caliperShape.absarc(0, 0, r1, a0, a1, false)
  caliperShape.absarc(0, 0, r0, a1, a0, true)
  const caliper = new ExtrudeGeometry(caliperShape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 16 })
  fixedBin.add(materials.caliper, caliper, new Matrix4().makeTranslation(-0.05, 0, 0).multiply(new Matrix4().makeRotationY(Math.PI / 2)))
  fixedBin.build(fixed)
  return { spin, fixed }
}

// --- Wings and plates ------------------------------------------------------------------

/** A cambered airfoil in the xy plane, chord along +x from the leading edge. */
export function airfoilShape(chord: number, thickness: number, camber: number, camberAt = 0.4): Shape {
  const n = 28
  const upper: Vector2[] = []
  const lower: Vector2[] = []
  for (let i = 0; i <= n; i += 1) {
    const x = (1 - Math.cos((Math.PI * i) / n)) / 2 // cosine spacing: dense at the edges
    const yt = 5 * thickness * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    const p = camberAt
    const yc = x < p ? (camber / (p * p)) * (2 * p * x - x * x) : (camber / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x)
    upper.push(new Vector2(x * chord, (yc + yt) * chord))
    lower.push(new Vector2(x * chord, (yc - yt) * chord))
  }
  const shape = new Shape()
  shape.moveTo(upper[n].x, upper[n].y)
  for (let i = n - 1; i >= 0; i -= 1) shape.lineTo(upper[i].x, upper[i].y)
  for (let i = 1; i <= n; i += 1) shape.lineTo(lower[i].x, lower[i].y)
  shape.closePath()
  return shape
}

/**
 * A wing element spanning x, chord running from the leading edge at z = lead back
 * towards -z, inverted for downforce. Angle tips the trailing edge up (radians).
 */
export function wingElement(opts: {
  span: number
  chord: number
  thickness?: number
  camber?: number
  lead: number
  y: number
  angle?: number
}) {
  // Negative camber: the curve faces down, so the wing pushes the car onto the road.
  const shape = airfoilShape(opts.chord, opts.thickness ?? 0.1, -(opts.camber ?? 0.06))
  const geometry = new ExtrudeGeometry(shape, { depth: opts.span, bevelEnabled: false, curveSegments: 4 })
  geometry.translate(0, 0, -opts.span / 2)
  // Shape x (chord) -> -z, extrusion (span) -> +x; then pitch about the leading edge.
  geometry.applyMatrix4(
    new Matrix4()
      .makeTranslation(0, opts.y, opts.lead)
      .multiply(new Matrix4().makeRotationX(opts.angle ?? 0))
      .multiply(new Matrix4().makeRotationY(Math.PI / 2)),
  )
  return geometry
}

/** A flat plate cut from a side-view outline (z, y), thickness along x, centred on x. */
export function sidePlate(outline: [number, number][], thickness: number, x: number, bevel = 0.004) {
  const shape = new Shape(outline.map(([z, y]) => new Vector2(z, y)))
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 8,
  })
  // Shape x -> z, shape y -> y, extrusion -> -x (a rotation, so faces keep their winding).
  geometry.applyMatrix4(new Matrix4().set(0, 0, -1, x + thickness / 2, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  return geometry
}

/** A flat plate cut from a plan-view outline (x, z), thickness along y. */
export function planPlate(outline: [number, number][], thickness: number, y: number, bevel = 0.004) {
  const shape = new Shape(outline.map(([x, z]) => new Vector2(x, -z)))
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
    curveSegments: 8,
  })
  // Shape x -> x, shape y (-z) -> z, extrusion -> y.
  geometry.applyMatrix4(new Matrix4().set(1, 0, 0, 0, 0, 0, 1, y - thickness / 2, 0, -1, 0, 0, 0, 0, 0, 1))
  return geometry
}

/** A round tube through points, for struts, wishbones, the halo and pinstripe lamps. */
export function tube(points: [number, number, number][], radius: number, segments = 24, radial = 10, closed = false) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed, 'centripetal')
  return new TubeGeometry(curve, segments, radius, radial, closed)
}

/** A flattened ellipsoid, e.g. a mirror housing or a helmet. */
export function blob(size: [number, number, number], widthSegments = 24, heightSegments = 16) {
  const geometry = new SphereGeometry(1, widthSegments, heightSegments)
  geometry.scale(...size)
  return geometry
}

/** Mirror a geometry to the other side of the car (x -> -x), fixing the winding. */
export function mirrorX(geometry: BufferGeometry) {
  const g = geometry.clone()
  g.applyMatrix4(new Matrix4().makeScale(-1, 1, 1))
  const index = g.index
  if (index) {
    const a = index.array
    for (let i = 0; i < a.length; i += 3) {
      const t = a[i]
      a[i] = a[i + 2]
      a[i + 2] = t
    }
    index.needsUpdate = true
  } else {
    const pos = g.attributes.position
    const nor = g.attributes.normal
    for (let i = 0; i < pos.count; i += 3) {
      for (const attr of [pos, nor]) {
        if (!attr) continue
        const ax = attr.getX(i)
        const ay = attr.getY(i)
        const az = attr.getZ(i)
        attr.setXYZ(i, attr.getX(i + 2), attr.getY(i + 2), attr.getZ(i + 2))
        attr.setXYZ(i + 2, ax, ay, az)
      }
    }
    pos.needsUpdate = true
    if (nor) nor.needsUpdate = true
  }
  return g
}
