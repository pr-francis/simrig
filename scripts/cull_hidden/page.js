// Which triangles of each bundled car can the race camera ever see?
//
// The race camera is orthographic with a fixed direction and the cars only translate (their
// wheels spin), so a triangle's visibility does not depend on where a car is on the road.
// This renders each car exactly as the app fits it (adaptGltf, then the race's FORWARD turn),
// far finer than the screen, and records every triangle that shows anywhere.
//
// Conservative on purpose:
// - Only opaque, depth-writing surfaces hide anything. Glass, lenses and other blended parts
//   never hide what is behind them, and in the body pass neither do the wheels, since they turn.
// - The wheels are then turned through a full revolution, and anything of them seen at any
//   angle is kept.
// - A surface counts as seen if it lies within `eps` of the nearest hiding surface (so coplanar
//   layers and near-coincident skins are kept), and the hiding depth is eroded by `erode`
//   pixels, so whatever sits just behind a silhouette edge or in a crack is kept too.
// - Four sub-pixel offsets per tile; run.mjs keeps the union of several resolutions.
//
// The view direction below is the race camera's (scenes/HomeScene.tsx). If that changes, the
// model files must be cut again from their originals.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { adaptGltf, parseModelPath } from '@app/scenes/cars/gltf.ts'

const FORWARD = Math.PI / 2
// From the race camera's position (0, 8.4, 16) towards its target (0, 0.65, 0.15).
const RACE_VIEW = new THREE.Vector3(0, 0.65 - 8.4, 0.15 - 16).normalize()
const TILE = 2048

const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false })
renderer.setPixelRatio(1)
renderer.setSize(16, 16)
document.body.append(renderer.domElement)
const gl = renderer.getContext()

const depthVertex = /* glsl */ `
  varying float vDepth;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }`
const depthMaterial = (side) => new THREE.ShaderMaterial({
  side,
  vertexShader: depthVertex,
  fragmentShader: /* glsl */ `
    varying float vDepth;
    void main() { gl_FragColor = vec4(vDepth, 0.0, 0.0, 1.0); }`,
})

