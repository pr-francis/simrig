/**
 * GT3: an original mid-engine GT racer. Cab-forward cabin, wide hips over the rear
 * wheels, a splitter and diffuser, and a wing on swan-neck mounts. The livery is a
 * dark lower body with a slash across the doors.
 */
import { CylinderGeometry, Matrix4 } from 'three'
import { loft, SEGMENT, type StationKey } from './loft'
import { planPlate, sidePlate, tube, wingElement, blob, mirrorX } from './parts'
import { bodyMesh, tub, type CarDesign } from './design'

const R = 0.355 // tyre radius
const FRONT_Z = 1.4
const REAR_Z = -1.27

const KEYS: StationKey[] = [
  { z: -2.3, floor: 0.3, width: 0.76, belt: 0.82, top: 0.86, topWidth: 0.66, tumble: 0.06, sill: 0.06, waist: 0.5, crease: 0.75 },
  { z: -2.22, floor: 0.25, width: 0.82, belt: 0.88, top: 0.91, topWidth: 0.72, tumble: 0.07, sill: 0.06, waist: 0.48, crease: 0.75 },
  { z: -1.8, floor: 0.11, width: 0.86, belt: 0.91, top: 0.92, topWidth: 0.7, tumble: 0.1, sill: 0.07, waist: 0.42, crease: 0.65 },
  { z: -1.27, floor: 0.1, width: 0.87, belt: 0.92, top: 0.93, topWidth: 0.64, tumble: 0.12, sill: 0.08, waist: 0.4, crease: 0.6 },
  { z: -0.95, floor: 0.1, width: 0.87, belt: 0.9, top: 0.97, topWidth: 0.58, tumble: 0.14, sill: 0.09, waist: 0.4, crease: 0.55 },
  { z: -0.6, floor: 0.1, width: 0.86, belt: 0.89, top: 1.12, topWidth: 0.52, tumble: 0.2, sill: 0.1, waist: 0.38, crease: 0.5 },
  { z: -0.3, floor: 0.1, width: 0.86, belt: 0.87, top: 1.17, topWidth: 0.5, tumble: 0.22, sill: 0.1, waist: 0.38, crease: 0.5 },
  { z: 0.15, floor: 0.1, width: 0.86, belt: 0.85, top: 1.15, topWidth: 0.5, tumble: 0.22, sill: 0.1, waist: 0.38, crease: 0.5 },
  { z: 0.5, floor: 0.1, width: 0.86, belt: 0.83, top: 0.99, topWidth: 0.56, tumble: 0.17, sill: 0.1, waist: 0.4, crease: 0.5 },
  { z: 0.85, floor: 0.1, width: 0.86, belt: 0.81, top: 0.79, topWidth: 0.64, tumble: 0.11, sill: 0.09, waist: 0.42, crease: 0.55 },
  { z: 1.1, floor: 0.1, width: 0.86, belt: 0.79, top: 0.73, topWidth: 0.7, tumble: 0.09, sill: 0.08, waist: 0.42, crease: 0.6 },
  { z: 1.6, floor: 0.09, width: 0.86, belt: 0.74, top: 0.67, topWidth: 0.72, tumble: 0.08, sill: 0.08, waist: 0.42, crease: 0.6 },
  { z: 2.0, floor: 0.09, width: 0.84, belt: 0.63, top: 0.59, topWidth: 0.72, tumble: 0.07, sill: 0.08, waist: 0.45, crease: 0.55 },
  { z: 2.22, floor: 0.1, width: 0.79, belt: 0.48, top: 0.5, topWidth: 0.68, tumble: 0.06, sill: 0.09, waist: 0.48, crease: 0.4 },
  { z: 2.32, floor: 0.13, width: 0.67, belt: 0.36, top: 0.39, topWidth: 0.56, tumble: 0.06, sill: 0.12, waist: 0.5, crease: 0.3 },
]

