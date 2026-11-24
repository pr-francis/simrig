// Take every screenshot in docs/evidence/ui again, from the production build, on a fresh copy
// of the seed database (the real one is not touched).
//
//   npm --prefix frontend run build
//   node scripts/screenshots.mjs
//
// Needs a Chrome or Chromium (set CHROME if it is not on the PATH). CHROME_FLAGS defaults to
// `--use-angle=gl --ignore-gpu-blocklist`, which uses the GPU when headless on Linux.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'docs/evidence/ui')
const python = join(root, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')
const port = 5090
const base = `http://127.0.0.1:${port}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// A server of our own on a throwaway database, created from the seed with its demo bookings.
const work = mkdtempSync(join(tmpdir(), 'simrig-shots-'))
const server = spawn(python, ['-c', `
from backend.app import create_app
create_app({"DATABASE": ${JSON.stringify(join(work, 'simrig.sqlite'))}}).run(port=${port})
`], { cwd: root, stdio: 'ignore' })
for (let i = 0; i < 100; i++) {
  try { await fetch(`${base}/api/me`); break } catch { await sleep(200) }
}

// The day the journeys use: tomorrow, so every slot is still in the future.
const day = new Date(Date.now() + 86400000)
const D = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`

// A second browser-less client, for the changes a journey needs from someone else.
async function client(email, password, register) {
  let cookie = ''
  const call = async (method, path, body) => {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Cookie: cookie },
      body: body ? JSON.stringify(body) : undefined,
    })
    const set = response.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : null }
  }
  if (register) await call('POST', '/api/register', { name: register, email, password })
  else await call('POST', '/api/login', { email, password })
  return call
}

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable']) {
    try { return execFileSync('which', [name]).toString().trim() } catch { /* next */ }
  }
  throw new Error('set CHROME to a Chrome or Chromium binary')
}
const profile = mkdtempSync(join(tmpdir(), 'simrig-shots-profile-'))
const debugPort = 9500 + Math.floor(Math.random() * 300)
const flags = (process.env.CHROME_FLAGS ?? '--use-angle=gl --ignore-gpu-blocklist').split(' ').filter(Boolean)
const chrome = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, '--hide-scrollbars', ...flags, 'about:blank'], { stdio: 'ignore' })
let wsUrl
for (let i = 0; i < 100 && !wsUrl; i++) {
  await sleep(100)
  try { wsUrl = (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl } catch { /* starting */ }
}
const ws = new WebSocket(wsUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
const listeners = new Set()
ws.addEventListener('message', (event) => {
  const m = JSON.parse(event.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m); pending.delete(m.id) } else for (const l of listeners) l(m)
})
const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const js = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.value

async function viewport(width, height, scale) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: width < 600 })
  await send('Emulation.setTouchEmulationEnabled', { enabled: width < 600 })
}
const desk = () => viewport(1440, 900, 1)
const phone = () => viewport(390, 844, 2)

async function go(path, wait = 2500) {
  await send('Page.navigate', { url: base + path })
  await sleep(wait)
  await js('document.fonts.ready.then(() => true)')
}
async function shot(name, { full = false, clip } = {}) {
  let params = { format: 'png' }
  if (clip) params = { ...params, clip: { ...clip, scale: 1 } }
  else if (full) {
    const { cssContentSize: size, cssLayoutViewport: view } = await send('Page.getLayoutMetrics')
    params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width: view.clientWidth, height: Math.min(size.height, 3200), scale: 1 } }
  }
  const { data } = await send('Page.captureScreenshot', params)
  writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64'))
  console.log(`  ${name}.png`)
}
const click = (text) => js(`(() => { const b = [...document.querySelectorAll('button, a')].find((e) => e.textContent.trim() === ${JSON.stringify(text)} && !e.disabled); if (b) b.click(); return !!b })()`)
const login = (email, password) => js(`fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${JSON.stringify({ email, password })}) }).then((r) => r.status)`)
const logout = () => js(`fetch('/api/logout', { method: 'POST' }).then((r) => r.status)`)
const scrollTo = (selector) => js(`(() => { document.documentElement.style.scrollSnapType = 'none'; document.querySelector(${JSON.stringify(selector)})?.scrollIntoView({ block: 'start', behavior: 'instant' }); return true })()`)

