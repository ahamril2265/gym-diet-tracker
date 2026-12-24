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

/**
 * An animation that is cut short (another one starts, or the app goes to the background) rejects `ready`. The change
 * itself still happened, so it must not reach GlobalNotices, which would say that saving failed.
 */
export function quietViewTransitions() {
  if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') return
  const start = document.startViewTransition.bind(document)
  document.startViewTransition = (update) => {
    const transition = start(update)
    transition.ready.catch(() => undefined)
    return transition
  }
}
