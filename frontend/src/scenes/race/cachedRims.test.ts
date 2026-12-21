import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms } from 'three'
import { cachedRims } from './cachedRims.ts'
import { lampOffset, LAMP_SPACING, ROAD_REPEAT } from './effects.ts'

test('Lite projects the near rims and scales rotation and shutter by rolling radius', () => {
  const wheels = [-1, 1].flatMap((side) => [-1, 1].map((z) => {
    const pivot = new Group()
    pivot.position.set(side * .8, .35, z)
    pivot.updateMatrix()
    return {
      pivot, spin: new Group(), radius: z > 0 ? .32 : .36, steers: z > 0,
      rim: { offset: side * .1, radius: .25, alloy: '#aaaaaa', spokes: 5 },
    }
  }))
  const centre = new Vector3(0, .6, 0)
  const scale = new Vector3(5, 2, 1)
  const direction = new Vector3(0, .6, .8)
  const rims = cachedRims(wheels, centre, scale, direction)!
  const shader = { uniforms: {}, fragmentShader: ShaderLib.sprite.fragmentShader } as WebGLProgramParametersWithUniforms
  rims.compile(shader)
  const { rimFaces, rimMotion, lamp } = shader.uniforms
  assert.ok(shader.fragmentShader.includes('vec4 rim = rollingAlloy('))
  assert.equal(rimFaces.value.length, 2)
  assert.deepEqual(rimFaces.value.map((face: Vector3) => face.x), [.3, .7])
  assert.ok(Math.abs(rimFaces.value[0].y - .13) < 1e-6)
  assert.ok(Math.abs(rimFaces.value[0].w - .10) < 1e-6)
  rims.advance(.36, .18, -4)
  assert.deepEqual(rimMotion.value[0].toArray(), [1, .5])
  assert.deepEqual(rimMotion.value[1].toArray(), [1.125, .5625])
  assert.deepEqual(lamp.value.toArray(), [-4, 5])
  rims.advance(0, 0, -4)
  assert.deepEqual(rimMotion.value[0].toArray(), [1, 0])
  assert.equal(cachedRims([], centre, scale, direction), undefined)
})

test('the road, Lite highlights and Full lamps stay aligned through travel wrap', () => {
  for (const x of [-43, -15, -2, 0, 16, 41]) {
    for (const travel of [0, 15, 30, 119.75, 120]) {
      const fullLampX = Math.round((x + lampOffset(travel)) / LAMP_SPACING) * LAMP_SPACING - lampOffset(travel)
      const liteOffset = lampOffset(x + lampOffset(travel))
      assert.equal(liteOffset, x - fullLampX)
      assert.equal(liteOffset, lampOffset(x + travel + ROAD_REPEAT))
    }
  }
})
