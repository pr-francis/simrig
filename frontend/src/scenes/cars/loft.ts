/**
 * Lofted car bodies. A body is described by a few key stations along its length (z,
 * metres, nose towards +z). Each station gives the cross-section's widths and heights;
 * values between stations are interpolated with a monotone cubic, so the surface is
 * smooth without overshooting. Every ring has the same number of points, and each
 * feature line (sill, waist, shoulder, roof edge) always lands on the same ring index,
 * so windows and trim can be cut along clean lines as material groups.
 */
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'

export interface StationKey {
  z: number
  /** y of the underside */
  floor: number
  /** half-width at the widest point */
  width: number
  /** y of the shoulder line, where the side turns over into the top */
  belt: number
  /** y on the centreline */
  top: number
  /** half-width of the roof or bonnet edge */
  topWidth: number
  /** how far the shoulder sits inside the widest point */
  tumble?: number
  /** how far the bottom edge tucks in from the widest point */
  sill?: number
  /** where the widest point sits, 0 at the floor and 1 at the shoulder */
  waist?: number
  /** 0..1, how sharply the side turns over at the shoulder (1 is crisp) */
  crease?: number
}

type NumericKey = Exclude<keyof StationKey, 'z'>
const DEFAULTS: Required<Pick<StationKey, 'tumble' | 'sill' | 'waist' | 'crease'>> = {
  tumble: 0.04,
  sill: 0.06,
  waist: 0.38,
  crease: 0.35,
}

export interface Arch {
  /** wheel centre along the car */
  z: number
  /** wheel centre height */
  y: number
  /** radius of the opening */
  radius: number
  /** extra half-width over the wheel (a flared wheel arch) */
  flare?: number
  /** how far along the car the flare blends out, beyond the opening */
  flareSpread?: number
}

/** Which material a triangle of the body uses. */
export type Zone = 'paint' | 'glass' | 'under' | 'trim'
export const ZONES: Zone[] = ['paint', 'glass', 'under', 'trim']

/** Ring segments, bottom centre to top centre. */
export const SEGMENT = { bottom: 0, lower: 1, upper: 2, glass: 3, top: 4 } as const
export type Segment = (typeof SEGMENT)[keyof typeof SEGMENT]

export interface LoftOptions {
  keys: StationKey[]
  arches?: Arch[]
  /** extra stations that must exist exactly (window edges, pillars) */
  features?: number[]
  /** ring samples per segment, bottom to top */
  samples?: [number, number, number, number, number]
  /** base spacing between stations, metres */
  step?: number
  /** decide the material of a quad from its segment and the z of its middle */
  zone?: (segment: Segment, z: number, t: number) => Zone
  /** close the ends with flat caps */
  caps?: boolean
  /** material of the end caps (default trim) */
  capZone?: { front?: Zone; rear?: Zone }
}

export interface Loft {
  geometry: BufferGeometry
  /** evaluate the surface: z along the car, s from 0 (bottom centre) to 1 (top centre) on the +x side */
  point: (z: number, s: number, side?: 1 | -1) => Vector3
  section: (z: number) => Required<StationKey>
  zMin: number
  zMax: number
}

// --- Monotone cubic interpolation (Fritsch-Carlson) -----------------------------------

function monotone(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length
  if (n === 1) return () => ys[0]
  const d: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i += 1) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  m.push(d[0])
  for (let i = 1; i < n - 1; i += 1) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2)
  m.push(d[n - 2])
  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const a = m[i] / d[i]
    const b = m[i + 1] / d[i]
    const h = a * a + b * b
    if (h > 9) {
      const t = 3 / Math.sqrt(h)
      m[i] = t * a * d[i]
      m[i + 1] = t * b * d[i]
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0]
    if (x >= xs[n - 1]) return ys[n - 1]
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i += 1
    const h = xs[i + 1] - xs[i]
    const t = (x - xs[i]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    )
  }
}

// --- Cross-section --------------------------------------------------------------------

interface P {
  x: number
  y: number
}

function bezier(a: P, b: P, c: P, d: P, t: number): P {
  const u = 1 - t
  const w0 = u * u * u
  const w1 = 3 * u * u * t
  const w2 = 3 * u * t * t
  const w3 = t * t * t
  return { x: w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x, y: w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y }
}

function norm(x: number, y: number): P {
  const l = Math.hypot(x, y) || 1
  return { x: x / l, y: y / l }
}

