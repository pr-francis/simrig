/**
 * LMP2: an original closed-cockpit endurance prototype. A low nose between raised front
 * fenders, a narrow canopy with a roof scoop, a shark fin down the engine cover and a
 * wide wing between the rear fenders. The livery is a white blade along the sides.
 */
import { loft, SEGMENT, type StationKey } from './loft'
import { blob, mirrorX, planPlate, sidePlate, tube, wingElement } from './parts'
import { bodyMesh, tub, type CarDesign } from './design'

const R = 0.355
const FRONT_Z = 1.45
const REAR_Z = -1.45

const KEYS: StationKey[] = [
  { z: -2.34, floor: 0.3, width: 0.78, belt: 0.79, top: 0.77, topWidth: 0.5, tumble: 0.06, sill: 0.05, waist: 0.55, crease: 0.8 },
  { z: -2.18, floor: 0.2, width: 0.85, belt: 0.85, top: 0.8, topWidth: 0.48, tumble: 0.08, sill: 0.05, waist: 0.5, crease: 0.8 },
  { z: -1.45, floor: 0.09, width: 0.86, belt: 0.87, top: 0.8, topWidth: 0.42, tumble: 0.11, sill: 0.06, waist: 0.42, crease: 0.75 },
  { z: -0.9, floor: 0.08, width: 0.84, belt: 0.76, top: 0.86, topWidth: 0.34, tumble: 0.3, sill: 0.07, waist: 0.4, crease: 0.6 },
  { z: -0.5, floor: 0.08, width: 0.82, belt: 0.68, top: 1.0, topWidth: 0.35, tumble: 0.41, sill: 0.08, waist: 0.4, crease: 0.55 },
  { z: 0.0, floor: 0.08, width: 0.82, belt: 0.66, top: 1.06, topWidth: 0.36, tumble: 0.43, sill: 0.08, waist: 0.4, crease: 0.55 },
  { z: 0.45, floor: 0.08, width: 0.82, belt: 0.65, top: 1.0, topWidth: 0.36, tumble: 0.43, sill: 0.08, waist: 0.4, crease: 0.55 },
  { z: 0.85, floor: 0.08, width: 0.82, belt: 0.66, top: 0.78, topWidth: 0.3, tumble: 0.36, sill: 0.08, waist: 0.4, crease: 0.55 },
  { z: 1.1, floor: 0.08, width: 0.84, belt: 0.73, top: 0.58, topWidth: 0.42, tumble: 0.1, sill: 0.08, waist: 0.4, crease: 0.7 },
  { z: 1.45, floor: 0.09, width: 0.86, belt: 0.78, top: 0.5, topWidth: 0.5, tumble: 0.08, sill: 0.07, waist: 0.42, crease: 0.75 },
  { z: 1.9, floor: 0.09, width: 0.84, belt: 0.66, top: 0.42, topWidth: 0.52, tumble: 0.07, sill: 0.07, waist: 0.45, crease: 0.7 },
  { z: 2.2, floor: 0.1, width: 0.8, belt: 0.48, top: 0.34, topWidth: 0.54, tumble: 0.06, sill: 0.08, waist: 0.48, crease: 0.6 },
  { z: 2.36, floor: 0.12, width: 0.7, belt: 0.32, top: 0.28, topWidth: 0.5, tumble: 0.06, sill: 0.1, waist: 0.5, crease: 0.5 },
]

