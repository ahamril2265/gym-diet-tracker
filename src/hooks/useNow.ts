import { useEffect, useState } from 'react'

/** True while the page is on screen. */
function isVisible() {
  return typeof document === 'undefined' || document.visibilityState === 'visible'
}

/**
 * Current time, re-rendering every `intervalMs` while `active` and the page is visible (no wasted
 * renders in the background; it catches up the moment the app is shown again).
 *
 * Ticks are aligned to `anchor` (e.g. a workout's start or a timer's end), so a clock showing whole
 * seconds re-renders exactly once per second, right when its digits change.
 */
export function useNow(intervalMs = 1000, active = true, anchor = 0): number {
  const [now, setNow] = useState(() => Date.now())
  const [visible, setVisible] = useState(isVisible)

  useEffect(() => {
    const onVis = () => setVisible(isVisible())
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!active || !visible) return
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const t = Date.now()
      setNow(t)
      const offset = (((t - anchor) % intervalMs) + intervalMs) % intervalMs
      // +5 ms lands just after the boundary rather than just before it.
      timer = setTimeout(tick, intervalMs - offset + 5)
    }
    tick()
    return () => clearTimeout(timer)
  }, [intervalMs, active, visible, anchor])

  return now
}