const erodeMaterial = new THREE.ShaderMaterial({
  uniforms: { source: { value: null }, radius: { value: 1 } },
  vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D source;
    uniform int radius;
    void main() {
      ivec2 size = textureSize(source, 0);
      ivec2 at = ivec2(gl_FragCoord.xy);
      float far = 0.0;
      for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
        if (abs(x) > radius || abs(y) > radius) continue;
        ivec2 p = clamp(at + ivec2(x, y), ivec2(0), size - 1);
        far = max(far, texelFetch(source, p, 0).r);
      }
      gl_FragColor = vec4(far, 0.0, 0.0, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
})

const idMaterial = (side, eroded, eps) => new THREE.ShaderMaterial({
  side,
  uniforms: { hiding: { value: eroded }, eps: { value: eps } },
  vertexShader: /* glsl */ `
    attribute float otid;
    attribute float found;
    varying float vDepth;
    flat varying float vId;
    flat varying float vFound;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vDepth = -view.z;
      vId = otid;
      vFound = found;
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D hiding;
    uniform float eps;
    varying float vDepth;
    flat varying float vId;
    flat varying float vFound;
    void main() {
      if (vFound > 0.5) discard;
      float occluder = texelFetch(hiding, ivec2(gl_FragCoord.xy), 0).r;
      if (vDepth > occluder + eps) discard;
      float id = vId;
      float r = mod(id, 256.0); id = floor(id / 256.0);
      float g = mod(id, 256.0); id = floor(id / 256.0);
      float b = mod(id, 256.0);
      gl_FragColor = vec4(r / 255.0, g / 255.0, b / 255.0, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
})

function floatTarget() {
  return new THREE.WebGLRenderTarget(TILE, TILE, {
    type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: true,
  })
}

function hidesThings(mesh) {
  const m = mesh.material
  return !Array.isArray(m) && m.visible && !m.transparent && m.depthWrite && !m.alphaTest && !m.alphaMap && m.opacity >= 1 && m.colorWrite !== false
}

async function analyse(modelPath, { pxPerMetre, eps, erode, angles, anchorsOnly = false }) {
  const { url, options } = parseModelPath(modelPath)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.loadAsync(url)

  // Number every triangle of the file: [mesh, primitive] in file order, then its index order.
  const json = gltf.parser.json
  const ranges = [] // { key, first, count }
  let total = 0
  json.meshes.forEach((mesh, mi) => mesh.primitives.forEach((prim, pi) => {
    if ((prim.mode ?? 4) !== 4) return
    const accessor = json.accessors[prim.indices ?? prim.attributes.POSITION]
    const count = accessor.count / 3
    ranges.push({ key: [mi, pi], first: total, count })
    total += count
  }))
  const rangeOf = new Map(ranges.map((r) => [`${r.key[0]}/${r.key[1]}`, r]))
  // Every triangle carries its number (plus one; 0 is the empty background) as a vertex attribute,
  // which survives the wheel rigging's re-cutting of the meshes.
  const converted = new Map()
  gltf.scene.traverse((object) => {
    if (!object.isMesh) return
    const a = gltf.parser.associations.get(object)
    const range = a && rangeOf.get(`${a.meshes}/${a.primitives ?? 0}`)
    if (!range) throw new Error('unmapped mesh ' + object.name)
    if (!converted.has(object.geometry)) {
      const flat = object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()
      const n = flat.attributes.position.count
      if (n / 3 !== range.count) throw new Error('count mismatch ' + object.name)
      const ids = new Float32Array(n)
      for (let v = 0; v < n; v++) ids[v] = range.first + Math.floor(v / 3) + 1
      flat.setAttribute('otid', new THREE.BufferAttribute(ids, 1))
      converted.set(object.geometry, flat)
    }
    object.geometry = converted.get(object.geometry)
  })

  const adapted = adaptGltf(gltf.scene, options, null, url)
  const holder = new THREE.Group()
  holder.rotation.y = FORWARD
  holder.add(adapted.car.root)
  holder.updateMatrixWorld(true)
  const wheelObjects = new Set()
  for (const wheel of adapted.car.wheels) wheel.pivot.traverse((o) => wheelObjects.add(o))

  // Proxies: the same geometry drawn with the id or depth shader, following the real object.
  const pairs = []
  holder.traverseVisible((object) => {
    if (!object.isMesh) return
    if (!object.geometry.attributes.otid) throw new Error('no ids on ' + object.name)
    if (!object.geometry.attributes.found) object.geometry.setAttribute('found', new THREE.BufferAttribute(new Float32Array(object.geometry.attributes.position.count), 1))
    pairs.push({ object, wheel: wheelObjects.has(object), hides: hidesThings(object), side: object.material.side })
  })

  const seen = new Uint8Array(total + 1)
  const camera = new THREE.OrthographicCamera()
  const dir = RACE_VIEW.clone()
  const depthTarget = floatTarget()
  const erodedTarget = floatTarget()
  const idTarget = new THREE.WebGLRenderTarget(TILE, TILE, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), erodeMaterial)
  quad.frustumCulled = false
  const quadScene = new THREE.Scene(); quadScene.add(quad)
  const quadCamera = new THREE.OrthographicCamera()
  erodeMaterial.uniforms.source.value = depthTarget.texture
  erodeMaterial.uniforms.radius.value = erode
  const idMaterials = new Map(), depthMaterials = new Map()
  const idFor = (side) => idMaterials.get(side) ?? idMaterials.set(side, idMaterial(side, erodedTarget.texture, eps)).get(side)
  const depthFor = (side) => depthMaterials.get(side) ?? depthMaterials.set(side, depthMaterial(side)).get(side)
  const pixels = new Uint8Array(TILE * TILE * 4)
  const pixel = 1 / pxPerMetre
  let passes = 0

  function scenes(candidateFilter, occluderFilter) {
    const occluders = new THREE.Scene(), candidates = new THREE.Scene()
    for (const p of pairs) {
      if (occluderFilter(p) && p.hides) {
        const m = new THREE.Mesh(p.object.geometry, depthFor(p.side)); m.matrixAutoUpdate = false; m.userData.source = p.object; occluders.add(m)
      }
      if (candidateFilter(p)) {
        const m = new THREE.Mesh(p.object.geometry, idFor(p.side)); m.matrixAutoUpdate = false; m.userData.source = p.object; candidates.add(m)
      }
    }
    return { occluders, candidates }
  }
  function follow(scene) {
    for (const m of scene.children) m.matrix.copy(m.userData.source.matrixWorld)
  }
  // One camera pose for every view (the whole car's), so every region is measured in the same
  // camera space; a region only narrows the frustum.
  const whole0 = new THREE.Box3().setFromObject(holder)
  const centre0 = whole0.getCenter(new THREE.Vector3())
  camera.position.copy(centre0).addScaledVector(dir, -30)
  camera.lookAt(centre0)
  camera.updateMatrixWorld(true)
  function frame(box) {
    const pts = []
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse))
    return {
      minX: Math.min(...pts.map((p) => p.x)) - 0.01, maxX: Math.max(...pts.map((p) => p.x)) + 0.01,
      minY: Math.min(...pts.map((p) => p.y)) - 0.01, maxY: Math.max(...pts.map((p) => p.y)) + 0.01,
      near: Math.min(...pts.map((p) => -p.z)) - 0.5, far: Math.max(...pts.map((p) => -p.z)) + 0.5,
    }
  }
  // The car's whole box, so occluders are never clipped by the near/far planes.
  const whole = new THREE.Box3().setFromObject(holder)
  function sweep(region, { occluders, candidates }, wholeFrame) {
    follow(occluders); follow(candidates)
    const tileMetres = TILE / pxPerMetre
    const tilesX = Math.ceil((region.maxX - region.minX) / tileMetres), tilesY = Math.ceil((region.maxY - region.minY) / tileMetres)
    const geometries = new Set(candidates.children.map((m) => m.geometry))
    for (let ty = 0; ty < tilesY; ty++) for (let tx = 0; tx < tilesX; tx++) {
      for (const [jx, jy] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) {
        camera.left = region.minX + tx * tileMetres - jx * pixel
        camera.right = camera.left + tileMetres
        camera.bottom = region.minY + ty * tileMetres - jy * pixel
        camera.top = camera.bottom + tileMetres
        camera.near = wholeFrame.near; camera.far = wholeFrame.far
        camera.updateProjectionMatrix()
        renderer.autoClear = false
        renderer.setRenderTarget(depthTarget)
        renderer.setClearColor(0x000000, 1)
        renderer.clear(false, true, false)
        gl.clearColor(1e9, 0, 0, 1)
        gl.clear(gl.COLOR_BUFFER_BIT)
        renderer.render(occluders, camera)
        renderer.setRenderTarget(erodedTarget)
        renderer.render(quadScene, quadCamera)
        for (;;) {
          renderer.setRenderTarget(idTarget)
          renderer.setClearColor(0x000000, 0)
          renderer.clear(true, false, false)
          renderer.render(candidates, camera)
          renderer.readRenderTargetPixels(idTarget, 0, 0, TILE, TILE, pixels)
          passes++
          let added = 0
          for (let i = 0; i < pixels.length; i += 4) {
            if (!pixels[i + 3]) continue
            const id = pixels[i] + pixels[i + 1] * 256 + pixels[i + 2] * 65536
            if (!id || seen[id] === 2) continue
            seen[id] = 2 // seen in this view; marked found below
            added++
          }
          if (!added) break
          for (const g of geometries) {
            const ids = g.attributes.otid.array, found = g.attributes.found.array
            let changed = false
            for (let v = 0; v < ids.length; v++) if (seen[ids[v]] === 2 && !found[v]) { found[v] = 1; changed = true }
            if (changed) g.attributes.found.needsUpdate = true
          }
        }
        // Next view: everything is a candidate again; what was seen stays seen.
        for (let id = 0; id < seen.length; id++) if (seen[id] === 2) seen[id] = 1
        for (const g of geometries) { g.attributes.found.array.fill(0); g.attributes.found.needsUpdate = true }
      }
    }
    renderer.autoClear = true
    renderer.setRenderTarget(null)
  }

  const wholeFrame = frame(whole)
  let afterBody = 0
  if (anchorsOnly) {
    // The wheel rig needs every wheel to keep at least one turning triangle, or it rigs none.
    // The far side's wheels are hidden whole; one triangle of each stays (it shows nowhere).
    for (const wheel of adapted.car.wheels) {
      let id = 0
      wheel.spin.traverse((o) => { if (!id && o.isMesh) id = o.geometry.attributes.otid.array[0] })
      if (id) seen[id] = 1
    }
  } else {
    // Body and everything else at rest. The wheels hide nothing here, since they turn.
    sweep(wholeFrame, scenes(() => true, (p) => !p.wheel), wholeFrame)
    afterBody = seen.reduce((a, b) => a + (b ? 1 : 0), 0)
    // The wheels at every angle they can stop at, each in its own region; here the wheels do
    // hide what is behind them, at that angle.
    if (adapted.car.wheels.length && angles) {
      const wheelScenes = scenes((p) => p.wheel, () => true)
      const regions = adapted.car.wheels.map((w) => {
        // The box of the wheel's bounding sphere about its pivot covers every angle.
        const b = new THREE.Box3().setFromObject(w.pivot)
        const centre = w.pivot.getWorldPosition(new THREE.Vector3())
        let r = 0
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) r = Math.max(r, centre.distanceTo(new THREE.Vector3(x, y, z)))
        return frame(new THREE.Box3(centre.clone().subScalar(r + 0.02), centre.clone().addScalar(r + 0.02)))
      })
      for (let a = 0; a < angles; a++) {
        for (const w of adapted.car.wheels) w.spin.rotation.x = (a / angles) * Math.PI * 2
        holder.updateMatrixWorld(true)
        for (const region of regions) sweep(region, wheelScenes, wholeFrame)
      }
      for (const w of adapted.car.wheels) w.spin.rotation.x = 0
    }
  }

  depthTarget.dispose(); erodedTarget.dispose(); idTarget.dispose()
  const meshes = ranges.map((r) => {
    const bytes = new Uint8Array(Math.ceil(r.count / 8))
    let n = 0
    for (let t = 0; t < r.count; t++) if (seen[r.first + t + 1]) { bytes[t >> 3] |= 1 << (t & 7); n++ }
    let s = ''
    for (const b of bytes) s += String.fromCharCode(b)
    return { mesh: r.key[0], primitive: r.key[1], triangles: r.count, seen: n, bits: btoa(s) }
  })
  return { url, passes, total, afterBody, wheels: adapted.car.wheels.length, meshes }
}

window.analyse = analyse

// Draw the original and the culled file the same way, wheels at many angles, and compare pixels.
async function loadAdapted(modelPath, fileUrl) {
  const { url, options } = parseModelPath(modelPath)
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(fileUrl)
  const adapted = adaptGltf(gltf.scene, options, null, url) // url keys the presets and wheel profile
  const holder = new THREE.Group()
  holder.rotation.y = FORWARD
  holder.add(adapted.car.root)
  return { holder, adapted }
}
async function compare(modelPath, originalUrl, culledUrl, { pxPerMetre, angles, offset = 0.0123 }) {
  const { url } = parseModelPath(modelPath)
  const a = await loadAdapted(modelPath, originalUrl)
  const b = await loadAdapted(modelPath, culledUrl)
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
  const scene = new THREE.Scene()
  scene.environment = env
  scene.add(new THREE.AmbientLight(0xffffff, 0.4))
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(4, 7, 8); scene.add(sun)
  const box = new THREE.Box3().setFromObject(a.holder)
  const dir = RACE_VIEW.clone()
  const camera = new THREE.OrthographicCamera()
  const centre = box.getCenter(new THREE.Vector3())
  camera.position.copy(centre).addScaledVector(dir, -30); camera.lookAt(centre); camera.updateMatrixWorld(true)
  const pts = []
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse))
  camera.left = Math.min(...pts.map((p) => p.x)) - 0.05; camera.right = Math.max(...pts.map((p) => p.x)) + 0.05
  camera.bottom = Math.min(...pts.map((p) => p.y)) - 0.05; camera.top = Math.max(...pts.map((p) => p.y)) + 0.05
  camera.near = 0.1; camera.far = 100; camera.updateProjectionMatrix()
  const w = Math.ceil((camera.right - camera.left) * pxPerMetre), h = Math.ceil((camera.top - camera.bottom) * pxPerMetre)
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4, colorSpace: THREE.SRGBColorSpace })
  renderer.toneMapping = THREE.NeutralToneMapping
  const pa = new Uint8Array(w * h * 4), pb = new Uint8Array(w * h * 4)
  const shoot = (car, angle, into) => {
    scene.add(car.holder)
    for (const wheel of car.adapted.car.wheels) wheel.spin.rotation.x = angle
    renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear()
    renderer.render(scene, camera)
    renderer.readRenderTargetPixels(target, 0, 0, w, h, into)
    scene.remove(car.holder)
  }
  let worst = 0, differing = 0, over8 = 0, coverage = 0
  for (let i = 0; i < angles; i++) {
    const angle = (i / angles) * Math.PI * 2 + offset
    shoot(a, angle, pa); shoot(b, angle, pb)
    for (let p = 0; p < pa.length; p += 4) {
      if (pa[p + 3]) coverage++
      const d = Math.max(Math.abs(pa[p] - pb[p]), Math.abs(pa[p + 1] - pb[p + 1]), Math.abs(pa[p + 2] - pb[p + 2]), Math.abs(pa[p + 3] - pb[p + 3]))
      if (d) differing++
      if (d > 8) over8++
      if (d > worst) worst = d
    }
  }
  renderer.setRenderTarget(null); target.dispose()
  return { url, size: [w, h], angles, carPixelsPerFrame: Math.round(coverage / angles), worst, differingPerFrame: +(differing / angles).toFixed(1), over8PerFrame: +(over8 / angles).toFixed(2) }
}
window.compare = compare
window.ready = true
