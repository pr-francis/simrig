import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useStore } from '../../store'
import { story } from '../../lib/story'

// Opt-in diagnostics only. Frame timing never changes the selected graphics.
export function RaceStats() {
  const sample = useRef({ seconds: 0, frames: 0 })
  useFrame(({ gl, frameloop }, delta) => {
    const stats = sample.current
    if (document.hidden || story.finish >= 1 || frameloop === 'never' || delta > 1) {
      stats.frames = stats.seconds = 0
      return
    }
    stats.seconds += delta
    stats.frames++
    if (stats.seconds < 1) return
    const { calls, triangles } = gl.info.render
    const fps = (stats.frames / stats.seconds).toFixed(1)
    console.info(`[SimRig perf] ${useStore.getState().quality} · ${fps} FPS · ${calls} calls · ${triangles} triangles`)
    stats.frames = stats.seconds = 0
  })
  return null
}
