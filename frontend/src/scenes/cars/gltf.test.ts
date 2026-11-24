/**
 * The model adapter, checked without a browser: npm test (Node's own test runner).
 * Each test builds a small stand-in model from boxes, the way a .glb arrives once loaded.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, BoxGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Texture, Vector3 } from 'three'
import { adaptGltf, CAR_LENGTH, parseModelPath } from './gltf.ts'
import { finishWindowGlass, isWindowGlass } from './glassFinish.ts'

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
  assert.deepEqual(options, { rotate: 0, length: CAR_LENGTH, paint: 'paint', hide: [], metal: null, finish: null })
})

test('options after the # are read, and bad values fall back', () => {
  const { url, options } = parseModelPath('/models/car.glb#rotate=180&length=4.2&paint=Body Paint&hide=Ground, Plane&finish=Gloss')
  assert.equal(url, '/models/car.glb')
  assert.deepEqual(options, { rotate: 180, length: 4.2, paint: 'body paint', hide: ['ground', 'plane'], metal: null, finish: 'gloss' })
  assert.deepEqual(parseModelPath('/m.glb#rotate=left&length=90&finish=chrome').options, {
    rotate: 0, length: CAR_LENGTH, paint: 'paint', hide: [], metal: null, finish: null,
  })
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

test('a finish coats selected paint slots without replacing textures or tinting a no-palette car', () => {
  const source = standIn()
  const body = (source.getObjectByName('Body') as Mesh<BoxGeometry, MeshStandardMaterial>).material
  const door = (source.getObjectByName('Doors') as Mesh<BoxGeometry, MeshStandardMaterial>).material
  body.color.set('#123456')
  door.color.set('#abcdef')
  body.vertexColors = true
  body.map = new Texture()
  body.roughnessMap = new Texture()
  body.roughness = 0.55

  const adapted = adaptGltf(source, parseModelPath('/m.glb#finish=gloss').options)
  const paintedBody = (adapted.car.root.getObjectByName('Body') as Mesh).material
  const paintedDoor = (adapted.car.root.getObjectByName('Doors') as Mesh<BoxGeometry, MeshStandardMaterial>).material
  const glass = (adapted.car.root.getObjectByName('Glass') as Mesh).material
  assert.ok(paintedBody instanceof MeshPhysicalMaterial)
  assert.ok(paintedBody.defines && 'PHYSICAL' in paintedBody.defines)
  assert.equal(paintedBody.clearcoat, 1)
  assert.ok(paintedBody.clearcoatRoughness < paintedBody.roughness)
  assert.equal(paintedBody.roughness, body.roughness)
  assert.equal(paintedBody.map, body.map)
  assert.equal(paintedBody.roughnessMap, body.roughnessMap)
  assert.equal(paintedBody.vertexColors, true)
  assert.equal(paintedBody.color.getHexString(), '123456')
  assert.equal(paintedDoor.color.getHexString(), 'abcdef')
  assert.ok(!(glass instanceof MeshPhysicalMaterial))
  assert.ok(!(body instanceof MeshPhysicalMaterial))
})

test('metallic finish keeps an authored clearcoat and respects a swatch and metal override', () => {
  const source = standIn()
  const body = source.getObjectByName('Body') as Mesh
  const authored = new MeshPhysicalMaterial({ name: 'Car_Paint', clearcoat: 0.4, clearcoatRoughness: 0.18, vertexColors: true })
  body.material = authored
  const adapted = adaptGltf(source, parseModelPath('/m.glb#finish=metallic&metal=0.45').options, '#d50000')
  const painted = (adapted.car.root.getObjectByName('Body') as Mesh).material
  assert.ok(painted instanceof MeshPhysicalMaterial)
  assert.equal(painted.clearcoat, 0.4)
  assert.equal(painted.clearcoatRoughness, 0.18)
  assert.equal(painted.metalness, 0.45)
  assert.equal(painted.vertexColors, false)
  assert.equal(painted.color, adapted.car.materials.colours.primary)
  assert.equal(painted.color.getHexString(), 'd50000')
  assert.equal(authored.vertexColors, true)
})

test('existing bundled paths resolve to their paint slots and orientation without reseeding', () => {
  const legacy = parseModelPath('/models/2004_porsche_carrera_gt.glb#metal=0.55').options
  assert.equal(legacy.finish, 'metallic')
  assert.equal(legacy.paint, 'c1_paint')
  assert.equal(legacy.metal, 0.55)
  const countach = '/models/2021_lamborghini_countach_lpi_800-4.glb'
  assert.equal(parseModelPath(countach).options.paint, 'material.012')
  assert.equal(parseModelPath(countach).options.finish, 'gloss')
  assert.equal(parseModelPath(countach).options.rotate, 180)
  assert.equal(parseModelPath(`${countach}#rotate=0`).options.rotate, 0)
  assert.equal(parseModelPath(`${countach}#paint=custom&finish=metallic`).options.paint, 'custom')
  assert.equal(parseModelPath(`${countach}#finish=metallic`).options.finish, 'metallic')
  assert.equal(parseModelPath(`${countach}#finish=authored`).options.finish, null)
  assert.equal(parseModelPath('/models/other.glb').options.finish, null)
})

test('paint keeps panel geometry and maps, but a smooth ORM base is not another mirror', () => {
  const source = standIn()
  const body = source.getObjectByName('Body') as Mesh
  const original = new MeshPhysicalMaterial({
    name: 'Paint', roughness: 0.084, roughnessMap: new Texture(),
    clearcoat: 1, clearcoatRoughness: 0.04, normalMap: new Texture(),
  })
  body.material = original
  const adapted = adaptGltf(source, parseModelPath('/m.glb#finish=gloss').options)
  const mesh = adapted.car.root.getObjectByName('Body') as Mesh
  const paint = mesh.material as MeshPhysicalMaterial
  assert.equal(mesh.geometry, body.geometry)
  assert.equal(paint.normalMap, original.normalMap)
  assert.equal(paint.clearcoatNormalMap, null)
  assert.equal(paint.roughnessMap, original.roughnessMap)
  assert.ok(paint.roughness > paint.clearcoatRoughness && paint.clearcoatRoughness > original.clearcoatRoughness)
  assert.equal(original.roughness, 0.084)
})

test('window glass uses one cheap Fresnel-lit face and leaves lamp glass alone', () => {
  const window = new MeshPhysicalMaterial({
    name: 'mMAT_Glass_013', color: '#000000', transmission: 1,
    transparent: true, opacity: 0.25, side: 2,
  })
  const tail = new MeshPhysicalMaterial({
    name: 'red_glass', color: '#800000', transmission: 0.95,
    transparent: true, opacity: 0.25,
  })
  const anonymousWindow = new MeshPhysicalMaterial({ name: 'Material.004', color: '#000000', transmission: 1 })
  const headlight = new MeshPhysicalMaterial({ name: 'Material.008', color: '#ffffff', transmission: 1 })
  assert.equal(isWindowGlass(window), true)
  assert.equal(isWindowGlass(anonymousWindow), true)
  assert.equal(isWindowGlass(tail), false)
  assert.equal(isWindowGlass(headlight), false)

  const finished = finishWindowGlass(window)
  assert.equal(finished.transmission, 0)
  assert.equal(finished.transmissionMap, null)
  assert.equal(finished.transparent, true)
  assert.equal(finished.depthWrite, false)
  assert.equal(finished.side, 0)
  assert.equal(finished.ior, 1.52)
  assert.match(finished.customProgramCacheKey(), /window-glass/)
  assert.equal(window.transmission, 1, 'the cached source remains untouched')
})

test('the model adapter converts only cabin glass and reports it', () => {
  const source = standIn()
  const glassMesh = source.getObjectByName('Glass') as Mesh
  glassMesh.material = new MeshPhysicalMaterial({ name: 'Windshield', color: '#000000', transmission: 1 })
  const adapted = adaptGltf(source, parseModelPath('/m.glb').options)
  const glass = (adapted.car.root.getObjectByName('Glass') as Mesh).material as MeshPhysicalMaterial
  assert.equal(glass.transmission, 0)
  assert.equal(glass.depthWrite, false)
  assert.match(adapted.report, /forward IBL glass on 1 window material/)
})

test('lamp lenses lose transmission, so the scene is drawn once a frame, and keep their tint', () => {
  const source = standIn()
  const lens = new MeshPhysicalMaterial({
    name: 'red_glass', color: '#800000', transmission: 0.94, transparent: true, opacity: 0.25, side: DoubleSide,
  })
  const tail = part('Tail', 'red_glass', [0.3, 0.1, 0.05], [0, 0.9, -2.2])
  tail.material = lens
  source.add(tail)
  const adapted = adaptGltf(source, parseModelPath('/m.glb').options)
  const finished = (adapted.car.root.getObjectByName('Tail') as Mesh).material as MeshPhysicalMaterial
  assert.equal(finished.transmission, 0)
  assert.equal(finished.transparent, true)
  assert.equal(finished.opacity, 0.25)
  assert.equal(finished.color.getHexString(), lens.color.getHexString())
  assert.equal(finished.forceSinglePass, true, 'a blended double-sided part is drawn in one pass')
  assert.equal(lens.transmission, 0.94, 'the cached source remains untouched')
  assert.match(adapted.report, /lenses without transmission on 1 material/)
})
