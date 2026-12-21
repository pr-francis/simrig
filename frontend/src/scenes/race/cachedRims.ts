import { Color, Vector2, Vector3, Vector4, type WebGLProgramParametersWithUniforms } from 'three'
import { lampGLSL } from './effects.ts'
import { rimSurface } from './rimBlur.ts'
import type { WheelRig } from '../cars/design'

// Project the two visible rim faces into the cached car texture. The race
// camera looks down slightly, so circles become ellipses in the image.
export function cachedRims(wheels: WheelRig[], centre: Vector3, scale: Vector3, direction: Vector3) {
  const lamp = new Vector2(0, scale.x)
  const visible = wheels.filter(({ pivot, rim }) => rim && pivot.position.x < 0)
  if (visible.length !== 2) return undefined
  const faces = visible.map(({ pivot, rim }) => {
    const p = new Vector3(rim!.offset, 0, 0).applyMatrix4(pivot.matrix).sub(centre)
    return new Vector4(
      0.5 + p.z / scale.x,
      0.5 + (p.y * direction.z + p.x * direction.y) / scale.y,
      rim!.radius / scale.x,
      rim!.radius * direction.z / scale.y,
    )
  })
  const finishes = visible.map(({ rim }) => {
    const { r, g, b } = new Color(rim!.alloy)
    return new Vector4(r, g, b, rim!.spokes)
  })
  const motion = visible.map(() => new Vector2())
  return {
    advance(distance: number, exposureDistance: number, position: number) {
      lamp.x = position
      visible.forEach(({ radius }, i) => {
        const phase = (motion[i].x + distance / radius) % (2 * Math.PI)
        motion[i].set(phase, exposureDistance / radius)
      })
    },
    compile(shader: WebGLProgramParametersWithUniforms) {
      shader.uniforms.lamp = { value: lamp }
      shader.uniforms.rimFaces = { value: faces }
      shader.uniforms.rimFinish = { value: finishes }
      shader.uniforms.rimMotion = { value: motion }
      shader.fragmentShader = `
        ${rimSurface}
        ${lampGLSL}
        uniform vec2 lamp;
        uniform vec4 rimFaces[2];
        uniform vec4 rimFinish[2];
        uniform vec2 rimMotion[2];
      ` + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
        #include <map_fragment>
        // Keep the cached rotor, caliper and inner lip at their
        // original screen coordinates. Only the spoke coverage rotates.
        float pixel = fwidth(vMapUv.x);
        for (int i = 0; i < 2; i++) {
          vec4 face = rimFaces[i];
          vec2 p = (vMapUv - face.xy) / face.zw;
          if (dot(p,p) < 1.09) {
            vec2 motion = rimMotion[i];
            vec4 finish = rimFinish[i];
            vec4 rim = rollingAlloy(p, -motion.x, motion.y, finish.rgb, finish.a, pixel / face.z);
            vec3 original = diffuseColor.rgb;
            float chroma = max(original.r, max(original.g,original.b))
                         - min(original.r, min(original.g,original.b));
            float caliper = smoothstep(.08,.38,chroma) * (1. - smoothstep(.66,.85,length(p)));
            vec3 detail = min(original, vec3(.6));
            vec3 wheel = mix(rim.rgb, detail, .055 + .54 * caliper);
            diffuseColor.rgb = mix(original, wheel, rim.a);
          }
        }
        // Approximate the overhead lamp across the cached body in linear
        // colour. Its reflection moves along the car with the road.
        float offset = lampOffset(lamp.x + (vMapUv.x - .5) * lamp.y);
        float pool = exp(-offset * offset * .037);
        float reflection = exp(-offset * offset * 1.35);
        float upper = smoothstep(.28, .72, vMapUv.y);
        diffuseColor.rgb *= 1. + (pool * (.22 + .50 * upper) + reflection * upper * .42) * vec3(1.,.77,.53);
      `)
    },
  }
}
