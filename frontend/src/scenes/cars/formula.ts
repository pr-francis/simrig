/**
 * Formula Hybrid: an original open-wheel single-seater. A narrow survival cell and nose,
 * sidepods, a three-element front wing, a rear wing with a beam wing, a halo over the
 * cockpit and exposed suspension. The livery is a dark lower body with white streaks.
 */
import { BoxGeometry, Matrix4 } from 'three'
import { loft, SEGMENT, type StationKey } from './loft'
import { blob, mirrorX, planPlate, sidePlate, tube, wingElement } from './parts'
import { bodyMesh, type CarDesign } from './design'

const R = 0.36
const FRONT_Z = 1.82
const REAR_Z = -1.78
const FRONT_X = 0.8
const REAR_X = 0.78

const TUB: StationKey[] = [
  { z: -2.05, floor: 0.12, width: 0.1, belt: 0.38, top: 0.42, topWidth: 0.06, tumble: 0.02, sill: 0.02, waist: 0.5, crease: 0.3 },
  { z: -1.8, floor: 0.09, width: 0.13, belt: 0.42, top: 0.46, topWidth: 0.08, tumble: 0.03, sill: 0.03, waist: 0.5, crease: 0.3 },
  { z: -1.2, floor: 0.06, width: 0.2, belt: 0.52, top: 0.58, topWidth: 0.1, tumble: 0.04, sill: 0.04, waist: 0.45, crease: 0.3 },
  { z: -0.7, floor: 0.05, width: 0.27, belt: 0.62, top: 0.8, topWidth: 0.1, tumble: 0.06, sill: 0.05, waist: 0.42, crease: 0.3 },
  { z: -0.35, floor: 0.05, width: 0.32, belt: 0.64, top: 0.96, topWidth: 0.12, tumble: 0.07, sill: 0.05, waist: 0.42, crease: 0.3 },
  { z: -0.16, floor: 0.05, width: 0.36, belt: 0.64, top: 0.94, topWidth: 0.13, tumble: 0.07, sill: 0.05, waist: 0.42, crease: 0.35 },
  { z: -0.05, floor: 0.05, width: 0.37, belt: 0.63, top: 0.66, topWidth: 0.28, tumble: 0.06, sill: 0.05, waist: 0.42, crease: 0.5 },
  { z: 0.4, floor: 0.05, width: 0.37, belt: 0.62, top: 0.645, topWidth: 0.3, tumble: 0.06, sill: 0.05, waist: 0.42, crease: 0.5 },
  { z: 0.8, floor: 0.06, width: 0.33, belt: 0.6, top: 0.64, topWidth: 0.25, tumble: 0.05, sill: 0.05, waist: 0.42, crease: 0.45 },
  { z: 1.2, floor: 0.08, width: 0.25, belt: 0.52, top: 0.58, topWidth: 0.17, tumble: 0.04, sill: 0.04, waist: 0.45, crease: 0.35 },
  { z: 1.8, floor: 0.12, width: 0.17, belt: 0.42, top: 0.48, topWidth: 0.11, tumble: 0.03, sill: 0.03, waist: 0.48, crease: 0.3 },
  { z: 2.3, floor: 0.16, width: 0.12, belt: 0.32, top: 0.36, topWidth: 0.08, tumble: 0.02, sill: 0.02, waist: 0.5, crease: 0.3 },
  { z: 2.62, floor: 0.18, width: 0.08, belt: 0.25, top: 0.28, topWidth: 0.05, tumble: 0.02, sill: 0.02, waist: 0.5, crease: 0.3 },
]

const POD: StationKey[] = [
  { z: -1.32, floor: 0.08, width: 0.04, belt: 0.24, top: 0.26, topWidth: 0.03, tumble: 0.01, sill: 0.01, waist: 0.4, crease: 0.4 },
  { z: -0.8, floor: 0.08, width: 0.13, belt: 0.4, top: 0.42, topWidth: 0.1, tumble: 0.02, sill: 0.03, waist: 0.4, crease: 0.5 },
  { z: -0.2, floor: 0.08, width: 0.19, belt: 0.51, top: 0.53, topWidth: 0.15, tumble: 0.02, sill: 0.05, waist: 0.35, crease: 0.6 },
  { z: 0.5, floor: 0.08, width: 0.19, belt: 0.55, top: 0.57, topWidth: 0.15, tumble: 0.02, sill: 0.06, waist: 0.35, crease: 0.6 },
  { z: 0.72, floor: 0.1, width: 0.17, belt: 0.52, top: 0.54, topWidth: 0.13, tumble: 0.02, sill: 0.06, waist: 0.35, crease: 0.6 },
]

