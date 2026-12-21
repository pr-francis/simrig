import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { graphicsShortcut, initialQuality, type Quality } from '../../lib/quality'
import { raceQuality, useStore } from '../../store'

const labels = { auto: 'Auto', full: 'Full', lite: 'Lite', off: 'None' }

export function GraphicsShortcuts() {
  const [params, setParams] = useSearchParams()
  const active = useStore(raceQuality)
  const [notice, setNotice] = useState<{ mode: Quality | 'auto' } | null>(null)

  useEffect(() => {
    function switchMode(event: KeyboardEvent) {
      if (event.defaultPrevented || (event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest('input, textarea, select, [role="textbox"]')))) return
      const mode = graphicsShortcut(event)
      if (!mode) return
      event.preventDefault()
      const next = new URLSearchParams(params)
      if (mode === 'auto') next.delete('quality')
      else next.set('quality', mode)
      useStore.setState({ quality: initialQuality(next.toString()) })
      setParams(next, { replace: true, preventScrollReset: true })
      setNotice({ mode })
    }
    window.addEventListener('keydown', switchMode)
    return () => window.removeEventListener('keydown', switchMode)
  }, [params, setParams])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 2400)
    return () => window.clearTimeout(timer)
  }, [notice])

  return (
    <div className="graphics-notice" role="status">
      {notice && `Graphics · ${labels[notice.mode]}${notice.mode !== active ? ' → ' + labels[active] : ''}`}
    </div>
  )
}
