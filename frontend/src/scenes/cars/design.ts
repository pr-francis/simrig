/**
 * What a car design is, and the shared steps that turn one into a three.js group:
 * the lofted body with its four material zones, the merged static parts, and four
 * wheels on pivots that can steer and roll.
 */
import { BoxGeometry, Group, Mesh, type Material } from 'three'
import { buildWheel, PartBin, type WheelSpec } from './parts'
import { createCarMaterials, type CarMaterials, type Livery, type PaintColours } from './materials'
import type { Loft } from './loft'

export type DesignId = 'formula' | 'gt' | 'prototype' | 'concept'

export interface WheelPlacement {
  x: number
  z: number
  spec: WheelSpec
  /** front wheels steer */
  steers?: boolean
}

export interface CarDesign {
  id: DesignId
  livery: Livery
  finish?: { metalness?: number; roughness?: number }
  rim?: string
  rimRoughness?: number
  caliper?: string
  wheels: WheelPlacement[]
  /** the static bodywork: lofts, wings, plates and lamps */
  body: (materials: CarMaterials, bin: PartBin, group: Group) => void
  /** overall length and height, for framing */
  size: { length: number; height: number; width: number }
  /** used when the cars table has no palette for the car */
  palette: string[]
}

export interface WheelRig {
  pivot: Group
  spin: Group
  radius: number
  steers: boolean
  rim?: { offset: number; radius: number; alloy: string; spokes: number }
}

export interface BuiltCar {
  /** the whole car; move and turn this */
  root: Group
  /** the bodywork without the wheels; pitch this for a brake dive */
  body: Group
  materials: CarMaterials
  wheels: WheelRig[]
  dispose: () => void
}

/** The lofted body as one mesh, its zones in ZONES order: paint, glass, under, trim. */
export function bodyMesh(loft: Loft, materials: CarMaterials, zones?: Partial<Record<'paint' | 'glass' | 'under' | 'trim', Material>>) {
  return new Mesh(loft.geometry, [
    zones?.paint ?? materials.paint,
    zones?.glass ?? materials.glass,
    zones?.under ?? materials.under,
    zones?.trim ?? materials.trim,
  ])
}

/** A dark box filling the space between the wheels, so nothing shows through under the car. */
export function tub(bin: PartBin, materials: CarMaterials, opts: { width: number; length: number; y0: number; y1: number; z?: number }) {
  const box = new BoxGeometry(opts.width, opts.y1 - opts.y0, opts.length)
  box.translate(0, (opts.y0 + opts.y1) / 2, opts.z ?? 0)
  bin.add(materials.under, box)
}

export function buildCar(design: CarDesign, colours: PaintColours, options: { steer?: number } = {}): BuiltCar {
  const materials = createCarMaterials({
    livery: design.livery,
    colours,
    rim: design.rim,
    rimRoughness: design.rimRoughness,
    caliper: design.caliper,
    metalness: design.finish?.metalness,
    roughness: design.finish?.roughness,
  })
  const root = new Group()
  root.name = `car:${design.id}`
  const body = new Group()
  // Pitch about a point between the axles, at hub height.
  body.position.set(0, 0.35, 0)
  const shell = new Group()
  shell.position.set(0, -0.35, 0)
  body.add(shell)
  root.add(body)
  const bin = new PartBin()
  design.body(materials, bin, shell)
  bin.build(shell)

  const wheels: WheelRig[] = []
  for (const placement of design.wheels) {
    for (const side of [1, -1] as const) {
      const pivot = new Group()
      pivot.position.set(placement.x * side, placement.spec.radius, placement.z)
      const { spin, fixed } = buildWheel(placement.spec, materials)
      pivot.add(spin, fixed)
      if (side < 0) pivot.scale.x = -1
      if (placement.steers) pivot.rotation.y = options.steer ?? 0
      root.add(pivot)
      wheels.push({ pivot, spin, radius: placement.spec.radius, steers: placement.steers ?? false })
    }
  }

  // The meshes never move inside their groups, so skip recomputing their matrices.
  shell.traverse((object) => {
    if ((object as Mesh).isMesh) {
      object.updateMatrix()
      object.matrixAutoUpdate = false
    }
  })
  root.updateMatrixWorld(true)

  return {
    root,
    body,
    materials,
    wheels,
    dispose() {
      root.traverse((object) => {
        const mesh = object as Mesh
        if (mesh.isMesh) mesh.geometry.dispose()
      })
      materials.dispose()
    },
  }
}
