/**
 * Typed client for the Flask API. Every call goes to our own /api on the same
 * origin (Vite proxies it in development), so the session cookie just works.
 */

export type Role = 'player' | 'staff'
export type Setup = 'single' | 'triple' | 'vr'
export type SlotState = 'free' | 'taken' | 'mine' | 'past' | 'closed'
export type BookingStatus = 'booked' | 'checked_in' | 'completed' | 'no_show' | 'cancelled'
export type StaffStatus = 'checked_in' | 'completed' | 'no_show'

export interface User {
  id: number
  name: string
  email: string
  role: Role
}

export interface Slot {
  start: string
  end: string
  state: SlotState
}

export interface Rig {
  id: number
  name: string
  setup_type: Setup
  has_vr: boolean
  screens: number
  spec: string
  status: 'active' | 'maintenance'
  free_slots: number
  slots: Slot[]
}

export interface DayMeta {
  date: string
  opening: string
  closing: string
  slot_minutes: number
}

export interface RigsResponse extends DayMeta {
  filters: { setup: Setup | null; vr: boolean }
  rigs: Rig[]
}

export interface RigResponse extends DayMeta {
  rig: Rig
}

export interface Lap {
  id: number
  lap_ms: number
  track: { id: number; name: string }
  car: { id: number; name: string }
  recorded_at: string
}

export interface Booking {
  id: number
  status: BookingStatus
  start: string
  end: string
  duration_minutes: number
  created_at: string
  rig: { id: number; name: string; setup_type: Setup }
  user: { id: number; name: string }
  laps: Lap[]
}

export interface BookingsResponse {
  date: string | null
  bookings: Booking[]
}

export interface Track {
  id: number
  name: string
  country: string
  length_km: number
}

export interface Car {
  id: number
  name: string
  class: string
  model_path: string | null
  palette: string[]
}

export interface ReferenceLap {
  driver_code: string
  season: number
  lap_ms: number
}

export interface LeaderboardRow {
  position: number
  user_id: number
  name: string
  best_lap_ms: number
  laps: number
  set_at: string
  gap_to_leader_ms: number
  interval_ms: number | null
  gap_to_pro_ms: number | null
  is_me: boolean
}

export interface Leaderboard {
  track: Track
  car: { id: number; name: string; class: string }
  reference: ReferenceLap | null
  rows: LeaderboardRow[]
}

/** An HTTP error from the API, with the server's message and status code. */
export class ApiError extends Error {
  readonly status: number
  readonly field?: string

  constructor(status: number, message: string, field?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.field = field
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  json?: unknown
  signal?: AbortSignal
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await send<T>(path, options)
  } catch (error) {
    // Retry a transient read once. Never replay a booking or other mutation.
    if ((options.method ?? 'GET') !== 'GET' || !(error instanceof ApiError)
      || ![0, 408, 502, 503, 504].includes(error.status)) throw error
    await new Promise((resolve) => setTimeout(resolve, 300))
    options.signal?.throwIfAborted()
    return send<T>(path, options)
  }
}

async function send<T>(path: string, options: RequestOptions): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  let body: string | undefined
  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.json)
  }

  let response: Response
  let text: string
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
      credentials: 'same-origin',
      signal: options.signal,
      priority: 'high',
    })
    text = await response.text()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'The SimRig server is not responding. Check that Flask is running.')
  }

  if (response.status === 204) return undefined as T
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }
  if (!response.ok) {
    const payload = (data ?? {}) as { error?: string; field?: string }
    throw new ApiError(response.status, payload.error ?? `Request failed with status ${response.status}.`, payload.field)
  }
  if (data === null) throw new ApiError(0, 'The server returned an invalid response. Please try again.')
  return data as T
}

function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '' || value === false) continue
    search.set(key, value === true ? '1' : String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const api = {
  me: (signal?: AbortSignal) => request<{ user: User | null }>('/me', { signal }),
  login: (email: string, password: string) =>
    request<{ user: User }>('/login', { method: 'POST', json: { email, password } }),
  register: (name: string, email: string, password: string) =>
    request<{ user: User }>('/register', { method: 'POST', json: { name, email, password } }),
  logout: () => request<void>('/logout', { method: 'POST' }),

  rigs: (filters: { setup?: Setup | null; vr?: boolean; date?: string | null }, signal?: AbortSignal) =>
    request<RigsResponse>(`/rigs${query({ setup: filters.setup, vr: filters.vr, date: filters.date })}`, { signal }),
  rig: (id: number, date: string | null, signal?: AbortSignal) =>
    request<RigResponse>(`/rigs/${id}${query({ date })}`, { signal }),
  tracks: (signal?: AbortSignal) => request<{ tracks: Track[] }>('/tracks', { signal }),
  cars: (signal?: AbortSignal) => request<{ cars: Car[] }>('/cars', { signal }),

  bookings: (date?: string | null, signal?: AbortSignal) =>
    request<BookingsResponse>(`/bookings${query({ date })}`, { signal }),
  createBooking: (rigId: number, start: string, durationMinutes: number) =>
    request<Booking>('/bookings', {
      method: 'POST',
      json: { rig_id: rigId, start, duration_minutes: durationMinutes },
    }),
  cancelBooking: (id: number) => request<Booking>(`/bookings/${id}`, { method: 'DELETE' }),
  setStatus: (id: number, status: StaffStatus) =>
    request<Booking>(`/bookings/${id}`, { method: 'PATCH', json: { status } }),
  addLap: (id: number, trackId: number, carId: number, lapMs: number) =>
    request<Lap>(`/bookings/${id}/laps`, {
      method: 'POST',
      json: { track_id: trackId, car_id: carId, lap_ms: lapMs },
    }),

  leaderboard: (trackId: number, carId: number, signal?: AbortSignal) =>
    request<Leaderboard>(`/leaderboard${query({ track: trackId, car: carId })}`, { signal }),
}
