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

export default function SceneCanvas({ sceneKey }: { sceneKey: SceneKey | null }) {
  const disableWebGL = useStore((state) => state.disableWebGL)
  const quality = useStore((state) => state.quality)
  const Scene = sceneKey ? scenes[sceneKey] : null
  const active = Scene !== null

  return (
    <div id="scene-layer" className="scene-layer" data-active={active} data-quality={quality} aria-hidden="true">
      <SceneErrorBoundary onError={disableWebGL}>
        <Canvas
          frameloop={active ? 'demand' : 'never'}
          dpr={quality === 'full' ? [1, 1.5] : 1}
          orthographic
          camera={{ near: 0.1, far: 100 }}
          // Neutral tone mapping keeps car paint's hue, where the default bleaches bright colours.
          gl={{ antialias: quality === 'full', powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (event) => {
              event.preventDefault()
              // A removed canvas can emit this during intentional teardown.
              if (gl.domElement.isConnected) disableWebGL()
            })
          }}
        >
          <Suspense fallback={null}>{Scene ? <Scene /> : null}</Suspense>
        </Canvas>
      </SceneErrorBoundary>
    </div>
  )
}