export const gt: CarDesign = {
  id: 'gt',
  size: { length: 4.75, height: 1.42, width: 2.05 },
  palette: ['#f5a623', '#101418', '#e8e8e8'],
  rim: '#3a3f46',
  rimRoughness: 0.28,
  caliper: '#e8e8e8',
  finish: { metalness: 0.25, roughness: 0.32 },
  livery: {
    id: 'gt-slash',
    glsl: /* glsl */ `
      float s = abs(p.x);
      float sideFacing = smoothstep(0.35, 0.6, abs(n.x));
      // Dark lower body; its edge climbs from the nose towards the tail.
      float edge = 0.31 + 0.17 * clamp((1.3 - p.z) / 3.4, 0.0, 1.0);
      float lower = 1.0 - aa(edge, p.y);
      // Two slashes across the doors, rising towards the back.
      float k = p.y + 0.42 * p.z;
      float doors = band(p.z, -1.05, 1.15) * aa(edge + 0.01, p.y) * (1.0 - aa(0.84, p.y));
      float slash = band(k, 0.88, 0.99) * doors;
      float pin = band(k, 1.025, 1.05) * doors;
      // Satin black: bonnet vents, engine louvres, the side intake, the front intake.
      float vent = box(vec2(s, p.z), vec2(0.27, 1.78), vec2(0.13, 0.15), 0.03) * step(0.55, n.y);
      float louvre = box(vec2(s, p.z), vec2(0.0, -1.55), vec2(0.42, 0.32), 0.04) * step(0.7, n.y);
      louvre *= 0.35 + 0.65 * step(0.5, fract(p.z * 22.0));
      float intake = box(vec2(p.z + 0.35 * (p.y - 0.55), p.y), vec2(-0.7, 0.55), vec2(0.2, 0.15), 0.05) * sideFacing;
      float nose = step(0.35, n.z) * (1.0 - aa(0.36, p.y)) * aa(1.95, p.z);
      // Door shut lines.
      float shut = (band(p.z, 0.615, 0.622) + band(p.z, -0.452, -0.445)) * band(p.y, 0.2, 0.84) * sideFacing;
      shut = max(shut, band(p.y, 0.205, 0.212) * band(p.z, -0.45, 0.62) * sideFacing);
      return vec4(lower, max(slash, pin), 0.0, max(max(vent, louvre), max(max(intake, nose), shut * 0.85)));
    `,
  },
  wheels: [
    { x: 0.835, z: FRONT_Z, steers: true, spec: { radius: R, width: 0.3, rim: 0.235, spokes: 10, style: 'split', dish: 0.04 } },
    { x: 0.845, z: REAR_Z, spec: { radius: R + 0.005, width: 0.33, rim: 0.235, spokes: 10, style: 'split', dish: 0.05 } },
  ],
  body(materials, bin, group) {
    const body = loft({
      keys: KEYS,
      arches: [
        { z: FRONT_Z, y: R, radius: R + 0.04, flare: 0.135, flareSpread: 0.5 },
        { z: REAR_Z, y: R, radius: R + 0.045, flare: 0.14, flareSpread: 0.8 },
      ],
      features: [-0.98, -0.64, -0.6, 0.18, 0.8, 0.83],
      capZone: { rear: 'paint', front: 'trim' },
      zone(segment, z, t) {
        if (segment === SEGMENT.bottom) return 'under'
        if (segment === SEGMENT.glass && z > -0.6 && z < 0.8 && t > 0.1 && t < 0.84) return 'glass'
        if (segment === SEGMENT.top && z > 0.18 && z < 0.83 && t > 0.12) return 'glass'
        if (segment === SEGMENT.top && z > -0.98 && z < -0.64 && t > 0.2) return 'glass'
        return 'paint'
      },
    })
    group.add(bodyMesh(body, materials))

    tub(bin, materials, { width: 1.25, length: 3.9, y0: 0.08, y1: 0.42 })

    // Splitter, side skirts and diffuser in carbon.
    bin.add(
      materials.under,
      planPlate(
        [
          [-0.94, 1.95],
          [0.94, 1.95],
          [0.95, 2.28],
          [0.86, 2.39],
          [-0.86, 2.39],
          [-0.95, 2.28],
        ],
        0.02,
        0.075,
      ),
    )
    for (const side of [1, -1]) {
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [-0.86, 0.07],
            [0.98, 0.07],
            [0.96, 0.16],
            [-0.84, 0.16],
          ],
          0.05,
          side * 0.915,
        ),
      )
      // Canards on the front corners.
      bin.add(
        materials.carbon,
        planPlate(
          [
            [side * 0.78, 2.12],
            [side * 0.96, 2.02],
            [side * 0.98, 2.1],
            [side * 0.86, 2.24],
          ],
          0.012,
          0.42,
          0.002,
        ),
      )
    }
    for (const x of [-0.62, -0.28, 0.28, 0.62]) {
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [-2.36, 0.06],
            [-1.95, 0.06],
            [-2.36, 0.29],
          ],
          0.012,
          x,
          0.002,
        ),
      )
    }

    // Rear wing on swan-neck mounts, with endplates.
    bin.add(materials.carbon, wingElement({ span: 1.8, chord: 0.36, lead: -1.95, y: 1.3, angle: 0.14, camber: 0.08, thickness: 0.1 }))
    bin.add(materials.carbon, wingElement({ span: 1.8, chord: 0.14, lead: -2.27, y: 1.37, angle: 0.55, camber: 0.06, thickness: 0.08 }))
    for (const side of [1, -1]) {
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [-2.47, 1.12],
            [-1.9, 1.16],
            [-1.88, 1.4],
            [-2.47, 1.48],
          ],
          0.012,
          side * 0.906,
          0.003,
        ),
      )
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [-1.72, 0.95],
            [-1.6, 0.95],
            [-1.92, 1.36],
            [-2.08, 1.36],
            [-2.08, 1.3],
            [-1.95, 1.3],
          ],
          0.016,
          side * 0.36,
          0.003,
        ),
      )
    }

    // Mirrors on short stalks.
    const mirror = blob([0.1, 0.055, 0.075])
    mirror.translate(0.99, 0.94, 0.6)
    const stalk = tube(
      [
        [0.84, 0.86, 0.66],
        [0.92, 0.92, 0.63],
        [0.97, 0.93, 0.61],
      ],
      0.012,
      8,
      6,
    )
    for (const g of [mirror, stalk]) {
      bin.add(materials.carbon, g.clone())
      bin.add(materials.carbon, mirrorX(g))
    }

    // Lamp blades that follow the front wings, and a full-width tail light.
    for (const side of [1, -1] as const) {
      const pts: [number, number, number][] = []
      for (let i = 0; i <= 10; i += 1) {
        const z = 2.27 - i * 0.03
        const p = body.point(z, 0.43 + i * 0.008, side)
        pts.push([p.x + side * 0.006, p.y + 0.006, p.z + 0.012])
      }
      bin.add(materials.lamp, tube(pts, 0.022, 20, 8))
    }
    bin.add(
      materials.tail,
      tube(
        [
          [-0.66, 0.76, -2.303],
          [0, 0.78, -2.306],
          [0.66, 0.76, -2.303],
        ],
        0.014,
        24,
        6,
      ),
    )

    // Twin exhausts in the diffuser.
    for (const x of [-0.13, 0.13]) {
      const pipe = new CylinderGeometry(0.045, 0.05, 0.14, 20, 1, true)
      bin.add(materials.disc, pipe, new Matrix4().makeTranslation(x, 0.34, -2.32).multiply(new Matrix4().makeRotationX(Math.PI / 2)))
    }
  },
}
