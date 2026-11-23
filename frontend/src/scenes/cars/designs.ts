/** Every car design, and which one a car from the database uses. */
import type { CarDesign, DesignId } from './design'
import { concept } from './concept'
import { formula } from './formula'
import { gt } from './gt'
import { prototype } from './prototype'

export const DESIGNS: Record<DesignId, CarDesign> = { formula, gt, prototype, concept }

/** The design for a car class from the cars table; unknown classes get the concept car. */
export function designFor(carClass: string): DesignId {
  switch (carClass.toLowerCase()) {
    case 'formula':
      return 'formula'
    case 'gt':
      return 'gt'
    case 'prototype':
      return 'prototype'
    default:
      return 'concept'
  }
}
