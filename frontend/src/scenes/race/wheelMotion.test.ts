import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shutterTime } from './wheelMotion.ts'

test('blur tracks the rendered frame interval at 60 and 144 FPS without reacting sharply to a hitch', () => {
  let shutter = 1 / 60
  for (let frame = 0; frame < 144; frame++) shutter = shutterTime(shutter, 1 / 144)
  assert.ok(Math.abs(shutter - 1 / 144) < 0.00001)
  const fast = shutter
  assert.ok(shutterTime(fast, 2) < 1 / 90)
  for (let frame = 0; frame < 60; frame++) shutter = shutterTime(shutter, 1 / 60)
  assert.ok(Math.abs(shutter - 1 / 60) < 0.00001)
  assert.ok(shutter > fast * 2.3)
  for (let frame = 0; frame < 60; frame++) shutter = shutterTime(shutter, 1 / 15)
  assert.ok(shutter <= 1 / 45)
})