export const prototype: CarDesign = {
  id: 'prototype',
  size: { length: 4.85, height: 1.14, width: 2.0 },
  palette: ['#0090ff', '#0b0d12', '#ffffff'],
  rim: '#1a1c20',
  rimRoughness: 0.3,
  caliper: '#f2f2ee',
  finish: { metalness: 0.3, roughness: 0.3 },
  livery: {
    id: 'prototype-blade',
    glsl: /* glsl */ `
      float s = abs(p.x);
      float sideFacing = smoothstep(0.3, 0.6, abs(n.x));
      // Dark lower body.
      float edge = 0.27 + 0.1 * smoothstep(1.0, -2.0, p.z);
      float lower = 1.0 - aa(edge, p.y);
      // A white blade along each side with a pinstripe under it.
      float c = p.y - (0.46 + 0.05 * sin(p.z * 1.3 + 0.4));
      float blade = band(c, 0.0, 0.075) * band(p.z, -1.95, 1.85) * sideFacing;
      float pin = band(c, -0.05, -0.034) * band(p.z, -1.7, 1.5) * sideFacing;
      // Dark canopy roof, and vents on top of the front fenders.
      float roof = aa(1.02, p.y) * band(p.z, -0.65, 0.45);
      float vent = box(vec2(s, p.z), vec2(0.64, 1.12), vec2(0.11, 0.15), 0.04) * step(0.6, n.y);
      float nose = step(0.35, n.z) * (1.0 - aa(0.25, p.y));
      return vec4(max(lower, roof), max(blade, pin), 0.0, max(vent, nose));
    `,
  },
  wheels: [
    { x: 0.81, z: FRONT_Z, steers: true, spec: { radius: R, width: 0.3, rim: 0.24, spokes: 5, style: 'blade', dish: 0.05 } },
    { x: 0.815, z: REAR_Z, spec: { radius: R + 0.005, width: 0.34, rim: 0.24, spokes: 5, style: 'blade', dish: 0.06 } },
  ],
  body(materials, bin, group) {
    const body = loft({
      keys: KEYS,
      arches: [
        { z: FRONT_Z, y: R, radius: R + 0.045, flare: 0.08, flareSpread: 0.45 },
        { z: REAR_Z, y: R, radius: R + 0.05, flare: 0.09, flareSpread: 0.55 },
      ],
      features: [-0.45, 0.42, 0.8, 0.85],
      capZone: { rear: 'paint', front: 'trim' },
      zone(segment, z, t) {
        if (segment === SEGMENT.bottom) return 'under'
        if (segment === SEGMENT.glass && z > -0.45 && z < 0.8 && t > 0.14 && t < 0.86) return 'glass'
        if (segment === SEGMENT.top && z > 0.42 && z < 0.85 && t > 0.1) return 'glass'
        return 'paint'
      },
    })
    group.add(bodyMesh(body, materials))
    tub(bin, materials, { width: 1.3, length: 4.2, y0: 0.07, y1: 0.4 })

    // Roof scoop and shark fin.
    const scoop = blob([0.1, 0.07, 0.34], 20, 12)
    scoop.translate(0, 1.04, -0.2)
    bin.add(materials.paint, scoop)
    bin.add(
      materials.paint,
      sidePlate(
        [
          [-0.42, 1.03],
          [-2.22, 0.8],
          [-2.26, 1.04],
          [-0.6, 1.08],
        ],
        0.014,
        0,
        0.003,
      ),
    )

    // Splitter and dive planes.
    bin.add(
      materials.under,
      planPlate(
        [
          [-0.92, 1.95],
          [0.92, 1.95],
          [0.92, 2.36],
          [0.8, 2.46],
          [-0.8, 2.46],
          [-0.92, 2.36],
        ],
        0.022,
        0.07,
      ),
    )
    for (const side of [1, -1]) {
      bin.add(
        materials.carbon,
        planPlate(
          [
            [side * 0.8, 2.0],
            [side * 0.95, 1.92],
            [side * 0.97, 2.02],
            [side * 0.86, 2.14],
          ],
          0.012,
          0.36,
          0.002,
        ),
      )
    }

    // Wide rear wing between the fenders.
    bin.add(materials.carbon, wingElement({ span: 1.64, chord: 0.32, lead: -2.08, y: 0.99, angle: 0.1, camber: 0.07, thickness: 0.1 }))
    for (const side of [1, -1]) {
      bin.add(
        materials.paint,
        sidePlate(
          [
            [-2.5, 0.7],
            [-2.02, 0.79],
            [-2.0, 1.12],
            [-2.5, 1.14],
          ],
          0.014,
          side * 0.83,
          0.003,
        ),
      )
    }

    // Diffuser strakes.
    for (const x of [-0.55, -0.2, 0.2, 0.55]) {
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [-2.4, 0.06],
            [-2.0, 0.06],
            [-2.4, 0.28],
          ],
          0.012,
          x,
          0.002,
        ),
      )
    }

    // Mirrors on the front fenders.
    const mirror = blob([0.085, 0.045, 0.06])
    mirror.translate(0.69, 0.9, 0.98)
    const stalk = tube(
      [
        [0.66, 0.78, 1.0],
        [0.68, 0.85, 0.99],
        [0.69, 0.88, 0.98],
      ],
      0.011,
      6,
      6,
    )
    for (const g of [mirror, stalk]) {
      bin.add(materials.carbon, g.clone())
      bin.add(materials.carbon, mirrorX(g))
    }

    // Light blades on the fender fronts and a tail light bar.
    for (const side of [1, -1] as const) {
      const pts: [number, number, number][] = []
      for (let i = 0; i <= 8; i += 1) {
        const p = body.point(2.14 - i * 0.025, 0.36 + i * 0.022, side)
        pts.push([p.x + side * 0.006, p.y + 0.004, p.z + 0.012])
      }
      bin.add(materials.lamp, tube(pts, 0.02, 16, 8))
    }
    bin.add(
      materials.tail,
      tube(
        [
          [-0.66, 0.7, -2.343],
          [0, 0.72, -2.346],
          [0.66, 0.7, -2.343],
        ],
        0.013,
        24,
        6,
      ),
    )
  },
}
