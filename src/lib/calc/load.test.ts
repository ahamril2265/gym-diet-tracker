import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../../db/seed/exercises'
import type { LoadRule } from '../../db/types'
import { defaultLoadRule, loadModesFor, loadRuleOf, totalKg, typedKg, withTotals } from './load'

const seed = new Map(SEED_EXERCISES.map((e) => [e.id, e]))
const rule = (id: string) => defaultLoadRule(seed.get(id)!)

describe('defaultLoadRule', () => {
  it('counts one side plus the bar for bars, both dumbbells, and the stack for machines', () => {
    expect(totalKg(20, rule('bench-press'))).toBe(60)
    expect(totalKg(20, rule('preacher-curl'))).toBe(50)
    expect(totalKg(20, rule('smith-squat'))).toBe(55)
    expect(totalKg(20, rule('db-bench-press'))).toBe(40)
    expect(totalKg(45, rule('machine-chest-press'))).toBe(45)
    expect(totalKg(100, rule('leg-press'))).toBe(200)
    expect(totalKg(20, rule('trap-bar-deadlift'))).toBe(65) // 25 kg bar
    expect(totalKg(16, rule('kb-swing'))).toBe(16)
  })

  it('counts single-dumbbell and one-ended lifts once', () => {
    for (const id of ['goblet-squat', 'db-row', 'db-swing', 't-bar-row', 'landmine-press', 'concentration-curl', 'db-hip-thrust']) expect(totalKg(20, rule(id))).toBe(20)
  })

  it('always offers the default as one of the choices', () => {
    for (const e of SEED_EXERCISES) expect(loadModesFor(e), e.id).toContain(defaultLoadRule(e).mode)
  })
})

describe('totals', () => {
  it('goes back and forth between typed and total for every mode', () => {
    const rules: LoadRule[] = [
      { mode: 'total', barKg: 0 },
      { mode: 'each', barKg: 0 },
      { mode: 'side', barKg: 20 },
      { mode: 'plates', barKg: 20 },
    ]
    for (const r of rules) expect(typedKg(totalKg(22.5, r), r)).toBe(22.5)
    expect(typedKg(10, rules[2]!)).toBe(0) // lighter than the bar
  })

  it("uses the exercise's own rule, a set's rule before that, and leaves empty weights empty", () => {
    const ex = new Map([['bench-press', { ...seed.get('bench-press')!, load: { mode: 'plates', barKg: 15 } as LoadRule }]])
    const base = { exerciseId: 'bench-press' }
    const out = withTotals([{ ...base, kg: 40 }, { ...base, kg: 60, load: { mode: 'total', barKg: 0 } }, { ...base, kg: null }], ex)
    expect(out.map((s) => s.kg)).toEqual([55, 60, null])
    expect(loadRuleOf(undefined)).toEqual({ mode: 'total', barKg: 0 })
  })
})
