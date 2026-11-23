/**
 * The garage's moving parts, kept out of the React components: the camera's place along
 * the row, each car's turntable angle and leftover spin, and per-car tweens for the
 * paint, the light and rolling into the bay. Components call these once per frame.
 */
import { Color, Vector3, type Camera, type Texture } from 'three'
import type { BuiltCar } from '../cars/design'
import type { PaintColours } from '../cars/materials'
import { easeInOut, easeOut, Spring } from './motion'

export const POLAR_ANGLE = 1.29 // radians from straight up: a low three-quarter view
export const AZIMUTH = 0.9 // radians round from the cars' noses: a front three-quarter view
export const SPACING = 7.5 // metres between parked cars
const PARKED_LIGHT = 0.035 // how much studio light reaches a car the camera has left
const AUTO_TURN = 0.08 // rad/s, about one turn every 80 seconds
const KICK_MAX = 14 // rad/s: a click spins the car about 260 degrees
const MOMENTUM_DECAY = 0.32 // seconds for a flick's spin to fall to a third
const ROLL_IN = 1.1 // metres a newly chosen car rolls into its bay
const ROLL_MS = 850
const PAINT_MS = 420
const PAINT_REDUCED_MS = 200

/** The row runs along the camera's right, so panning along it slides cars sideways on screen. */
const ROW = new Vector3(Math.cos(AZIMUTH), 0, -Math.sin(AZIMUTH))
const VIEW = new Vector3()
/** How far the cursor swings the camera round the car (radians) and tips it up and down. */
export const LOOK_AZIMUTH = 0.12
export const LOOK_POLAR = 0.04

/** Where car `index` of `count` parks (a fractional index lies between two bays). */
export function bay(index: number, count: number, out = new Vector3()) {
  return out.copy(ROW).multiplyScalar((index - (count - 1) / 2) * SPACING)
}

/**
 * Point the camera at a height above a place on the row, from the three-quarter angle.
 * `swingX` and `swingY` are the cursor's offset from the middle of the screen, from -1 to 1: it
 * swings the camera a little round the car, so the paint's reflections slide as it moves.
 */
export function aimCamera(
  camera: Camera,
  index: number,
  count: number,
  lookY: number,
  distance: number,
  scratch: Vector3,
  swingX = 0,
  swingY = 0,
) {
  bay(index, count, scratch)
  scratch.y = lookY
  VIEW.setFromSphericalCoords(1, POLAR_ANGLE + swingY * LOOK_POLAR, AZIMUTH + swingX * LOOK_AZIMUTH)
  camera.position.copy(scratch).addScaledVector(VIEW, distance)
  camera.lookAt(scratch)
}

/** Shared state of the whole garage. */
export class GarageMotion {
  /** the camera's place along the row, as a fractional car index */
  readonly pan = new Spring(0, 7)
  /** where the cursor is, from -1 to 1 across and down the screen, eased */
  readonly lookX = new Spring(0, 5)
  readonly lookY = new Spring(0, 5)
  private yaws = new Map<number, number>()
  private momentum = 0
  private placed = false
  dragging = false

  /** Head for car `index`; the first call, and any call under reduced motion, jumps there. */
  aim(index: number, jump: boolean) {
    this.pan.target = index
    if (!this.placed || jump) this.pan.jump(index)
    this.placed = true
  }

  /** Advance the pan; true while it is still moving. */
  stepPan(dt: number): boolean {
    return this.pan.step(dt)
  }

  /** Advance the cursor's eased position; true while it is still moving. */
  stepLook(dt: number): boolean {
    const x = this.lookX.step(dt)
    const y = this.lookY.step(dt)
    return x || y
  }

  yaw(id: number): number {
    return this.yaws.get(id) ?? 0
  }

  turn(id: number, radians: number) {
    this.yaws.set(id, this.yaw(id) + radians)
  }

  /** A finger landing on a spinning car stops it. */
  grab() {
    this.momentum = 0
    this.dragging = true
  }