export const formula: CarDesign = {
  id: 'formula',
  size: { length: 5.6, height: 1.0, width: 2.0 },
  palette: ['#e10600', '#15151e', '#f2f2f2'],
  rim: '#16181b',
  rimRoughness: 0.35,
  caliper: '#e8e8e8',
  finish: { metalness: 0.2, roughness: 0.3 },
  livery: {
    id: 'formula-streak',
    glsl: /* glsl */ `
      float s = abs(p.x);
      // Dark lower bodywork, its edge rising from the nose to the sidepods.
      float edge = 0.3 + 0.13 * smoothstep(1.6, -0.6, p.z);
      float lower = 1.0 - aa(edge, p.y);
      // A white streak along each sidepod, rising towards the back.
      float k = p.y - 0.08 * p.z;
      float streak = band(k, 0.44, 0.475) * band(p.z, -1.1, 0.7) * step(0.26, s);
      // A white chevron on the nose and a spine down the engine cover.
      float chevron = band(s * 2.4 + p.z, 2.42, 2.5) * step(0.35, n.y) * band(p.z, 1.6, 2.6);
      float spine = band(s, 0.0, 0.028) * band(p.z, -1.95, -0.5) * step(0.4, n.y);
      // The driver's helmet: white with a dark visor.
      float helmet = 1.0 - aa(1.03, length((p - vec3(0.0, 0.71, 0.08)) / vec3(0.13, 0.135, 0.15)));
      float visor = helmet * band(p.y, 0.705, 0.765) * step(0.14, p.z);
      // The airbox mouth above the driver.
      float mouth = box(vec2(s, p.y), vec2(0.0, 0.86), vec2(0.09, 0.07), 0.04) * step(0.45, n.z) * band(p.z, -0.3, -0.05);
      return vec4(lower * (1.0 - helmet), max(streak, max(chevron, spine)) * (1.0 - helmet), helmet * (1.0 - visor), max(visor, mouth));
    `,
  },
  wheels: [
    { x: FRONT_X, z: FRONT_Z, steers: true, spec: { radius: R, width: 0.305, rim: 0.23, spokes: 1, style: 'disc', dish: 0.03 } },
    { x: REAR_X, z: REAR_Z, spec: { radius: R, width: 0.405, rim: 0.23, spokes: 1, style: 'disc', dish: 0.04 } },
  ],
  body(materials, bin, group) {
    const tub = loft({
      keys: TUB,
      step: 0.04,
      samples: [4, 5, 6, 4, 7],
      features: [-0.02, 0.62],
      zone(segment, z, t) {
        if (segment === SEGMENT.bottom) return 'under'
        // The cockpit opening reads as a dark well around the helmet.
        if (z > -0.02 && z < 0.62 && (segment === SEGMENT.top || (segment === SEGMENT.glass && t > 0.5))) return 'trim'
        return 'paint'
      },
    })
    group.add(bodyMesh(tub, materials))

    for (const side of [1, -1]) {
      const pod = loft({ keys: POD, step: 0.05, samples: [4, 5, 6, 3, 6], capZone: { front: 'trim', rear: 'paint' } })
      pod.geometry.translate(side * 0.47, 0, 0)
      group.add(bodyMesh(pod, materials))
    }

    // The floor.
    bin.add(
      materials.under,
      planPlate(
        [
          [-0.5, -1.6],
          [0.5, -1.6],
          [0.72, -1.3],
          [0.74, 0.85],
          [0.46, 1.25],
          [-0.46, 1.25],
          [-0.74, 0.85],
          [-0.72, -1.3],
        ],
        0.02,
        0.045,
      ),
    )

    // Front wing: three elements and the endplates.
    bin.add(materials.carbon, wingElement({ span: 1.84, chord: 0.3, lead: 2.78, y: 0.1, angle: 0.06, camber: 0.05, thickness: 0.08 }))
    bin.add(materials.paint, wingElement({ span: 1.84, chord: 0.18, lead: 2.52, y: 0.15, angle: 0.32, camber: 0.06, thickness: 0.08 }))
    bin.add(materials.carbon, wingElement({ span: 1.6, chord: 0.12, lead: 2.38, y: 0.21, angle: 0.58, camber: 0.06, thickness: 0.08 }))
    for (const side of [1, -1]) {
      bin.add(
        materials.carbon,
        sidePlate(
          [
            [2.82, 0.04],
            [2.26, 0.04],
            [2.26, 0.3],
            [2.6, 0.27],
          ],
          0.012,
          side * 0.925,
          0.003,
        ),
      )
    }

    // Rear wing, beam wing, endplates and the centre pylon.
    bin.add(materials.paint, wingElement({ span: 1.0, chord: 0.27, lead: -2.46, y: 0.82, angle: 0.12, camber: 0.08, thickness: 0.1 }))
    bin.add(materials.carbon, wingElement({ span: 1.0, chord: 0.17, lead: -2.67, y: 0.9, angle: 0.62, camber: 0.06, thickness: 0.08 }))
    bin.add(materials.carbon, wingElement({ span: 0.8, chord: 0.16, lead: -2.22, y: 0.43, angle: 0.22, camber: 0.05, thickness: 0.08 }))
    for (const side of [1, -1]) {
      bin.add(
        materials.paint,
        sidePlate(
          [
            [-2.42, 0.56],
            [-2.86, 0.58],
            [-2.86, 0.99],
            [-2.38, 0.96],
          ],
          0.014,
          side * 0.505,
          0.003,
        ),
      )
    }
    bin.add(
      materials.carbon,
      sidePlate(
        [
          [-1.95, 0.34],
          [-2.16, 0.34],
          [-2.64, 0.8],
          [-2.47, 0.83],
        ],
        0.02,
        0,
        0.003,
      ),
    )

    // Halo over the cockpit and its centre pillar.
    bin.add(
      materials.carbon,
      tube(
        [
          [-0.25, 0.62, -0.06],
          [-0.27, 0.76, 0.18],
          [-0.2, 0.82, 0.44],
          [0, 0.845, 0.55],
          [0.2, 0.82, 0.44],
          [0.27, 0.76, 0.18],
          [0.25, 0.62, -0.06],
        ],
        0.024,
        48,
        10,
      ),
    )
    bin.add(
      materials.carbon,
      tube(
        [
          [0, 0.845, 0.55],
          [0, 0.76, 0.66],
          [0, 0.64, 0.76],
        ],
        0.022,
        12,
        8,
      ),
    )

    // The driver's helmet, painted by the livery.
    const helmet = blob([0.13, 0.135, 0.15])
    helmet.translate(0, 0.71, 0.08)
    bin.add(materials.paint, helmet)

    // Suspension: wishbones and push rods, front and rear.
    const arms: [number, number, number][][] = [
      [[0.17, 0.5, 1.98], [0.7, 0.49, FRONT_Z], [0.2, 0.5, 1.6]],
      [[0.14, 0.2, 2.02], [0.72, 0.22, FRONT_Z], [0.21, 0.22, 1.56]],
      [[0.7, 0.24, FRONT_Z + 0.02], [0.22, 0.53, 1.74]],
      [[0.18, 0.5, -1.58], [0.66, 0.5, REAR_Z], [0.16, 0.48, -1.96]],
      [[0.2, 0.18, -1.5], [0.68, 0.2, REAR_Z], [0.15, 0.2, -2.0]],
    ]
    for (const arm of arms) {
      for (let i = 0; i < arm.length - 1; i += 1) {
        const g = tube([arm[i], arm[i + 1]], 0.014, 2, 6)
        bin.add(materials.carbon, g.clone())
        bin.add(materials.carbon, mirrorX(g))
      }
    }

    // Mirrors beside the cockpit.
    const mirror = blob([0.075, 0.036, 0.05])
    mirror.translate(0.43, 0.69, 0.66)
    const stalk = tube(
      [
        [0.33, 0.62, 0.66],
        [0.38, 0.66, 0.66],
        [0.41, 0.68, 0.66],
      ],
      0.01,
      6,
      6,
    )
    for (const g of [mirror, stalk]) {
      bin.add(materials.carbon, g.clone())
      bin.add(materials.carbon, mirrorX(g))
    }

    // Rain light under the rear wing, and the exhaust.
    bin.add(materials.tail, new BoxGeometry(0.12, 0.05, 0.02), new Matrix4().makeTranslation(0, 0.4, -2.06))
    const exhaust = tube(
      [
        [0, 0.52, -1.9],
        [0, 0.53, -2.02],
      ],
      0.04,
      2,
      16,
    )
    bin.add(materials.disc, exhaust)
  },
}
