import {
  Box3, Group, HalfFloatType, Light, OrthographicCamera, Scene, Vector3, WebGLRenderTarget,
  LinearMipmapLinearFilter, type WebGLRenderer,
} from 'three'

import type { WheelRig } from '../cars/design'
import { cachedRims } from './cachedRims'

export const FORWARD = Math.PI / 2 // Cars point down the road's +x axis.

// Both cameras must use the same pitch, even if a car loads before the main
// camera has been positioned by its layout effect.
export const EYE = new Vector3(0, 8.4, 16)
export const AIM = new Vector3(0, 0.65, 0.15)
const direction = EYE.clone().sub(AIM).normalize()

/**
 * The race camera is orthographic. Translating a car along its lane never changes
 * its projection or the studio lighting. In lite mode draw that view once, then
 * move a camera-facing rectangle until the paint or environment changes.
 */
export function carView(bounds: Box3, scene: Scene, gl: WebGLRenderer, wheels: WheelRig[]) {
  const studio = new Scene()
  const facing = new Group()
  facing.rotation.y = FORWARD
  studio.add(facing)

  const centre = bounds.getCenter(new Vector3())
  const size = bounds.getSize(new Vector3())
  const width = size.z * 1.04
  const height = direction.z * size.y + direction.y * size.x
  const half = height * 0.52
  const lens = new OrthographicCamera(-width / 2, width / 2, half, -half, 0.1, 100)
  const focus = centre.clone().applyQuaternion(facing.quaternion)
  lens.position.copy(focus).addScaledVector(direction, 20)
  lens.lookAt(focus)

  // Keep highlight detail until the sprite goes through the canvas tone mapper.
  const target = new WebGLRenderTarget(256, Math.ceil(256 * 2 * half / width), {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    type: gl.extensions.has('EXT_color_buffer_float') ? HalfFloatType : undefined,
  })
  const scale = new Vector3(width, 2 * half, 1)
  return {
    centre,
    scale,
    rims: cachedRims(wheels, centre, scale, direction),
    texture: target.texture,
    draw(root: Group) {
      const previous = gl.getRenderTarget()
      if (studio.children.length === 1) {
        for (const child of scene.children) {
          if (child instanceof Light) studio.add(child.clone())
        }
      }
      studio.environment = scene.environment
      studio.environmentIntensity = scene.environmentIntensity
      facing.add(root)
      try {
        gl.setRenderTarget(target)
        gl.render(studio, lens)
      } finally {
        gl.setRenderTarget(previous)
        facing.remove(root)
      }
    },
    dispose: () => target.dispose(),
  }
}