  release(spin: number) {
    this.dragging = false
    this.momentum = Math.max(-5, Math.min(5, spin))
  }

  /** A click's spin: the car turns about two thirds of a lap and slows to a stop. */
  kick(spin: number) {
    this.momentum = Math.max(-KICK_MAX, Math.min(KICK_MAX, spin))
  }

  /** Spin left over from a flick, or the slow turntable. True while a flick is still decaying. */
  stepTurntable(id: number, dt: number, autoTurn: boolean): boolean {
    if (this.dragging) return false
    if (this.momentum !== 0) {
      this.turn(id, this.momentum * dt)
      this.momentum *= Math.exp(-dt / MOMENTUM_DECAY)
      if (Math.abs(this.momentum) < 0.02) this.momentum = 0
      return true
    }
    if (autoTurn) this.turn(id, AUTO_TURN * dt)
    return false
  }
}

/** One parked car: its light, paint and roll-in. */
export class CarMotion {
  private light = -1
  private paint = {
    start: 0,
    duration: PAINT_MS,
    active: false,
    from: [new Color(), new Color(), new Color()],
    to: [new Color(), new Color(), new Color()],
  }
  private roll = { start: 0, active: false }
  private environment: Texture | null = null
  readonly car: BuiltCar

  constructor(car: BuiltCar) {
    this.car = car
  }

  /** Tween the livery towards new colours. */
  repaint(colours: PaintColours, reducedMotion: boolean) {
    const { primary, secondary, accent } = this.car.materials.colours
    const p = this.paint
    p.from[0].copy(primary)
    p.from[1].copy(secondary)
    p.from[2].copy(accent)
    p.to[0].set(colours.primary)
    p.to[1].set(colours.secondary)
    p.to[2].set(colours.accent)
    p.duration = reducedMotion ? PAINT_REDUCED_MS : PAINT_MS
    p.start = performance.now()
    p.active = true
  }

  /** Tip the body on its springs: `pitch` forward (negative: back), `roll` towards the right. */
  lean(pitch: number, roll: number) {
    this.car.body.rotation.x = pitch
    this.car.body.rotation.z = roll
  }

  /** Roll forward into the bay, wheels turning, with a small brake dive at the end. */
  rollIn() {
    this.roll = { start: performance.now(), active: true }
  }

  /**
   * `away`: how many bays the camera is from this car. `environment`: the studio light,
   * once it has loaded. Returns true while anything moves.
   */
  update(away: number, environment: Texture | null): boolean {
    const now = performance.now()
    let moving = false
    if (environment && environment !== this.environment) {
      this.car.materials.setEnvironment(environment)
      this.environment = environment
      this.light = -1
    }

    // The studio light follows the camera along the row.
    const level = 1 - (1 - PARKED_LIGHT) * easeInOut(Math.min(1, away))
    if (Math.abs(level - this.light) > 0.002) {
      this.car.materials.setLight(level)
      this.light = level
    }

    const p = this.paint
    if (p.active) {
      const t = Math.min(1, (now - p.start) / p.duration)
      const e = easeInOut(t)
      const { primary, secondary, accent } = this.car.materials.colours
      primary.lerpColors(p.from[0], p.to[0], e)
      secondary.lerpColors(p.from[1], p.to[1], e)
      accent.lerpColors(p.from[2], p.to[2], e)
      if (t >= 1) p.active = false
      moving = true
    }

    if (this.roll.active) {
      const t = Math.min(1, (now - this.roll.start) / ROLL_MS)
      const travelled = ROLL_IN * easeOut(t)
      this.car.root.position.z = travelled - ROLL_IN
      for (const wheel of this.car.wheels) wheel.spin.rotation.x = travelled / wheel.radius
      this.car.body.rotation.x = 0.012 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.45) / 0.55)))
      if (t >= 1) {
        this.roll.active = false
        this.car.root.position.z = 0
        this.car.body.rotation.x = 0
      }
      moving = true
    }
    return moving
  }
}
