// Cut the triangles the race camera can never see out of the car model files, then prove the
// race looks the same: every car drawn from the original and from the cut file, wheels through a
// full turn, at the largest size the race ever draws it and at four times that, must match pixel
// for pixel. Only then are the cut files written. See README.md.
//
//   node scripts/cull_hidden/run.mjs <folder of original .glb files> [output folder]
//
// Needs Flask running (for the cars' model paths), `npm install` in this folder and in
// frontend/, and a Chrome or Chromium that can use the GPU headless.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { cull } from './cull.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const frontend = resolve(here, '../../frontend')
const [originals, output = join(frontend, 'public/models')] = process.argv.slice(2)
if (!originals) throw new Error('usage: node scripts/cull_hidden/run.mjs <folder of original .glb files> [output folder]')
const api = process.env.SIMRIG_API ?? 'http://127.0.0.1:5000'

// Several resolutions, margins and wheel steps; a triangle seen by any of them stays.
// SMOKE=1 runs one coarse pass, to try the pipeline in a minute; its result will not pass the check.
const RUNS = process.env.SMOKE ? [
  { pxPerMetre: 300, eps: 0.001, erode: 1, angles: 4 },
  { pxPerMetre: 1, eps: 0, erode: 0, angles: 0, anchorsOnly: true },
] : [
  { pxPerMetre: 2000, eps: 0.001, erode: 1, angles: 180 },
  { pxPerMetre: 4000, eps: 0.001, erode: 2, angles: 0 },
  { pxPerMetre: 1000, eps: 0.002, erode: 2, angles: 360 },
  { pxPerMetre: 500, eps: 0.001, erode: 1, angles: 0 },
  { pxPerMetre: 4000, eps: 0.001, erode: 1, angles: 0 },
  { pxPerMetre: 2000, eps: 0.002, erode: 2, angles: 0 },
  { pxPerMetre: 1, eps: 0, erode: 0, angles: 0, anchorsOnly: true },
]
// The race draws a car at most 16rem tall x 1.5 device pixels over 7.25 m: 53 pixels a metre.
const CHECKS = [{ pxPerMetre: 53, angles: 72, offset: 0.0123 }, { pxPerMetre: 212, angles: 90, offset: 0.031 }]

// The page serves the originals as /models/ and the cut files as /culled/.
const served = mkdtempSync(join(tmpdir(), 'cull-hidden-'))
mkdirSync(join(served, 'models'))
mkdirSync(join(served, 'culled'))
for (const name of readdirSync(originals).filter((n) => n.endsWith('.glb'))) copyFileSync(join(originals, name), join(served, 'models', name))

const { createServer } = await import(pathToFileURL(join(frontend, 'node_modules/vite/dist/node/index.js')).href)
const server = await createServer({
  configFile: false,
  root: here,
  publicDir: served,
  logLevel: 'warn',
  server: { port: 4198, strictPort: true, fs: { allow: [frontend, here, served] } },
  resolve: {
    alias: [
      { find: /^three$/, replacement: join(frontend, 'node_modules/three/build/three.module.js') },
      { find: /^three\/addons\/(.*)$/, replacement: join(frontend, 'node_modules/three/examples/jsm/$1') },
      { find: /^@app\/(.*)$/, replacement: join(frontend, 'src/$1') },
    ],
  },
  optimizeDeps: { noDiscovery: true, include: [] },
})
await server.listen()

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    try { return execFileSync('which', [name]).toString().trim() } catch { /* next */ }
  }
  throw new Error('set CHROME to a Chrome or Chromium binary')
}
const profile = mkdtempSync(join(tmpdir(), 'cull-hidden-profile-'))
const port = 9300 + Math.floor(Math.random() * 300)
const flags = (process.env.CHROME_FLAGS ?? '--use-angle=gl --ignore-gpu-blocklist').split(' ').filter(Boolean)
const chrome = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, ...flags, 'about:blank'], { stdio: 'ignore' })
let wsUrl
for (let i = 0; i < 100 && !wsUrl; i++) {
  await new Promise((r) => setTimeout(r, 100))
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl } catch { /* not up yet */ }
}
const ws = new WebSocket(wsUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id) }
})
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
async function call(expression) {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (reply.error || reply.result.exceptionDetails) throw new Error(JSON.stringify(reply.error ?? reply.result.exceptionDetails).slice(0, 800))
  return reply.result.result.value
}

let failed = false
try {
  await send('Page.navigate', { url: 'http://localhost:4198/' })
  for (let i = 0; i < 150 && !(await call('window.ready === true').catch(() => false)); i++) await new Promise((r) => setTimeout(r, 200))
  const cars = (await (await fetch(`${api}/api/cars`)).json()).cars.filter((car) => car.model_path)

  const runs = []
  for (const options of RUNS) {
    const results = []
    for (const car of cars) {
      const t0 = Date.now()
      const result = await call(`analyse(${JSON.stringify(car.model_path)}, ${JSON.stringify(options)})`)
      const seen = result.meshes.reduce((sum, m) => sum + m.seen, 0)
      console.log(`${JSON.stringify(options)} ${car.name}: ${seen} of ${result.total} triangles seen, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
      results.push(result)
    }
    runs.push({ ...options, results })
  }

  for (const car of cars) {
    const url = car.model_path.split('#')[0]
    const name = url.split('/').pop()
    const { glb, before, after } = await cull(readFileSync(join(served, 'models', name)), url, runs)
    writeFileSync(join(served, 'culled', name), glb)
    console.log(`${name}: ${before} -> ${after} triangles (${(100 * after / before).toFixed(1)}%)`)
  }
  for (const car of cars) {
    const name = car.model_path.split('#')[0].split('/').pop()
    for (const check of CHECKS) {
      const result = await call(`compare(${JSON.stringify(car.model_path)}, '/models/${name}', '/culled/${name}', ${JSON.stringify(check)})`)
      console.log(`check ${name} at ${check.pxPerMetre} px/m, ${check.angles} wheel angles: ${result.differingPerFrame} pixels differ (worst ${result.worst})`)
      if (result.worst !== 0) failed = true
    }
  }
  if (failed) {
    console.error('Some pixels differ: nothing written.')
    process.exitCode = 1
  } else {
    for (const car of cars) {
      const name = car.model_path.split('#')[0].split('/').pop()
      copyFileSync(join(served, 'culled', name), join(output, name))
    }
    console.log(`Written to ${output}`)
  }
} finally {
  chrome.kill('SIGKILL')
  await server.close()
  rmSync(profile, { recursive: true, force: true })
  rmSync(served, { recursive: true, force: true })
}