/** The five feature points of a half section and the tangent at each, bottom to top. */
function joints(s: Required<StationKey>): { p: P[]; t: P[]; k: number[] } {
  const waistY = s.floor + (s.belt - s.floor) * s.waist
  const p: P[] = [
    { x: 0, y: s.floor },
    { x: Math.max(0, s.width - s.sill), y: s.floor },
    { x: s.width, y: waistY },
    { x: Math.max(0, s.width - s.tumble), y: s.belt },
    { x: Math.min(s.topWidth, Math.max(0, s.width - s.tumble)), y: Math.max(s.belt, s.top - 0.012) },
    { x: 0, y: s.top },
  ]
  const t: P[] = [
    { x: 1, y: 0 },
    norm(p[2].x - p[0].x, p[2].y - p[0].y),
    norm(p[3].x - p[1].x, p[3].y - p[1].y),
    norm(p[4].x - p[2].x, p[4].y - p[2].y),
    norm(p[5].x - p[3].x, (p[5].y - p[3].y) * 0.35),
    { x: -1, y: 0 },
  ]
  // Handle length as a share of each segment's chord: a crisp shoulder has short handles.
  const crisp = 0.4 - 0.28 * s.crease
  const k = [0.4, 0.38, crisp, crisp, 0.4, 0.4]
  return { p, t, k }
}

function segmentPoint(j: ReturnType<typeof joints>, seg: number, t: number): P {
  const a = j.p[seg]
  const d = j.p[seg + 1]
  const chord = Math.hypot(d.x - a.x, d.y - a.y)
  if (chord < 1e-6) return { x: a.x, y: a.y }
  const ha = j.k[seg] * chord
  const hd = j.k[seg + 1] * chord
  const b = { x: a.x + j.t[seg].x * ha, y: a.y + j.t[seg].y * ha }
  const c = { x: d.x - j.t[seg + 1].x * hd, y: d.y - j.t[seg + 1].y * hd }
  return bezier(a, b, c, d, t)
}

// --- Loft -------------------------------------------------------------------------------

