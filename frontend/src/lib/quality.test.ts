import assert from 'node:assert/strict'
import { test } from 'node:test'
import { graphicsShortcut, predictQuality, qualityOverride } from './quality.ts'

const desktop = { renderer: 'AMD Radeon RX 6600 (radeonsi, navi23)', threads: 12, memoryGB: 8, pixels: 1920 * 1080 }

test('explicit choices and old still links select a supported mode', () => {
  for (const tier of ['full', 'lite', 'off']) assert.equal(qualityOverride('?perf&quality=' + tier), tier)
  assert.equal(qualityOverride('?quality=still'), 'off')
  assert.equal(qualityOverride('?quality=auto'), null)
  assert.equal(qualityOverride(''), null)
})

test('select live models for recognized faster GPUs with enough resources', () => {
  assert.equal(predictQuality(desktop), 'full')
  for (const renderer of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', 'Apple M2', 'Intel Arc A750']) {
    assert.equal(predictQuality({ ...desktop, renderer }), 'full')
  }
})

test('integrated graphics, masked renderers and constrained desktops start in lite', () => {
  assert.equal(predictQuality({ ...desktop, renderer: 'Mesa Intel(R) UHD Graphics (TGL GT2)', threads: 4 }), 'lite')
  assert.equal(predictQuality({ ...desktop, renderer: 'Intel Iris Xe' }), 'lite')
  assert.equal(predictQuality({ renderer: 'WebKit WebGL', pixels: 1280 * 720 }), 'lite')
  assert.equal(predictQuality({ ...desktop, threads: 4 }), 'lite')
  assert.equal(predictQuality({ ...desktop, memoryGB: 4 }), 'lite')
  assert.equal(predictQuality({ ...desktop, pixels: 12_000_000 }), 'lite')
})

test('skip the entire race on software renderers and devices with very limited resources', () => {
  for (const renderer of ['ANGLE (Google, Vulkan SwiftShader Device)', 'llvmpipe (LLVM)', 'Microsoft Basic Render Driver']) {
    assert.equal(predictQuality({ ...desktop, renderer }), 'off')
  }
  assert.equal(predictQuality({ ...desktop, memoryGB: 2 }), 'off')
  assert.equal(predictQuality({ ...desktop, threads: 2 }), 'off')
  assert.equal(predictQuality({ ...desktop, threads: 4, pixels: 3840 * 2160 }), 'off')
})

test('graphics demo uses Shift and the top row, ignoring repeats and other modifiers', () => {
  const key = { code: 'Digit1', shiftKey: true, altKey: false, metaKey: false, ctrlKey: false, repeat: false, isComposing: false }
  assert.deepEqual([1, 2, 3, 4].map(n => graphicsShortcut({ ...key, code: 'Digit' + n })), ['auto', 'full', 'lite', 'off'])
  for (const change of [{ shiftKey: false }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }, { isComposing: true }, { code: 'Digit5' }]) {
    assert.equal(graphicsShortcut({ ...key, ...change }), undefined)
  }
  assert.equal(qualityOverride('?quality=none'), 'off')
})
