import { describe, expect, it } from 'vitest'
import { COLOR_NAMES, PALETTES, THEME_IDS, type ColorName } from './palettes'

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const blend = (top: Rgb, under: Rgb, a: number) => top.map((c, i) => c * a + under[i]! * (1 - a)) as Rgb
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** WCAG contrast ratio. */
const contrast = (a: Rgb, b: Rgb) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
const distance = (a: Rgb, b: Rgb) => Math.hypot(...a.map((v, i) => v - b[i]!))

const BACKGROUNDS: ColorName[] = ['bg', 'surface', 'surface-2', 'tabbar']
const TEXT: ColorName[] = ['fg', 'muted', 'faint', 'accent', 'flame', 'danger', 'water', 'protein', 'carbs', 'fat', 'bronze', 'silver', 'platinum']

describe.each(THEME_IDS)('%s', (id) => {
  const c = Object.fromEntries(COLOR_NAMES.map((n) => [n, rgb(PALETTES[id][n])])) as Record<ColorName, Rgb>

  it('is complete, in #RRGGBB', () => {
    for (const n of COLOR_NAMES) expect(PALETTES[id][n], n).toMatch(/^#[0-9A-F]{6}$/)
  })

  it('has readable text (4.5:1) on every background', () => {
    const low = TEXT.flatMap((t) => BACKGROUNDS.map((b) => ({ pair: `${t} on ${b}`, ratio: contrast(c[t], c[b]) }))).filter((p) => p.ratio < 4.5)
    expect(low).toEqual([])
  })

  it('has readable text on coloured buttons and tinted panels', () => {
    expect(contrast(c['on-accent'], c.accent)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(blend(c['on-accent'], c.accent, 0.8), c.accent)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(c['on-accent'], c.flame)).toBeGreaterThanOrEqual(4.5)
    for (const [tone, a] of [['accent', 0.15], ['flame', 0.1], ['danger', 0.1], ['bronze', 0.1], ['silver', 0.1], ['platinum', 0.1]] as const)
      expect(contrast(c[tone], blend(c[tone], c.surface, a)), tone).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps protein, carbs and fat apart, and warnings apart from the main colour', () => {
    expect(distance(c.protein, c.carbs)).toBeGreaterThan(60)
    expect(distance(c.protein, c.fat)).toBeGreaterThan(60)
    expect(distance(c.carbs, c.fat)).toBeGreaterThan(60)
    // The training chart shows both; it also says Low/High in words.
    expect(distance(c.flame, c.accent)).toBeGreaterThan(40)
    // Red leads by a clear margin.
    for (const t of ['flame', 'danger', 'protein'] as const) expect(c[t][0] - Math.max(c[t][1], c[t][2]), t).toBeGreaterThan(90)
  })

  it('steps the training calendar evenly away from the background', () => {
    const steps = (['surface-2', 'heat-1', 'heat-2', 'heat-3', 'heat-4'] as const).map((n) => contrast(c[n], c.surface))
    for (let i = 1; i < steps.length; i++) expect(steps[i]! / steps[i - 1]!, `step ${i}`).toBeGreaterThan(1.2)
  })
})
