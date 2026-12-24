import type { createBrowserRouter } from 'react-router'
import { PROGRESS_TABS } from '../features/progress/tabs'
import { canAnimate, prepareViewTransitions, setMotion, type Motion } from '../lib/viewTransition'

type Router = ReturnType<typeof createBrowserRouter>
type Place = { pathname: string; search: string }

/** The bottom tabs, left to right. */
const SECTIONS = ['', 'train', 'eat', 'progress', 'me']
/** Screens without the tab bar: they rise over the app and drop away again. */
const FULL_SCREEN = /^\/(workout|scan|eat\/add)(\/|$)/

const parts = (p: Place) => p.pathname.split('/').filter(Boolean)
/** Strength, Cardio, Body and Nutrition, left to right; -1 for other screens. */
const progressTab = (p: Place) => PROGRESS_TABS.findIndex((t) => t.to === p.pathname + p.search)

/** Going back always reverses the way you came: between two screens the direction depends only on their places. */
export function pageMotion(from: Place, to: Place, back: boolean): Motion {
  if (from.pathname === to.pathname && from.search === to.search) return 'still'
  const tabs = [progressTab(from), progressTab(to)] as const
  if (tabs[0] >= 0 && tabs[1] >= 0) return tabs[1] > tabs[0] ? 'right' : 'left'
  if (from.pathname === to.pathname) return 'still'

  const over = [FULL_SCREEN.test(from.pathname), FULL_SCREEN.test(to.pathname)] as const
  if (over[0] !== over[1]) return over[1] ? 'up' : 'down'

  const a = parts(from)
  const b = parts(to)
  if (a[0] === 'onboarding' || b[0] === 'onboarding') return 'fade'
  const step = SECTIONS.indexOf(b[0] ?? '') - SECTIONS.indexOf(a[0] ?? '') || b.length - a.length
  const known = SECTIONS.includes(a[0] ?? '') && SECTIONS.includes(b[0] ?? '')
  if (known && step !== 0) return step > 0 ? 'right' : 'left'
  return back ? 'left' : 'right'
}

/** Makes every page change flow in its direction. Going back is animated by the router if going there was. */
export function withPageMotion(router: Router): Router {
  prepareViewTransitions()
  let at: Place = router.state.location
  router.subscribe((state) => {
    if (state.location === at) return
    const next = state.location
    setMotion(pageMotion(at, next, state.historyAction === 'POP'))
    // Between the Progress tabs, the tabs stay in place and only the highlight glides.
    document.documentElement.toggleAttribute('data-progress-tabs', progressTab(at) >= 0 && progressTab(next) >= 0)
    at = next
  })

  const navigate = router.navigate.bind(router) as (to: unknown, opts?: object) => Promise<void>
  router.navigate = ((to: unknown, opts?: { viewTransition?: boolean }) => {
    if (typeof to === 'number') return navigate(to)
    // "?date=…" only changes something on the same screen.
    const samePage = typeof to === 'string' && (to.startsWith('?') || to === at.pathname + at.search)
    return navigate(to, { ...opts, viewTransition: opts?.viewTransition ?? (!samePage && canAnimate()) })
  }) as Router['navigate']
  return router
}
