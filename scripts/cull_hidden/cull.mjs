// Remove the triangles no visibility run saw, by rewriting only a GLB's index buffers.
// Every other byte (vertex data, textures, materials, nodes) is copied unchanged, so a file
// cut with nothing removed comes out byte for byte the same.
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

// The wheel rig (frontend/src/scenes/cars/importedWheels.ts) cuts these meshes by connected
// parts, so taking triangles out could move a part between wheel and body. They stay whole.
const MIXED = [/^Object_16$/, /SM_Brake_FL/]

export async function cull(glb, file, runs) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const jsonLength = glb.readUInt32LE(12)
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'))
  const binHeader = 20 + jsonLength
  let bin = Buffer.from(glb.subarray(binHeader + 8, binHeader + 8 + glb.readUInt32LE(binHeader)))

  // Union of what every run saw, per "mesh/primitive".
  const seen = new Map()
  for (const run of runs) {
    const car = run.results.find((r) => r.url === file)
    if (!car) continue
    for (const m of car.meshes) {
      const key = `${m.mesh}/${m.primitive}`
      const bytes = Buffer.from(m.bits, 'base64')
      const set = seen.get(key) ?? { triangles: m.triangles, bits: new Uint8Array(bytes.length) }
      if (set.triangles !== m.triangles) throw new Error(`${file}: triangle count differs for ${key}`)
      bytes.forEach((b, i) => { set.bits[i] |= b })
      seen.set(key, set)
    }
  }
  if (!seen.size) throw new Error(`${file}: no visibility runs`)
  const untouched = new Set(json.nodes.filter((n) => n.mesh !== undefined && MIXED.some((re) => re.test(n.name ?? ''))).map((n) => n.mesh))

  const byView = new Map()
  json.meshes.forEach((mesh, mi) => mesh.primitives.forEach((prim, pi) => {
    if ((prim.mode ?? 4) !== 4 || prim.indices === undefined) return
    const accessor = json.accessors[prim.indices]
    const list = byView.get(accessor.bufferView) ?? []
    list.push({ accessor, key: `${mi}/${pi}`, keep: untouched.has(mi) })
    byView.set(accessor.bufferView, list)
  }))

  let before = 0, after = 0
  for (const [viewIndex, entries] of byView) {
    const view = json.bufferViews[viewIndex]
    const ext = view.extensions?.EXT_meshopt_compression
    if (!ext || ext.mode !== 'TRIANGLES') throw new Error(`${file}: index view ${viewIndex} is not meshopt TRIANGLES`)
    const size = ext.byteStride
    const decoded = new Uint8Array(ext.count * size)
    MeshoptDecoder.decodeGltfBuffer(decoded, ext.count, size, bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), ext.mode, ext.filter)
    const Indices = size === 2 ? Uint16Array : Uint32Array
    const all = new Indices(decoded.buffer)
    // The view again: each accessor's surviving triangles, in their order, one after another.
    const packed = []
    for (const e of entries.sort((a, b) => (a.accessor.byteOffset ?? 0) - (b.accessor.byteOffset ?? 0))) {
      const start = (e.accessor.byteOffset ?? 0) / size
      const source = all.subarray(start, start + e.accessor.count)
      const count = source.length / 3
      before += count
      const set = e.keep ? null : seen.get(e.key)
      let kept = []
      if (!set) kept = Array.from(source)
      else {
        if (set.triangles !== count) throw new Error(`${file} ${e.key}: ${count} triangles in the file, ${set.triangles} in the runs`)
        for (let t = 0; t < count; t++) if (set.bits[t >> 3] & (1 << (t & 7))) kept.push(source[t * 3], source[t * 3 + 1], source[t * 3 + 2])
        // Nothing of it ever shows: one zero-area triangle keeps the primitive, and its vertices,
        // which count towards the model's fitted size. It draws nothing.
        if (!kept.length) kept = [source[0], source[0], source[0]]
      }
      after += kept.length / 3
      e.accessor.byteOffset = packed.length * size
      e.accessor.count = kept.length
      for (const v of kept) packed.push(v)
    }
    const indices = new Indices(packed)
    const encoded = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(indices.buffer), indices.length, size, 'TRIANGLES')
    // The new data goes where the old was, and everything after it moves up (4-byte aligned).
    const oldStart = ext.byteOffset, oldSpan = Math.ceil(ext.byteLength / 4) * 4
    const replacement = Buffer.alloc(Math.ceil(encoded.length / 4) * 4)
    replacement.set(encoded)
    const delta = oldSpan - replacement.length
    bin = Buffer.concat([bin.subarray(0, oldStart), replacement, bin.subarray(oldStart + oldSpan)])
    for (const v of json.bufferViews) {
      if (v.buffer === 0 && v.byteOffset > oldStart) v.byteOffset -= delta
      const x = v.extensions?.EXT_meshopt_compression
      if (x && x.buffer === 0 && x.byteOffset > oldStart) x.byteOffset -= delta
    }
    ext.byteLength = encoded.length
    ext.count = indices.length
    view.byteLength = indices.length * size
  }
  json.buffers[0].byteLength = bin.length

  const text = Buffer.from(JSON.stringify(json), 'utf8')
  const jsonChunk = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
  const binChunk = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4, 0)])
  const head = (length, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(length, 0); h.writeUInt32LE(type, 4); return h }
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonChunk.length + 8 + binChunk.length, 8)
  const out = Buffer.concat([header, head(jsonChunk.length, 0x4e4f534a), jsonChunk, head(binChunk.length, 0x004e4942), binChunk])
  return { glb: out, before, after }
}
