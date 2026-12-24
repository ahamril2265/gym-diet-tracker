/** Which way a full-screen change moves: where the new screen comes from. The movements themselves are in index.css. */
export type Motion = 'left' | 'right' | 'up' | 'down' | 'fade' | 'still'

export const setMotion = (motion: Motion) => {
  document.documentElement.dataset.motion = motion
}

/** Whether to animate now: not on old browsers, in the background, or with animations turned off on the phone. */
export const canAnimate = () =>
  typeof document.startViewTransition === 'function' &&
  document.visibilityState === 'visible' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** What a tap at this spot of the screen is for. */
function tapAt(x: number, y: number) {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('a, button, label, input, select, textarea, summary')
  if (el?.matches('input, select, textarea')) el.focus()
  el?.click()
}

/** Smooths out two rough edges of the browser's own animations. Call once. */
export function prepareViewTransitions() {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') return
  const start = document.startViewTransition.bind(document)
  let running: ViewTransition | null = null

  document.startViewTransition = (update) => {
    const transition = start(update)
    running = transition
    const done = () => {
      if (running === transition) running = null
    }
    transition.finished.then(done, done)
    // One that is cut short (another one starts, or the app goes to the background) rejects `ready`. The change itself
    // still happened, so it must not reach GlobalNotices, which would say that saving failed.
    transition.ready.catch(() => undefined)
    return transition
  }

  // While a screen moves, the browser gives every tap to the page as a whole. Finish at once, and pass the tap on to
  // what's under the finger, so quick tapping never gets lost.
  document.addEventListener(
    'click',
    (e) => {
      if (!running || e.target !== document.documentElement) return
      const pass = () => tapAt(e.clientX, e.clientY)
      running.finished.then(pass, pass)
      running.skipTransition()
    },
    true,
  )
}
