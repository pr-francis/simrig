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
  racePixels: number
  mobile?: boolean
  iphone?: boolean
}

// Mirror --race-height in tokens.css and screens.css at the Full DPR cap.
export function racePixels(width: number, height: number, dpr: number) {
  const strip = width >= 1024 ? Math.min(height * .27, 256) : Math.min(width * .22, 192)
  return Math.round(width * Math.max(104, strip) * Math.min(1.5, Math.max(1, dpr)) ** 2)
}

function assess({ renderer, threads, memoryGB, racePixels, mobile, iphone }: GraphicsProfile) {
  if (/swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver|lavapipe/i.test(renderer))
    return { quality: 'off', reason: 'software rendering' } as const
  if ((memoryGB ?? Infinity) <= 2 || (threads ?? Infinity) <= 2)
    return { quality: 'off', reason: 'limited memory or CPU' } as const

  // Heuristic points, not benchmark results. Browser privacy settings can
  // hide both the GPU name and RAM, or limit the visible thread count.
  const fast = /GeForce (GTX|RTX)|RTX \d|Radeon.*\b(RX|Pro)\b|NAVI\d+|Arc.*[AB]\d{3}|Apple M\d/i.test(renderer)
  const legacy = /Intel.*\bHD Graphics|UHD Graphics (60[05]|61[07])\b|GeForce (GT |MX1)|Radeon R[235]\b/i.test(renderer)
  const handheld = mobile || /Adreno|Mali|PowerVR|Apple GPU|Xclipse/i.test(renderer)
  // Safari can mask the GPU name. Keep the phone bonus limited to a small race strip.
  const applePhone = iphone || (mobile && /Apple (GPU|A\d+)/i.test(renderer))
  const fastMobile = /Adreno(?: \(TM\))? [78]\d\d|Mali-G[79]2[05]|Immortalis|Xclipse 9/i.test(renderer)
  const phone = racePixels <= 400_000 && (applePhone || fastMobile) ? 3 : 0
  const gpu = fast ? 5 : legacy || handheld || iphone ? 0 : 3
  const cpu = (threads ?? 0) >= 4 ? 2 : 0
  const memory = (memoryGB ?? Infinity) <= 4 ? -1 : 0
  const load = racePixels > 1_500_000 ? -3 : racePixels > 800_000 ? -1 : 0
  const score = gpu + phone + cpu + memory + load
  return { quality: score >= 4 ? 'full' : 'lite', score, gpu, phone, cpu, memory, load } as const
}

export function predictQuality(profile: GraphicsProfile): Quality {
  return assess(profile).quality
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
  const query = search ?? window.location.search
  const choice = qualityOverride(query)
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
    const profile = {
      renderer,
      threads: navigator.hardwareConcurrency,
      memoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      racePixels: racePixels(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1),
      iphone: /iPhone/i.test(navigator.userAgent),
      mobile: window.matchMedia('(pointer: coarse) and (hover: none)').matches,
    }
    const decision = assess(profile)
    if (new URLSearchParams(query).has('perf')) {
      console.info('[SimRig perf] Auto', JSON.stringify({ ...profile, ...decision }))
    }
    return decision.quality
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
