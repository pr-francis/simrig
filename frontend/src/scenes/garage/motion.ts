/**
 * Motion helpers for the 3D scene. The curves mirror the tokens in tokens.css, so the
 * canvas and the page move in the same family.
 */

/** A critically damped spring (no bounce), solved exactly each step so any frame time is stable. */
export class Spring {
  value: number
  target: number
  velocity = 0
  /** natural frequency in rad/s; the spring settles in about 4.7 / omega seconds */
  omega: number

  constructor(value: number, omega: number) {
    this.value = value
    this.target = value
    this.omega = omega
  }

  /** Advance by dt seconds. Returns true while the spring is still moving. */
  step(dt: number): boolean {
    const y0 = this.value - this.target
    const v0 = this.velocity
    if (y0 === 0 && v0 === 0) return false
    const w = this.omega
    const c = v0 + w * y0
    const e = Math.exp(-w * dt)
    const y = (y0 + c * dt) * e
    this.velocity = (c - w * (y0 + c * dt)) * e
    this.value = this.target + y
    if (Math.abs(y) < 1e-4 && Math.abs(this.velocity) < 1e-3) {
      this.value = this.target
      this.velocity = 0
      return false
    }
    return true
  }

  /** Go straight to a value, e.g. under reduced motion. */
  jump(value: number) {
    this.value = value
    this.target = value
    this.velocity = 0
  }
}

/** CSS cubic-bezier(x1, y1, x2, y2) as a function of progress, solved like the browser does. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i += 1) {
      const error = sampleX(t) - x
      if (Math.abs(error) < 1e-6) break
      const slope = slopeX(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    if (t < 0 || t > 1 || Math.abs(sampleX(t) - x) > 1e-4) {
      // Newton did not converge: fall back to bisection.
      let lo = 0
      let hi = 1
      t = x
      for (let i = 0; i < 30; i += 1) {
        const value = sampleX(t)
        if (Math.abs(value - x) < 1e-6) break
        if (value < x) lo = t
        else hi = t
        t = (lo + hi) / 2
      }
    }
    return sampleY(t)
  }
}

/** --ease-out in tokens.css: entering and settling. */
export const easeOut = cubicBezier(0.23, 1, 0.32, 1)
/** --ease-in-out in tokens.css: moving on screen. */
export const easeInOut = cubicBezier(0.77, 0, 0.175, 1)

/** Frame time, capped so a frame after a long pause (demand mode, a hidden tab) never jumps. */
export function frameTime(delta: number): number {
  return Math.min(Math.max(delta, 0), 1 / 30)
}