try {
  await send('Page.enable')
  await send('Runtime.enable')
  const PLAYER = ['player@simrig.test', 'simrig-player']
  const STAFF = ['staff@simrig.test', 'simrig-staff']

  console.log('Home, top bar, 404, credits')
  await desk()
  await go('/', 5000)
  await shot('home-1440')
  await shot('topbar-home-1440', { clip: { x: 0, y: 0, width: 1440, height: 120 } })
  await scrollTo('#who'); await sleep(2500)
  await shot('home-race-1440')
  await scrollTo('#board'); await sleep(2500)
  await shot('home-board-1440')
  await phone()
  await go('/', 5000)
  await shot('home-390')
  await scrollTo('#today'); await sleep(2500)
  await shot('home-race-390')
  // Without WebGL the home page keeps its pictures and loses the race.
  const noWebgl = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : g.call(this, type, ...rest) } })()` })
  await desk(); await go('/', 5000); await shot('home-no-webgl-1440')
  await phone(); await go('/', 5000); await shot('home-no-webgl-390')
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: noWebgl.identifier })
  await desk()
  await go('/no-such-page', 3000); await shot('not-found-1440')
  await go('/credits', 3000); await shot('credits-1440')
  await phone()
  await go('/no-such-page', 3000); await shot('not-found-390')
  await go('/login'); await shot('login-390', { full: true })

  console.log('J1 Browse')
  await desk()
  await go('/rigs'); await shot('topbar-1440', { clip: { x: 0, y: 0, width: 1440, height: 120 } })
  await js('window.scrollTo(0, 260)'); await sleep(800)
  await shot('topbar-bend-1440', { clip: { x: 0, y: 0, width: 1440, height: 120 } })
  await go(`/rigs?setup=vr&date=${D}`); await shot('j1-rigs-vr-1440', { full: true })
  await go(`/rigs?setup=single&vr=1&date=${D}`); await shot('j1-empty-state-1440')
  await go('/leaderboard'); await shot('j1-leaderboard-1440', { full: true })
  await phone()
  await go(`/rigs?setup=vr&date=${D}`); await shot('j1-rigs-vr-390', { full: true })
  await go(`/rigs?setup=single&vr=1&date=${D}`); await shot('j1-empty-state-390')
  await go('/leaderboard'); await shot('j1-leaderboard-390', { full: true })

  console.log('J2 Create')
  await desk()
  await go('/'); await login(...PLAYER)
  await go('/bookings'); await shot('topbar-player-1440', { clip: { x: 0, y: 0, width: 1440, height: 120 } })
  await phone(); await go('/bookings'); await shot('topbar-player-390', { clip: { x: 0, y: 0, width: 390, height: 140 } })
  await desk()
  // 201: rig 1, 10:00 for an hour.
  await go(`/book/1?date=${D}&start=10:00`); await click('Book this session'); await sleep(1500)
  await shot('j2-201-booked', { full: true })
  await phone(); await go(`/book/5?date=${D}&start=15:00`); await click('Book this session'); await sleep(1500)
  await shot('j2-201-booked-390', { full: true })
  // 400: the same form, with the request's duration changed on its way to the server, as a
  // client that skips the form's own choices would send it.
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/bookings', requestStage: 'Request' }] })
  const tamper = async (m) => {
    if (m.method !== 'Fetch.requestPaused') return
    const { requestId, request } = m.params
    if (request.method === 'POST' && request.postData) {
      const body = JSON.parse(request.postData)
      body.duration_minutes = 45
      await send('Fetch.continueRequest', { requestId, postData: Buffer.from(JSON.stringify(body)).toString('base64') })
    } else await send('Fetch.continueRequest', { requestId })
  }
  listeners.add(tamper)
  await desk(); await go(`/book/6?date=${D}&start=14:00`); await click('Book this session'); await sleep(1500)
  await shot('j2-400-duration', { full: true })
  await phone(); await go(`/book/6?date=${D}&start=14:00`); await click('Book this session'); await sleep(1500)
  await shot('j2-400-duration-390', { full: true })
  listeners.delete(tamper)
  await send('Fetch.disable')
  // 409 overlap: another player takes the slot while this form is open.
  const rival = await client('rival@simrig.test', 'rival-password', 'Rival Driver')
  await desk(); await go(`/book/3?date=${D}&start=12:00`)
  await rival('POST', '/api/bookings', { rig_id: 3, start: `${D}T12:00`, duration_minutes: 60 })
  await click('Book this session'); await sleep(1500)
  await shot('j2-409-overlap', { full: true })
  await phone(); await go(`/book/4?date=${D}&start=12:00`)
  const rival2 = await client('rival2@simrig.test', 'rival-password', 'Second Rival')
  await rival2('POST', '/api/bookings', { rig_id: 4, start: `${D}T12:00`, duration_minutes: 60 })
  await click('Book this session'); await sleep(1500)
  await shot('j2-409-overlap-390', { full: true })
  // 409 two upcoming: the player already has two (10:00 and 15:00); a third try.
  await desk(); await go(`/book/6?date=${D}&start=16:00`); await click('Book this session'); await sleep(1500)
  await shot('j2-409-two-upcoming', { full: true })
  // Cancel the second one.
  await go('/bookings')
  await js(`(() => { const items = [...document.querySelectorAll('.booking')]; const row = items.find((li) => li.textContent.includes('15:00')); row?.querySelector('button')?.click(); return !!row })()`)
  await sleep(600)
  await shot('bookings-before-cancel', { full: true })
  await click('Yes, cancel it'); await sleep(1500)
  await shot('bookings-after-cancel', { full: true })

  console.log('J3 Update')
  const player = await client(...PLAYER)
  const mine = (await player('GET', `/api/bookings?date=${D}`)).body
  const booking = (mine.bookings ?? mine).find((b) => b.status === 'booked' && b.start.endsWith('10:00'))
  await logout(); await login(...STAFF)
  await go(`/staff?date=${D}`); await shot('staff-day', { full: true })
  const staff = await client(...STAFF)
  await go(`/staff?date=${D}`)
  await js(`(() => { const row = [...document.querySelectorAll('.booking')].find((li) => li.textContent.includes('10:00') && li.textContent.includes('Check in')); [...(row?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim() === 'Check in')?.click(); return !!row })()`)
  await sleep(1200)
  await staff('POST', `/api/bookings/${booking.id}/laps`, { track_id: 1, car_id: 3, lap_ms: 92417 })
  await go(`/staff?date=${D}`)
  await js(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Complete session'); b?.click(); return !!b })()`)
  await sleep(1500)
  await shot('staff-after-lap', { full: true })
  await phone(); await go(`/staff?date=${D}`); await shot('staff-after-lap-390', { full: true })
  await desk(); await go('/leaderboard?track=1&car=3'); await shot('leaderboard-after-lap', { full: true })
  await logout(); await login(...PLAYER)
  await go('/bookings'); await shot('bookings-after-staff', { full: true })
  await phone(); await go('/bookings'); await shot('bookings-after-staff-390', { full: true })
  await desk(); await go('/staff'); await shot('staff-as-player-1440')
} finally {
  chrome.kill('SIGKILL')
  server.kill()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true })
  rmSync(work, { recursive: true, force: true })
}
