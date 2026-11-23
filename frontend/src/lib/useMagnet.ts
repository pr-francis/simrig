/**
 * A button that leans towards the cursor when it is near, and settles back when it leaves.
 * It uses the individual `translate` property, so a press's `transform: scale()` still
 * works on top. Fine pointers only, and not under reduced motion.
 */
import { useEffect, type RefObject } from 'react'
import { useStore } from '../store'

export function useMagnet(ref: RefObject<HTMLElement | null>, pull = 0.28, reach = 90) {
  const reduced = useStore((state) => state.reducedMotion)
  useEffect(() => {
    const element = ref.current
    if (!element || reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    // Nothing to lean while the button is off screen, and no layout reads for it either.
    let visible = true
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (!visible && element) element.style.translate = ''
    })
    watcher.observe(element)
    function move(event: PointerEvent) {
      if (!element || !visible) return
      const box = element.getBoundingClientRect()
      const dx = event.clientX - (box.left + box.width / 2)
      const dy = event.clientY - (box.top + box.height / 2)
      const near = Math.abs(dx) < box.width / 2 + reach && Math.abs(dy) < box.height / 2 + reach
      element.style.translate = near ? `${(dx * pull).toFixed(1)}px ${(dy * pull).toFixed(1)}px` : ''
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      watcher.disconnect()
      window.removeEventListener('pointermove', move)
      element.style.translate = ''
    }
  }, [ref, pull, reach, reduced])
}
