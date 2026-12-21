import assert from 'node:assert/strict'
import { test } from 'node:test'
import { api, ApiError } from './api.ts'

test('home reads recover from a dropped connection or temporary server error', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ cars: [] }))
  fetch.mock.mockImplementationOnce(async () => { throw new TypeError('connection lost') })
  assert.deepEqual(await api.cars(), { cars: [] })
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 503 }))
  assert.deepEqual(await api.cars(), { cars: [] })
  assert.equal(fetch.mock.callCount(), 4)
})

test('do not replay writes, client errors or cancelled requests', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  await assert.rejects(api.createBooking(1, '10:00', 30), ApiError)
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 404 }))
  await assert.rejects(api.rigs({}), ApiError)
  const controller = new AbortController()
  const read = api.tracks(controller.signal)
  controller.abort()
  await assert.rejects(read, { name: 'AbortError' })
  assert.equal(fetch.mock.callCount(), 3)
})
