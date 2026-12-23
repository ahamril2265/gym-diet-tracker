import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { THEME_IDS } from './palettes'
import { DEFAULT_THEME, pickTheme, resolveTheme, THEME_KEY, type ThemePref } from './theme'

it('uses the picked theme, or follows the phone', () => {
  const pref: ThemePref = { id: 'forest', dark: 'forest', matchPhone: false }
  expect(resolveTheme(pref, true)).toBe('forest')
  expect(resolveTheme({ ...pref, matchPhone: true }, true)).toBe('daylight')
  expect(resolveTheme({ ...pref, matchPhone: true }, false)).toBe('forest')
  // From a newer version's backup.
  expect(resolveTheme({ ...pref, id: 'neon' as never }, false)).toBe('ember')
})

it('remembers the last dark theme when Daylight is picked', () => {
  const day = pickTheme(pickTheme(DEFAULT_THEME, 'sakura'), 'daylight')
  expect(day).toEqual({ id: 'daylight', dark: 'sakura', matchPhone: false })
  expect(resolveTheme({ ...day, matchPhone: true }, false)).toBe('sakura')
})

it('gives the same theme before the first paint (public/theme-init.js)', () => {
  const run = new Function('localStorage', 'window', 'document', readFileSync('public/theme-init.js', 'utf8'))
  const first = (stored: string | null, light: boolean) => {
    const root = { dataset: {} as { theme?: string } }
    run({ getItem: (k: string) => (k === THEME_KEY ? stored : null) }, { matchMedia: () => ({ matches: light }) }, { documentElement: root })
    return root.dataset.theme
  }
  for (const id of THEME_IDS)
    for (const matchPhone of [true, false])
      for (const light of [true, false]) {
        const pref = { ...pickTheme(DEFAULT_THEME, id), matchPhone }
        expect(first(JSON.stringify(pref), light)).toBe(resolveTheme(pref, light))
      }
  expect(first(null, true)).toBeUndefined()
  expect(first('{broken', true)).toBeUndefined()
})
