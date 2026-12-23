import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../../db/seed/exercises'
import { defaultLoadRule } from './load'
import { DEFAULT_PLATES, loadPlates, plateBarKg } from './plates'
import { weightStep } from './suggest'

const ex = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!

describe('loadPlates', () => {
  it('uses the fewest plates, heaviest first', () => {
    const { below, above } = loadPlates(21.25, DEFAULT_PLATES.kg)
    expect(below).toEqual({ perSide: 21.25, plates: [20, 1.25] })
    expect(above).toEqual(below)
    expect(loadPlates(60, DEFAULT_PLATES.kg).below.plates).toEqual([25, 25, 10])
    // Taking the heaviest plate first would get stuck here.
    expect(loadPlates(40, [25, 20]).below.plates).toEqual([20, 20])
  })

  it('gives the closest weights when it can’t be exact', () => {
    const { below, above } = loadPlates(21.25, [20, 10, 5, 2.5])
    expect([below.perSide, above.perSide]).toEqual([20, 22.5])
    expect(above.plates).toEqual([20, 2.5])
    const odd = loadPlates(12.3, DEFAULT_PLATES.kg)
    expect([odd.below.perSide, odd.above.perSide]).toEqual([11.25, 12.5])
    expect(loadPlates(3, [20]).below).toEqual({ perSide: 0, plates: [] })
  })

  it('handles an empty bar, pounds and no plates', () => {
    expect(loadPlates(0, DEFAULT_PLATES.kg).above).toEqual({ perSide: 0, plates: [] })
    expect(loadPlates(90, DEFAULT_PLATES.lb).below.plates).toEqual([45, 45])
    expect(loadPlates(20, []).below.plates).toEqual([])
  })

  it('always adds up and never misses a closer weight', () => {
    const plates = [15, 5, 2, 1.25]
    for (let w = 0; w <= 60; w += 0.25) {
      const { below, above } = loadPlates(w, plates)
      for (const l of [below, above]) expect(l.plates.reduce((a, b) => a + b, 0)).toBeCloseTo(l.perSide)
      expect(below.perSide).toBeLessThanOrEqual(w)
      expect(above.perSide).toBeGreaterThanOrEqual(w)
    }
  })
})

describe('plateBarKg', () => {
  it('is the bar for two-sided lifts only', () => {
    const bar = (id: string) => plateBarKg(ex(id), defaultLoadRule(ex(id)))
    expect(bar('bench-press')).toBe(20)
    expect(bar('leg-press')).toBe(0)
    expect(bar('db-bench-press')).toBeNull()
    expect(bar('lat-pulldown')).toBeNull()
    expect(bar('t-bar-row')).toBeNull()
    // Typed as the full weight, bar included.
    expect(plateBarKg(ex('bench-press'), { mode: 'total', barKg: 0 })).toBe(20)
    expect(plateBarKg(ex('leg-press'), { mode: 'total', barKg: 0 })).toBeNull()
  })
})

describe('weightStep with the gym’s plates', () => {
  it('is never smaller than the plates allow', () => {
    const rule = defaultLoadRule(ex('bench-press'))
    expect(weightStep(ex('bench-press'), rule, 40, 'kg', DEFAULT_PLATES.kg)).toBe(1.25)
    expect(weightStep(ex('bench-press'), rule, 40, 'kg', [20, 10, 5, 2.5])).toBe(2.5)
    expect(weightStep(ex('bench-press'), { mode: 'total', barKg: 0 }, 40, 'kg', [20, 5])).toBe(10)
    expect(weightStep(ex('lat-pulldown'), defaultLoadRule(ex('lat-pulldown')), 40, 'kg', [20])).toBe(5)
  })
})
