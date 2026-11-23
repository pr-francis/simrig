import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

interface LoadState<T> {
  data: T | null
  error: Error | null
  loading: boolean
}

/**
 * Run an async loader when `deps` change, cancelling the previous request.
 * Keeps the last data while reloading so lists do not flash empty.
 */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]) {
  const [state, setState] = useState<LoadState<T>>({ data: null, error: null, loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState((previous) => ({ ...previous, loading: true, error: null }))
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ data, error: null, loading: false })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setState((previous) => ({
          data: previous.data,
          error: error instanceof Error ? error : new Error(String(error)),
          loading: false,
        }))
      },
    )
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { ...state, reload }
}

/** Sets the document title as "<page> | SimRig". */
/** The home page's title, as index.html also has it: the name, then what it is. */
export const HOME_TITLE = 'SimRig: sim racing rigs by the half hour'

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | SimRig` : HOME_TITLE
  }, [title])
}

/** Whether a CSS media query matches now, kept up to date as the window changes. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
