/**
 * Which route shows which 3D scene. Every scene renders inside the one persistent
 * <Canvas> in the app shell, so adding a scene later (Garage, Telemetry Theatre,
 * Drift Lab, Legends) means a new file in src/scenes/ plus one entry here.
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export type SceneKey = 'home'

export const scenes: Record<SceneKey, LazyExoticComponent<ComponentType>> = {
  home: lazy(() => import('./HomeScene')),
}

export function sceneFor(pathname: string): SceneKey | null {
  if (pathname === '/') return 'home'
  return null
}
