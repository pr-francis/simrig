/**
 * The model adapter, checked without a browser: npm test (Node's own test runner).
 * Each test builds a small stand-in model from boxes, the way a .glb arrives once loaded.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { adaptGltf, CAR_LENGTH, parseModelPath } from './gltf.ts'

function part(name: string, material: string, size: [number, number, number], at: [number, number, number] = [0, 0, 0]) {
  const mesh = new Mesh(new BoxGeometry(...size), new MeshStandardMaterial({ name: material, color: '#ffffff' }))
  mesh.name = name
  mesh.position.set(...at)
  return mesh
}

/** A 4.5 m car on z (body, doors, glass) and, optionally, a 20 m ground plane under it. */
function standIn({ ground = false, sideways = false } = {}) {
  const model = new Group()
  const length: [number, number, number] = sideways ? [4.5, 1.2, 2] : [2, 1.2, 4.5]
  model.add(part('Body', 'Car_Paint', length, [0, 0.8, 0]))
  model.add(part('Doors', 'Paint_Doors', [2.02, 0.6, 1.4], [0, 0.7, 0]))
  model.add(part('Glass', 'Glass', [1.6, 0.4, 1.8], [0, 1.4, 0]))
  if (ground) model.add(part('Ground', 'Floor', [20, 0.01, 20]))
  return model
}

function fitted(root: Group) {
  root.updateMatrixWorld(true)
  return new Box3().setFromObject(root)
}

test('a bare path takes the defaults', () => {
  const { url, options } = parseModelPath('/models/car.glb')
  assert.equal(url, '/models/car.glb')
  assert.deepEqual(options, { rotate: 0, length: CAR_LENGTH, paint: 'paint', hide: [], metal: null })
})

test('options after the # are read, and bad values fall back', () => {
  const { url, options } = parseModelPath('/models/car.glb#rotate=180&length=4.2&paint=Body Paint&hide=Ground, Plane')
  assert.equal(url, '/models/car.glb')
  assert.deepEqual(options, { rotate: 180, length: 4.2, paint: 'body paint', hide: ['ground', 'plane'], metal: null })
  assert.deepEqual(parseModelPath('/m.glb#rotate=left&length=90').options, { rotate: 0, length: CAR_LENGTH, paint: 'paint', hide: [], metal: null })
})

test('the car is scaled to length, centred on the turntable and set on the floor', () => {
  const adapted = adaptGltf(standIn(), parseModelPath('/m.glb#length=4.2').options)
  const box = fitted(adapted.car.root)
  const size = box.getSize(new Vector3())
  assert.ok(Math.abs(size.z - 4.2) < 1e-6, `length ${size.z}`)
  assert.ok(Math.abs(box.min.y) < 1e-6, `floor ${box.min.y}`)
  assert.ok(Math.abs(box.min.x + box.max.x) < 1e-6 && Math.abs(box.min.z + box.max.z) < 1e-6, 'centred')
})

test('a model authored along x is turned so its long side runs along z', () => {
  const adapted = adaptGltf(standIn({ sideways: true }), parseModelPath('/m.glb').options)
  const size = fitted(adapted.car.root).getSize(new Vector3())
  assert.ok(size.z > size.x, `z ${size.z}, x ${size.x}`)
  assert.match(adapted.report, /turned onto z/)
})

test('a ground plane skews the fit and is named in the report, and #hide leaves it out', () => {
  const skewed = adaptGltf(standIn({ ground: true }), parseModelPath('/m.glb').options)
  assert.match(skewed.report, /proportions look unlike a car/)
  assert.match(skewed.report, /"Ground"/)

  const clean = adaptGltf(standIn({ ground: true }), parseModelPath('/m.glb#hide=ground').options)
  assert.doesNotMatch(clean.report, /proportions/)
  const size = fitted(clean.car.root).getSize(new Vector3())
  assert.ok(Math.abs(size.z - CAR_LENGTH) < 1e-6)
})

test('every paint material shares one colour, set from the chosen swatch, and the source is untouched', () => {
  const source = standIn()
  const adapted = adaptGltf(source, parseModelPath('/m.glb').options, '#d50000')
  assert.equal(adapted.paintable, true)
  assert.match(adapted.report, /2 material\(s\)/)
  assert.equal(adapted.car.materials.colours.primary.getHexString(), 'd50000')

  const painted: MeshStandardMaterial[] = []
  adapted.car.root.traverse((object) => {
    const material = (object as Mesh).material as MeshStandardMaterial | undefined
    if (material?.name.toLowerCase().includes('paint')) painted.push(material)
  })
  assert.equal(painted.length, 2)
  assert.equal(painted[0].color, painted[1].color, 'one shared colour')

  const original = (source.children[0] as Mesh).material as MeshStandardMaterial
  assert.equal(original.color.getHexString(), 'ffffff', 'the cached model keeps its own colour')
})

test('a model with no paint material keeps its own paint and shows no swatches', () => {
  const adapted = adaptGltf(standIn(), parseModelPath('/m.glb#paint=livery').options, '#d50000')
  assert.equal(adapted.paintable, false)
  assert.match(adapted.report, /keeps its own paint/)
})

test('every instance of an instanced part counts toward the size', () => {
  const model = standIn()
  const wheels = new InstancedMesh(new BoxGeometry(0.3, 0.7, 0.7), new MeshStandardMaterial({ name: 'Tyre' }), 4)
  const corners: [number, number][] = [[-1.4, -1.6], [1.4, -1.6], [-1.4, 1.6], [1.4, 1.6]]
  corners.forEach(([x, z], k) => wheels.setMatrixAt(k, new Matrix4().makeTranslation(x, 0.35, z)))
  model.add(wheels)
  const adapted = adaptGltf(model, parseModelPath('/m.glb#length=4.5').options)
  // The wheels stand 3.1 m apart outside to outside, wider than the 2 m body.
  assert.match(adapted.report, /size as authored 3\.10 x/)
})

test('a model with nothing left to draw is refused, so its bay falls back', () => {
  assert.throws(() => adaptGltf(standIn(), parseModelPath('/m.glb#hide=body,doors,glass').options), /nothing to draw/)
})

test('#metal sets how metallic the repainted paint is, and ignores values outside 0 to 1', () => {
  assert.equal(parseModelPath('/m.glb#metal=0.65').options.metal, 0.65)
  assert.equal(parseModelPath('/m.glb#metal=3').options.metal, null)
  assert.equal(parseModelPath('/m.glb#metal=shiny').options.metal, null)
  const adapted = adaptGltf(standIn(), parseModelPath('/m.glb#metal=0.7').options, '#9fa3a8')
  const body = adapted.car.root.getObjectByName('Body') as Mesh
  assert.equal((body.material as MeshStandardMaterial).metalness, 0.7)
})
