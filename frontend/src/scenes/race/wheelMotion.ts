// Smooth the shutter, not the wheel rotation. Preserve the short exposure on
// fast displays and cap it so a loading hitch cannot smear the next frames.
export function shutterTime(previous: number, delta: number) {
  const interval = Math.max(1 / 150, Math.min(1 / 45, delta))
  return previous + (interval - previous) * (1 - Math.exp(-interval * 12))
}
