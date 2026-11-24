import assert from 'node:assert/strict'
import { test } from 'node:test'
import { refractionMap } from './glassMap.ts'

const options = { width: 200, height: 48, radius: 999, bezel: 16 }
const at = (map: Uint8ClampedArray, x: number, y: number) => {
  const i = (y * options.width + x) * 4
  return { r: map[i], g: map[i + 1], b: map[i + 2], a: map[i + 3] }
}

test('the middle of the glass is neutral, so the page shows through unbent', () => {
  const map = refractionMap(options)
  assert.deepEqual(at(map, 100, 24), { r: 128, g: 128, b: 128, a: 255 })
})

test('the top and bottom edges pull the page sideways-neutral and vertically inward', () => {
  const map = refractionMap(options)
  const top = at(map, 100, 0)
  const bottom = at(map, 100, 47)
  assert.equal(top.r, 128)
  assert.ok(top.g > 200, 'top edge samples from below')
  assert.ok(bottom.g < 56, 'bottom edge samples from above')
})

test('the left and right ends of the capsule pull inward too', () => {
  const map = refractionMap(options)
  assert.ok(at(map, 0, 24).r > 200)
  assert.ok(at(map, 199, 24).r < 56)
})

test('the pull eases off with depth and every pixel is opaque', () => {
  const map = refractionMap(options)
  const rim = at(map, 100, 0).g - 128
  const deeper = at(map, 100, 8).g - 128
  assert.ok(deeper > 0 && deeper < rim)
  for (let i = 3; i < map.length; i += 4) assert.equal(map[i], 255)
})
