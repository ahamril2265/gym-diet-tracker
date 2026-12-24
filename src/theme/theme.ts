import { canAnimate, setMotion } from '../lib/viewTransition'
import { PALETTES, THEME_IDS, type Palette, type ThemeId } from './palettes'

export interface ThemePref {
  /** The theme picked, used when not matching the phone. */
  id: ThemeId
  /** The last dark theme picked: used while the phone is in dark mode when matching it. */
  dark: ThemeId
  /** Daylight while the phone is in light mode, `dark` otherwise. */
  matchPhone: boolean
}

export const DEFAULT_THEME: ThemePref = { id: 'ember', dark: 'ember', matchPhone: false }

export const THEME_INFO: Record<ThemeId, { name: string; desc: string }> = {
  ember: { name: 'Ember', desc: 'Gold on warm black' },
  midnight: { name: 'Midnight', desc: 'Electric blue on navy' },
  forest: { name: 'Forest', desc: 'Fresh green on dark green' },
  sakura: { name: 'Sakura', desc: 'Pink on dark plum' },
  black: { name: 'Pitch black', desc: 'Gold on pure black' },
  daylight: { name: 'Daylight', desc: 'Light, for bright places' },
}

/** public/theme-init.js reads this key too, before the first paint. */
export const THEME_KEY = 'gdt.theme'

const known = (id: unknown): id is ThemeId => THEME_IDS.includes(id as ThemeId)

export function resolveTheme(pref: ThemePref, phoneIsLight: boolean): ThemeId {
  const id = pref.matchPhone ? (phoneIsLight ? 'daylight' : pref.dark) : pref.id
  return known(id) ? id : 'ember'
}

/** Picking a theme. A dark one is also what "Match my phone" uses at night. */
export function pickTheme(pref: ThemePref, id: ThemeId): ThemePref {
  return { ...pref, id, dark: id === 'daylight' ? pref.dark : id }
}

const phoneLight = () => window.matchMedia('(prefers-color-scheme: light)')
const listeners = new Set<() => void>()
let pref = DEFAULT_THEME
/** The theme being faded to, until it shows. */
let coming: ThemeId | null = null

export function currentTheme(): ThemeId {
  const id = globalThis.document?.documentElement.dataset.theme
  return known(id) ? id : 'ember'
}

/** The current theme's colours as hex, for drawing on a canvas. */
export const activePalette = (): Palette => PALETTES[currentTheme()]

/** Called after the theme changes. Returns a way to stop. */
export function onThemeChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Shows a theme choice, and keeps a copy that can be read before the database opens at the next launch. */
export function applyTheme(next: ThemePref) {
  pref = next
  const id = resolveTheme(pref, phoneLight().matches)
  const root = document.documentElement
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(pref))
  } catch {
    // No storage: the theme still applies, just a moment later at the next launch.
  }
  const show = () => {
    coming = null
    if (root.dataset.theme !== id) {
      // Everything changes at once: parts that fade between colours would lag behind the rest.
      root.classList.add('no-transitions')
      root.dataset.theme = id
      void root.offsetHeight
      root.classList.remove('no-transitions')
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PALETTES[id].bg)
    for (const fn of listeners) fn()
  }
  if ((coming ?? root.dataset.theme) === id) {
    if (!coming) show()
  } else if (canAnimate()) {
    // The whole screen fades from one theme to the other.
    coming = id
    setMotion('fade')
    document.startViewTransition(show)
  } else show()
}

/** Follows the phone switching between light and dark while the app is open, or since it was last in front. */
export function followPhoneTheme() {
  const check = () => pref.matchPhone && resolveTheme(pref, phoneLight().matches) !== currentTheme() && applyTheme(pref)
  phoneLight().addEventListener('change', check)
  document.addEventListener('visibilitychange', check)
}
