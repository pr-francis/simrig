/**
 * Concept GT: an original front-engine fastback grand tourer. A long bonnet, a cabin set
 * back over the rear wheels, a ducktail, full-width light bars front and back, and
 * turbine wheels. The livery is two-tone with a pinstripe along the shoulder.
 */
import { BufferGeometry } from 'three'
import { loft, SEGMENT, type StationKey } from './loft'
import { blob, mirrorX, sidePlate, tube } from './parts'
import { bodyMesh, tub, type CarDesign } from './design'

const R = 0.355
const FRONT_Z = 1.35
const REAR_Z = -1.4

const KEYS: StationKey[] = [
  { z: -2.32, floor: 0.33, width: 0.7, belt: 0.86, top: 0.9, topWidth: 0.56, tumble: 0.06, sill: 0.06, waist: 0.5, crease: 0.8 },
  { z: -2.18, floor: 0.24, width: 0.81, belt: 0.92, top: 0.99, topWidth: 0.6, tumble: 0.07, sill: 0.06, waist: 0.48, crease: 0.8 },
  { z: -1.9, floor: 0.14, width: 0.87, belt: 0.92, top: 0.98, topWidth: 0.58, tumble: 0.12, sill: 0.07, waist: 0.44, crease: 0.7 },
  { z: -1.4, floor: 0.13, width: 0.87, belt: 0.9, top: 1.03, topWidth: 0.52, tumble: 0.17, sill: 0.08, waist: 0.42, crease: 0.65 },
  { z: -0.9, floor: 0.13, width: 0.87, belt: 0.88, top: 1.15, topWidth: 0.48, tumble: 0.22, sill: 0.09, waist: 0.4, crease: 0.6 },
  { z: -0.4, floor: 0.13, width: 0.87, belt: 0.87, top: 1.23, topWidth: 0.48, tumble: 0.24, sill: 0.09, waist: 0.4, crease: 0.6 },
  { z: 0.05, floor: 0.13, width: 0.87, belt: 0.87, top: 1.24, topWidth: 0.5, tumble: 0.24, sill: 0.09, waist: 0.4, crease: 0.6 },
  { z: 0.4, floor: 0.13, width: 0.87, belt: 0.86, top: 1.08, topWidth: 0.56, tumble: 0.2, sill: 0.09, waist: 0.4, crease: 0.6 },
  { z: 0.62, floor: 0.13, width: 0.87, belt: 0.86, top: 0.92, topWidth: 0.62, tumble: 0.14, sill: 0.09, waist: 0.42, crease: 0.65 },
  { z: 1.0, floor: 0.13, width: 0.87, belt: 0.84, top: 0.86, topWidth: 0.7, tumble: 0.1, sill: 0.09, waist: 0.42, crease: 0.7 },
  { z: 1.35, floor: 0.13, width: 0.87, belt: 0.82, top: 0.82, topWidth: 0.72, tumble: 0.09, sill: 0.09, waist: 0.42, crease: 0.7 },
  { z: 1.8, floor: 0.13, width: 0.86, belt: 0.76, top: 0.76, topWidth: 0.72, tumble: 0.08, sill: 0.09, waist: 0.44, crease: 0.7 },
  { z: 2.1, floor: 0.15, width: 0.8, belt: 0.62, top: 0.64, topWidth: 0.66, tumble: 0.07, sill: 0.1, waist: 0.46, crease: 0.65 },
  { z: 2.28, floor: 0.18, width: 0.7, belt: 0.5, top: 0.52, topWidth: 0.58, tumble: 0.07, sill: 0.11, waist: 0.48, crease: 0.6 },
  { z: 2.36, floor: 0.22, width: 0.56, belt: 0.42, top: 0.44, topWidth: 0.46, tumble: 0.06, sill: 0.12, waist: 0.5, crease: 0.5 },
]

