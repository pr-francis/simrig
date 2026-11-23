/**
 * Mount a dealt moment from public/assets/moments (copied unchanged)
 * on a section React renders. The kit's loader mounts [data-moment] elements on its own
 * at page load; a single-page app renders the section later, so it is told to wait
 * (window.__momentsManual) and each section mounts itself here.
 */
import { useEffect, type RefObject } from 'react'
import { log } from './log'

declare global {
  interface Window {
    __momentsManual?: boolean
  }
}

interface MomentElement extends HTMLElement {
  __momentP?: Promise<unknown>
  __moment?: unknown
}

interface MomentsModule {
  mount: (element: HTMLElement) => Promise<{ destroy?: () => void } | null>
}

const LOADER = '/assets/moments/moments.js'

export function useMoment(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current as MomentElement | null
    if (!element) return
    let cancelled = false
    let api: { destroy?: () => void } | null = null
    window.__momentsManual = true
    // An absolute URL: Vite's dev server leaves it alone, where it would rewrite a
    // root-relative one into a module request that a file in public/ cannot answer.
    import(/* @vite-ignore */ new URL(LOADER, window.location.origin).href)
      .then((module: MomentsModule) => module.mount(element))
      .then((mounted) => {
        api = mounted
        if (cancelled) api?.destroy?.()
      })
      .catch((error: unknown) => {
        // The section still reads as a plain section; only the moment is missing.
        element.dataset.momentFailed = 'load'
        log.warn('moment', 'the moment did not load, so its section stays still.', error)
      })
    return () => {
      cancelled = true
      api?.destroy?.()
      // The loader caches one mount per element; clear it so a later mount runs again.
      delete element.__momentP
      delete element.__moment
      delete element.dataset.momentMounted
    }
  }, [ref])
}
