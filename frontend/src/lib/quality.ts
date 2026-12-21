export type Quality = 'full' | 'lite' | 'off'

export function qualityOverride(search: string): Quality | null {
  const value = new URLSearchParams(search).get('quality')
  if (value === 'still' || value === 'none') return 'off' // Old comparison links now show the no-race page.
  return value === 'full' || value === 'lite' || value === 'off' ? value : null
}

interface GraphicsProfile {
  renderer: string
  threads?: number
  memoryGB?: number
  pixels: number
}

// A conservative estimate for this scene. Only known faster GPU families get
// live models. A masked or unfamiliar renderer can still use the cached views.
export function predictQuality({ renderer, threads, memoryGB, pixels }: GraphicsProfile): Quality {
  if (/swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver|lavapipe/i.test(renderer)) return 'off'
  if ((memoryGB ?? Infinity) <= 2 || (threads ?? Infinity) <= 2) return 'off'

  const constrained = (threads ?? Infinity) <= 4 || (memoryGB ?? Infinity) <= 4
  if (constrained && pixels > 4_000_000) return 'off'
  if (constrained || pixels > 9_000_000) return 'lite'

  const fast = /\b(?:GeForce (?:GTX|RTX)|RTX \d|Radeon(?:\(TM\))? (?:RX|Pro) |Arc(?:\(TM\))? [AB]\d{3}|Apple M\d)/i
  return fast.test(renderer) ? 'full' : 'lite'
}

const shortcuts = { Digit1: 'auto', Digit2: 'full', Digit3: 'lite', Digit4: 'off' } as const

export function graphicsShortcut(event: Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey' | 'repeat' | 'isComposing'>) {
  if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.isComposing) return
  if (Object.hasOwn(shortcuts, event.code)) return shortcuts[event.code as keyof typeof shortcuts]
}

// Decide synchronously in the existing WebGL 2 probe, before React can request
// the scene chunk. No test frames, remote lookup, or persisted hardware data.
export function initialQuality(search?: string): Quality {
  if (typeof window === 'undefined') return 'off'
  const choice = qualityOverride(search ?? window.location.search)
  if (choice === 'off') return 'off'
  let gl: WebGL2RenderingContext | null = null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    gl = canvas.getContext('webgl2', {
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: choice === null,
    })
    if (!gl || gl.isContextLost()) return 'off'
    if (choice) return choice

    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) || ''
    const dpr = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1))
    return predictQuality({
      renderer,
      threads: navigator.hardwareConcurrency,
      memoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      pixels: window.innerWidth * window.innerHeight * dpr ** 2,
    })
  } catch {
    return 'off'
  } finally {
    // Cleanup is optional if the browser restricts extension access.
    try {
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      // The detached canvas is released by the browser.
    }
  }
}