export const concept: CarDesign = {
  id: 'concept',
  size: { length: 4.72, height: 1.25, width: 1.95 },
  palette: ['#d50000', '#c9c6bd', '#3a3c40'],
  rim: '#c3c8cf',
  rimRoughness: 0.22,
  caliper: '#d50000',
  finish: { metalness: 0.55, roughness: 0.28 },
  livery: {
    id: 'concept-two-tone',
    glsl: /* glsl */ `
      float s = abs(p.x);
      float sideFacing = smoothstep(0.35, 0.6, abs(n.x));
      // Dark sills and a dark floating roof.
      float sill = 1.0 - aa(0.27, p.y);
      float roof = aa(1.16, p.y) * band(p.z, -0.95, 0.3);
      // A pinstripe that follows the shoulder line.
      float shoulder = 0.845 + 0.05 * smoothstep(0.6, -1.9, p.z);
      float pin = band(p.y - shoulder, -0.007, 0.007) * band(p.z, -2.1, 2.05) * sideFacing;
      // Satin black: the front intake, the rear diffuser and a gill behind each front wheel.
      float intake = step(0.4, n.z) * (1.0 - aa(0.4, p.y));
      float diffuser = step(0.4, -n.z) * (1.0 - aa(0.46, p.y));
      float gill = box(vec2(p.z + 0.25 * p.y, p.y), vec2(1.0, 0.52), vec2(0.13, 0.05), 0.02) * sideFacing;
      return vec4(max(sill, roof), pin, 0.0, max(max(intake, diffuser), gill));
    `,
  },
  wheels: [
    { x: 0.83, z: FRONT_Z, steers: true, spec: { radius: R, width: 0.27, rim: 0.267, spokes: 14, style: 'turbine', dish: 0.03 } },
    { x: 0.835, z: REAR_Z, spec: { radius: R + 0.005, width: 0.31, rim: 0.267, spokes: 14, style: 'turbine', dish: 0.035 } },
  ],
  body(materials, bin, group) {
    const body = loft({
      keys: KEYS,
      arches: [
        { z: FRONT_Z, y: R, radius: R + 0.035, flare: 0.07, flareSpread: 0.55 },
        { z: REAR_Z, y: R, radius: R + 0.04, flare: 0.1, flareSpread: 0.75 },
      ],
      features: [-1.75, -1.3, -0.75, -0.36, -0.28, 0.08, 0.58, 0.6],
      capZone: { rear: 'paint', front: 'paint' },
      zone(segment, z, t) {
        if (segment === SEGMENT.bottom) return 'under'
        const pillar = z > -0.36 && z < -0.28
        if (segment === SEGMENT.glass && pillar && t > 0.1) return 'trim'
        if (segment === SEGMENT.glass && z > -1.3 && z < 0.58 && t > 0.1 && t < 0.86) return 'glass'
        if (segment === SEGMENT.top && z > 0.08 && z < 0.6 && t > 0.12) return 'glass'
        if (segment === SEGMENT.top && z > -1.75 && z < -0.75 && t > 0.16) return 'glass'
        return 'paint'
      },
    })
    group.add(bodyMesh(body, materials))
    tub(bin, materials, { width: 1.3, length: 3.9, y0: 0.12, y1: 0.45 })

    // Body-coloured mirrors.
    const mirror = blob([0.1, 0.05, 0.07])
    mirror.translate(0.98, 0.96, 0.46)
    const stalk = tube(
      [
        [0.8, 0.9, 0.5],
        [0.9, 0.94, 0.48],
        [0.95, 0.95, 0.47],
      ],
      0.012,
      8,
      6,
    )
    bin.add(materials.paint, mirror.clone())
    bin.add(materials.paint, mirrorX(mirror))
    bin.add(materials.carbon, stalk.clone())
    bin.add(materials.carbon, mirrorX(stalk))

    // Full-width light bars that wrap round the corners.
    function lightBar(zFront: number, y: number, depth: number, s: number, front: boolean): BufferGeometry {
      const pts: [number, number, number][] = []
      for (let i = 0; i <= 6; i += 1) {
        const p = body.point(zFront - (front ? 1 : -1) * (depth - (i * depth) / 6), s, -1)
        pts.push([p.x - 0.006, p.y, p.z + (front ? 0.006 : -0.006)])
      }
      const end = body.section(zFront)
      const half = Math.min(end.width, end.topWidth) * 0.92
      for (let i = 1; i < 8; i += 1) pts.push([-half + (2 * half * i) / 8, y, zFront + (front ? 0.004 : -0.004)])
      for (let i = 6; i >= 0; i -= 1) {
        const p = body.point(zFront - (front ? 1 : -1) * (depth - (i * depth) / 6), s, 1)
        pts.push([p.x + 0.006, p.y, p.z + (front ? 0.006 : -0.006)])
      }
      return tube(pts, 0.014, 64, 8)
    }
    bin.add(materials.lamp, lightBar(2.36, 0.39, 0.2, 0.5, true))
    bin.add(materials.tail, lightBar(-2.32, 0.84, 0.16, 0.6, false))

    // A thin lip under the nose.
    for (const side of [1, -1]) {
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [-0.95, 0.12],
            [0.95, 0.12],
            [0.93, 0.17],
            [-0.93, 0.17],
          ],
          0.03,
          side * 0.9,
        ),
      )
    }
  },
}
