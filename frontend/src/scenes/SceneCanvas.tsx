/**
 * The one persistent <Canvas>. It mounts the first time a route with a scene is
 * visited and then stays mounted, hidden and paused on routes without one, so
 * later scenes plug into the same WebGL context instead of creating new ones.
 */
import { Component, Suspense, type ReactNode } from 'react'
import { NeutralToneMapping } from 'three'
import { Canvas } from '@react-three/fiber'
import { useStore } from '../store'
import { scenes, type SceneKey } from './registry'
import { log } from '../lib/log'

class SceneErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    log.warn('scene', 'the 3D scene failed, so the poster stays in its place.', error)
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function isPhone(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
}

export default function SceneCanvas({ sceneKey }: { sceneKey: SceneKey | null }) {
  const reducedMotion = useStore((state) => state.reducedMotion)
  const heroInView = useStore((state) => state.heroInView)
  const autoRotate = useStore((state) => state.autoRotate)
  const disableWebGL = useStore((state) => state.disableWebGL)
  const Scene = sceneKey ? scenes[sceneKey] : null
  const active = Scene !== null

  // Only draw continuously while the turntable is turning on screen. Otherwise a frame
  // is drawn on demand: a drag, a paint change or a resize.
  const turning = autoRotate && !reducedMotion && heroInView
  const frameloop = !active ? 'never' : turning ? 'always' : 'demand'

  return (
    <div id="scene-layer" className="scene-layer" data-active={active} aria-hidden="true">
      <SceneErrorBoundary onError={disableWebGL}>
        <Canvas
          frameloop={frameloop}
          dpr={isPhone() ? [1, 1.5] : [1, 2]}
          camera={{ position: [6, 2, 6], fov: 30, near: 0.1, far: 80 }}
          // Neutral tone mapping keeps car paint's hue, where the default bleaches bright colours.
          gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (event) => {
              event.preventDefault()
              disableWebGL()
            })
          }}
        >
          <Suspense fallback={null}>{Scene ? <Scene /> : null}</Suspense>
        </Canvas>
      </SceneErrorBoundary>
    </div>
  )
}
