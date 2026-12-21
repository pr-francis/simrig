import assert from 'node:assert/strict'
import { test } from 'node:test'
import { graphicsShortcut, predictQuality, qualityOverride, racePixels } from './quality.ts'

const desktop = { renderer: 'AMD Radeon RX 6600 (radeonsi, navi23)', threads: 12, memoryGB: 8, racePixels: racePixels(1920, 1080, 1) }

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

test('four-thread laptops and masked desktops can run Full at typical race sizes', () => {
  for (const renderer of ['Mesa Intel(R) UHD Graphics (TGL GT2)', 'Intel Iris Xe', 'WebKit WebGL', 'AMD Radeon Graphics']) {
    assert.equal(predictQuality({ renderer, threads: 4, racePixels: racePixels(1920, 1080, 1.13) }), 'full')
  }
  assert.equal(predictQuality({ ...desktop, threads: 4, memoryGB: 4 }), 'full')
  assert.equal(racePixels(1920, 1080, 1), 1920 * 256)
  assert.equal(racePixels(390, 844, 3), 390 * 104 * 2.25)
})

test('phone-sized race strips can run Full even with a masked iPhone GPU', () => {
  for (const [width, height] of [[414, 896], [896, 414]]) {
    const phone = { mobile: true, threads: 4, racePixels: racePixels(width, height, 2) }
    assert.equal(predictQuality({ ...phone, renderer: 'Apple GPU', memoryGB: 4 }), 'full')
    assert.equal(predictQuality({ ...phone, renderer: 'WebKit WebGL', iphone: true }), 'full')
    assert.equal(predictQuality({ ...phone, renderer: 'Adreno (TM) 740' }), 'full')
    assert.equal(predictQuality({ ...phone, renderer: 'Adreno 610' }), 'lite')
    assert.equal(predictQuality({ ...phone, renderer: 'Apple GPU', threads: 2 }), 'off')
    assert.equal(predictQuality({ ...phone, renderer: 'Apple GPU', racePixels: 500000 }), 'lite')
  }
})

test('older GPUs, mobile profiles and heavier race buffers keep Lite', () => {
  for (const renderer of ['Intel(R) HD Graphics 4000', 'Intel UHD Graphics 605', 'Adreno 610', 'Mali-G52']) {
    assert.equal(predictQuality({ ...desktop, renderer }), 'lite')
  }
  assert.equal(predictQuality({ ...desktop, renderer: 'WebKit WebGL', mobile: true }), 'lite')
  assert.equal(predictQuality({ renderer: 'WebKit WebGL', racePixels: 300000 }), 'lite')
  assert.equal(predictQuality({ ...desktop, renderer: 'Intel Iris Xe', racePixels: racePixels(3840, 2160, 2) }), 'lite')
})

test('skip the entire race on software renderers and devices with very limited resources', () => {
  for (const renderer of ['ANGLE (Google, Vulkan SwiftShader Device)', 'llvmpipe (LLVM)', 'Microsoft Basic Render Driver']) {
    assert.equal(predictQuality({ ...desktop, renderer }), 'off')
  }
  assert.equal(predictQuality({ ...desktop, memoryGB: 2 }), 'off')
  assert.equal(predictQuality({ ...desktop, threads: 2 }), 'off')
})

test('graphics demo uses Shift and the top row, ignoring repeats and other modifiers', () => {
  const key = { code: 'Digit1', shiftKey: true, altKey: false, metaKey: false, ctrlKey: false, repeat: false, isComposing: false }
  assert.deepEqual([1, 2, 3, 4].map(n => graphicsShortcut({ ...key, code: 'Digit' + n })), ['auto', 'full', 'lite', 'off'])
  for (const change of [{ shiftKey: false }, { ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }, { isComposing: true }, { code: 'Digit5' }]) {
    assert.equal(graphicsShortcut({ ...key, ...change }), undefined)
  }
  assert.equal(qualityOverride('?quality=none'), 'off')
})
