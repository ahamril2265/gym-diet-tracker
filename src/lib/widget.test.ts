import { describe, expect, it } from 'vitest'
import type { Split, SplitDay } from '../db/types'
import { PALETTES } from '../theme/palettes'
import { DEFAULT_THEME } from '../theme/theme'
import { buildWidgetData, type WidgetInput } from './widget'

const day = (id: string, order: number): SplitDay => ({ id, splitId: 's', name: id, order, exercises: [] })
const days = [day('Push', 0), day('Pull', 1)]
// Push on Wednesday, Pull on Friday.
const split: Split = { id: 's', name: 'S', schedule: [null, null, null, 'Push', null, 'Pull', null], createdAt: 0 }

const input = (over: Partial<WidgetInput> = {}): WidgetInput => ({
  today: '2026-12-23', // Wednesday
  targets: { kcal: 2200, protein: 150, carbs: 220, fat: 70 },
  eaten: { kcal: 900.4, protein: 61.6, carbs: 0, fat: 0 },
  split: { split, days },
  rotation: null,
  trained: new Set(),
  active: null,
  theme: DEFAULT_THEME,
  ...over,
})

describe('buildWidgetData', () => {
  it('has today, and every weekday after it, for a weekly plan', () => {
    const d = buildWidgetData(input())
    expect(d.eaten).toEqual({ kcal: 900, protein: 62 })
    expect(d.today).toEqual({ label: 'Today', title: 'Push' })
    expect(d.later).toHaveLength(7)
    expect(d.later[4]).toEqual({ label: 'Rest day', title: 'Pull tomorrow' })
    expect(d.later[5]).toEqual({ label: 'Today', title: 'Pull' })
    expect(d.later[6]).toEqual({ label: 'Rest day', title: 'Push on Wed' })
  })

  it('marks a finished routine today only', () => {
    const d = buildWidgetData(input({ trained: new Set(['Push']) }))
    expect(d.today.label).toBe('Done today')
    expect(d.later[3]!.label).toBe('Today')
  })

  it('keeps the next routine every day in a rotation', () => {
    const rotation = { next: days[1]!, doneToday: days[0]!, routines: [] }
    const d = buildWidgetData(input({ split: { split: { ...split, mode: 'rotation' }, days }, rotation }))
    expect(d.today).toEqual({ label: 'Done today. Next time', title: 'Pull' })
    expect(new Set(d.later.map((t) => `${t.label}: ${t.title}`))).toEqual(new Set(['Up next: Pull']))
  })

  it('works without a plan', () => {
    expect(buildWidgetData(input({ split: null })).today.title).toBe('No routines yet')
  })

  it('uses the theme, or both when it matches the phone', () => {
    const one = buildWidgetData(input({ theme: { id: 'forest', dark: 'forest', matchPhone: false } }))
    expect(one.light).toEqual(one.dark)
    expect(one.dark.bg).toBe(PALETTES.forest.bg)
    const both = buildWidgetData(input({ theme: { id: 'forest', dark: 'forest', matchPhone: true } }))
    expect([both.light.bg, both.dark.bg]).toEqual([PALETTES.daylight.bg, PALETTES.forest.bg])
  })
})
