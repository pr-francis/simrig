import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Mesh, Vector3, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { adaptGltf, parseModelPath } from './gltf.ts'

const models = [
  '2004_porsche_carrera_gt.glb',
  '2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb',
  '2005_pagani_zonda_f.glb',
  '2021_lamborghini_countach_lpi_800-4.glb',
]

function triangleCount(root: Object3D) {
  let count = 0
  root.traverse((object) => {
    if (object instanceof Mesh) count += (object.geometry.index?.count ?? object.geometry.attributes.position.count) / 3
  })
  return count
}

function wheelBottom(root: Object3D) {
  root.updateWorldMatrix(true, true)
  const vertex = new Vector3()
  let lowest = Infinity
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    for (let i = 0; i < object.geometry.attributes.position.count; i++) {
      lowest = Math.min(lowest, object.getVertexPosition(i, vertex).applyMatrix4(object.matrixWorld).y)
    }
  })
  return lowest
}

test('the four bundled models keep their triangles and roll about four grounded axles', async (t) => {
  // Decode the actual packed geometry without a browser. This test only checks the meshes.
  const self = Object.getOwnPropertyDescriptor(globalThis, 'self')
  const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
  Object.defineProperty(globalThis, 'self', { configurable: true, value: globalThis })
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => ({ width: 1, height: 1 }),
  })
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    for (const file of models) {
      await t.test(file, async () => {
        const bytes = await readFile(new URL(`../../../public/models/${file}`, import.meta.url))
        const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
        const { url, options } = parseModelPath(`/models/${file}`)
        const cached = adaptGltf(scene, options, null, url, false)
        try {
          const near = cached.car.wheels.filter(({ pivot }) => pivot.position.x < 0)
          assert.equal(near.length, 2)
          assert.ok(near.every(({ rim }) => rim && rim.radius > 0))
          if (file.includes('countach')) {
            const front = near.find(({ steers }) => steers)!
            assert.ok(front.spin.children.length, 'steered wheels are corrected before caching')
            const point = new Vector3()
            let reach = 0
            front.spin.traverse((mesh) => {
              if (!(mesh instanceof Mesh)) return
              for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
                mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrix)
                reach = Math.max(reach, Math.abs(point.x))
              }
            })
            assert.ok(reach < 0.2, 'front tyre stays parallel to the car')
          } else {
            assert.ok(near.every(({ spin }) => !spin.children.length), 'no geometry split for straight wheels')
          }
          assert.equal(triangleCount(cached.car.root), triangleCount(scene), 'cached cars retain their original wheels')
        } finally {
          cached.car.dispose()
        }
        const { car } = adaptGltf(scene, options, null, url)
        try {
          assert.equal(car.wheels.length, 4)
          assert.equal(triangleCount(car.root), triangleCount(scene), 'wheel splitting preserves all triangles')
          for (const wheel of car.wheels) assert.ok(wheel.rim && wheel.spin.children.length, 'the axle carries the original wheel geometry')
          // The race camera sees each car from its left (x < 0 here, once the race turns it). The
          // right-hand wheels are hidden behind the body, so the files keep only a token triangle
          // of them (docs/ASSETS.md); the visible tyres must roll true.
          const visible = car.wheels.filter((wheel) => wheel.pivot.position.x < 0)
          assert.equal(visible.length, 2)
          for (const wheel of visible) {
            const before = wheelBottom(wheel.spin)
            wheel.spin.rotation.x = Math.PI / 2
            const after = wheelBottom(wheel.spin)
            assert.ok(Math.abs(before) < 0.02 && Math.abs(after - before) < 0.01, 'the tyre rolls without hopping')
          }
          if (file.includes('bmw')) {
            assert.ok(car.wheels.every(({ pivot, spin }) =>
              pivot.children.some((part) => part !== spin && part.children.length > 0)), 'calipers have their own fixed geometry')
          }
        } finally {
          car.dispose()
        }
      })
    }
  } finally {
    if (self) Object.defineProperty(globalThis, 'self', self)
    else Reflect.deleteProperty(globalThis, 'self')
    if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap)
    else Reflect.deleteProperty(globalThis, 'createImageBitmap')
  }
})
