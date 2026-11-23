import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

interface LoadState<T> {
  data: T | null
  error: Error | null
  loading: boolean
}

const loadingState = { data: null, error: null, loading: true } as const

function sameDeps(previous: readonly unknown[], current: readonly unknown[]) {
  return previous.length === current.length && previous.every((value, i) => Object.is(value, current[i]))
}

/** Keep the current result during a refresh, but never reuse it for different inputs. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, deps: readonly unknown[]) {
  const [request, setRequest] = useState<{ deps: readonly unknown[]; result: LoadState<T> }>({
    deps,
    result: loadingState,
  })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setRequest((previous) => ({
      deps,
      result: sameDeps(previous.deps, deps) ? { ...previous.result, loading: true, error: null } : loadingState,
    }))
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setRequest({ deps, result: { data, error: null, loading: false } })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        setRequest((previous) => ({
          deps,
          result: {
            data: sameDeps(previous.deps, deps) ? previous.result.data : null,
            error: error instanceof Error ? error : new Error(String(error)),
            loading: false,
          },
        }))
      },
    )
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const result = sameDeps(request.deps, deps) ? request.result : loadingState
  return { ...result, reload }
}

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