export function loft(options: LoftOptions): Loft {
  const keys = [...options.keys].sort((a, b) => a.z - b.z)
  const arches = options.arches ?? []
  const samples = options.samples ?? [5, 6, 7, 6, 9]
  const step = options.step ?? 0.05
  const zoneOf = options.zone ?? ((segment: Segment) => (segment === SEGMENT.bottom ? 'under' : 'paint'))

  const zs = keys.map((key) => key.z)
  const fields: NumericKey[] = ['floor', 'width', 'belt', 'top', 'topWidth', 'tumble', 'sill', 'waist', 'crease']
  const interp = {} as Record<NumericKey, (z: number) => number>
  for (const field of fields) {
    const values = keys.map((key) => (key[field] ?? DEFAULTS[field as keyof typeof DEFAULTS]) as number)
    interp[field] = monotone(zs, values)
  }

  const zMin = zs[0]
  const zMax = zs[zs.length - 1]

  function archLift(z: number): number {
    let lift = -Infinity
    for (const arch of arches) {
      const dz = z - arch.z
      if (Math.abs(dz) < arch.radius) lift = Math.max(lift, arch.y + Math.sqrt(arch.radius * arch.radius - dz * dz))
    }
    return lift
  }

  function flare(z: number): number {
    let extra = 0
    for (const arch of arches) {
      if (!arch.flare) continue
      const spread = arch.radius + (arch.flareSpread ?? 0.45)
      const dz = Math.abs(z - arch.z) / spread
      if (dz < 1) extra = Math.max(extra, arch.flare * 0.5 * (1 + Math.cos(Math.PI * dz)))
    }
    return extra
  }

  function section(z: number): Required<StationKey> {
    const s = {} as Required<StationKey>
    s.z = z
    for (const field of fields) s[field] = interp[field](z)
    const extra = flare(z)
    s.width += extra
    s.tumble += extra * 0.9 // a flare bulges the side, not the shoulder line
    const lift = archLift(z)
    if (lift > s.floor) s.floor = Math.min(lift, s.belt - 0.02)
    return s
  }

  // Stations: an even base spacing, denser around the wheel openings, plus every
  // feature edge exactly, so window and trim edges are straight.
  const stationSet = new Set<number>()
  const count = Math.max(2, Math.round((zMax - zMin) / step))
  for (let i = 0; i <= count; i += 1) stationSet.add(zMin + ((zMax - zMin) * i) / count)
  for (const arch of arches) {
    const n = 28
    for (let i = 0; i <= n; i += 1) {
      const a = -Math.PI / 2 + (Math.PI * i) / n
      stationSet.add(arch.z + Math.sin(a) * arch.radius)
    }
    stationSet.add(arch.z - arch.radius - 0.004)
    stationSet.add(arch.z + arch.radius + 0.004)
  }
  for (const z of options.features ?? []) stationSet.add(z)
  for (const z of zs) stationSet.add(z)
  const stations = [...stationSet]
    .filter((z) => z >= zMin - 1e-6 && z <= zMax + 1e-6)
    .sort((a, b) => a - b)
    .filter((z, i, all) => i === 0 || z - all[i - 1] > 0.0015)

  const half = samples.reduce((sum, n) => sum + n, 0) + 1 // points from bottom centre to top centre
  const segOfIndex: number[] = []
  const tOfIndex: number[] = []
  samples.forEach((n, seg) => {
    for (let i = 0; i < n; i += 1) {
      segOfIndex.push(seg)
      tOfIndex.push(i / n)
    }
  })
  segOfIndex.push(samples.length - 1)
  tOfIndex.push(1)
  const ring = 2 * (half - 1) // closed loop: right half, then the mirrored left half

  function halfPoint(s: Required<StationKey>, index: number): P {
    const j = joints(s)
    return segmentPoint(j, segOfIndex[index], tOfIndex[index])
  }

  const positions: number[] = []
  const uvs: number[] = []
  const length = zMax - zMin
  for (const z of stations) {
    const s = section(z)
    const halfPts: P[] = []
    for (let i = 0; i < half; i += 1) halfPts.push(halfPoint(s, i))
    // Arc length along the half section, for the u coordinate.
    const arc: number[] = [0]
    for (let i = 1; i < half; i += 1)
      arc.push(arc[i - 1] + Math.hypot(halfPts[i].x - halfPts[i - 1].x, halfPts[i].y - halfPts[i - 1].y))
    const total = arc[half - 1] || 1
    for (let k = 0; k < ring; k += 1) {
      const right = k < half
      const i = right ? k : ring - k
      const point = halfPts[i]
      positions.push(right ? point.x : -point.x, point.y, z)
      const u = arc[i] / total / 2
      uvs.push(right ? u : 1 - u, (z - zMin) / length)
    }
  }

  // Triangles, sorted into one index list per zone so each zone is one draw group.
  const lists: Record<Zone, number[]> = { paint: [], glass: [], under: [], trim: [] }
  for (let si = 0; si < stations.length - 1; si += 1) {
    const zMid = (stations[si] + stations[si + 1]) / 2
    for (let k = 0; k < ring; k += 1) {
      const k2 = (k + 1) % ring
      const right = k < half - 1
      // Half index of the lower edge of this quad (the left side runs top to bottom).
      const i = right ? k : k2 === 0 ? 0 : ring - k2
      const seg = segOfIndex[Math.min(i, half - 2)] as Segment
      const zone = zoneOf(seg, zMid, tOfIndex[Math.min(i, half - 2)])
      const a = si * ring + k
      const b = si * ring + k2
      const c = (si + 1) * ring + k
      const d = (si + 1) * ring + k2
      // Outward winding: the ring runs anticlockwise seen from the nose (+z).
      lists[zone].push(a, b, c, b, d, c)
    }
  }

  // Flat end caps with their own vertices, so the edge stays crisp.
  if (options.caps !== false) {
    for (const [end, si] of [
      [-1, 0],
      [1, stations.length - 1],
    ] as const) {
      const base = positions.length / 3
      let cx = 0
      let cy = 0
      for (let k = 0; k < ring; k += 1) {
        const o = (si * ring + k) * 3
        positions.push(positions[o], positions[o + 1], positions[o + 2])
        uvs.push(0.5, end < 0 ? 0 : 1)
        cx += positions[o]
        cy += positions[o + 1]
      }
      const centre = positions.length / 3
      positions.push(cx / ring, cy / ring, stations[si])
      uvs.push(0.5, end < 0 ? 0 : 1)
      const capList = lists[(end > 0 ? options.capZone?.front : options.capZone?.rear) ?? 'trim']
      for (let k = 0; k < ring; k += 1) {
        const k2 = (k + 1) % ring
        if (end > 0) capList.push(base + k, base + k2, centre)
        else capList.push(base + k2, base + k, centre)
      }
    }
  }

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  const index: number[] = []
  ZONES.forEach((zone, materialIndex) => {
    const list = lists[zone]
    if (!list.length) return
    geometry.addGroup(index.length, list.length, materialIndex)
    for (const value of list) index.push(value)
  })
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  function point(z: number, s: number, side: 1 | -1 = 1): Vector3 {
    const sec = section(Math.min(zMax, Math.max(zMin, z)))
    const f = Math.min(1, Math.max(0, s)) * (half - 1)
    const i = Math.min(half - 2, Math.floor(f))
    const a = halfPoint(sec, i)
    const b = halfPoint(sec, i + 1)
    const t = f - i
    return new Vector3(side * (a.x + (b.x - a.x) * t), a.y + (b.y - a.y) * t, z)
  }

  return { geometry, point, section, zMin, zMax }
}

/** Ring parameter s (0 bottom centre, 1 top centre) of the start of a segment. */
export function segmentStart(samples: number[], segment: number): number {
  const half = samples.reduce((sum, n) => sum + n, 0)
  let before = 0
  for (let i = 0; i < segment; i += 1) before += samples[i]
  return before / half
}
