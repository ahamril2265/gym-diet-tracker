import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../../db/seed/exercises'
import type { WeightUnit } from '../../db/types'
import { defaultLoadRule } from './load'
import { suggestNext, weightStep, type PastSession, type RepTarget } from './suggest'

const ex = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!
const plan = (repMin: number, repMax: number, sets = 3): RepTarget => ({ sets, repMin, repMax })
const past = (kg: number, reps: number[], target = plan(6, 8), date = '2026-12-18'): PastSession => ({ date, target, sets: reps.map((r) => ({ kg, reps: r })) })

const suggest = (id: string, sessions: PastSession[], target = plan(6, 8), unit: WeightUnit = 'kg') =>
  suggestNext({ exercise: ex(id), rule: defaultLoadRule(ex(id)), target, unit, today: '2026-12-21', sessions })
const flat = (s: ReturnType<typeof suggest>) => s?.sets.map((x) => [x.kg, x.reps])

describe('suggestNext', () => {
  it('adds weight and restarts at the bottom once every set reaches the top', () => {
    const s = suggest('bench-press', [past(30, [8, 8, 9])])
    expect(s).toMatchObject({ kind: 'up', title: 'Add 1.25 kg per side' })
    expect(flat(s)).toEqual([[31.25, 6], [31.25, 6], [31.25, 6]])
    expect(suggest('db-bench-press', [past(20, [8, 8, 8])])).toMatchObject({ title: 'Add 2 kg per dumbbell' })
    expect(suggest('lat-pulldown', [past(50, [8, 8, 8])])).toMatchObject({ title: 'Add 5 kg' })
  })

  it('adds a rep, up to the top, while inside the range', () => {
    const s = suggest('bench-press', [past(30, [8, 7, 6])])
    expect(s?.kind).toBe('reps')
    expect(flat(s)).toEqual([[30, 8], [30, 8], [30, 7]])
  })

  it('asks for every planned set before adding weight', () => {
    const s = suggest('bench-press', [past(30, [8, 8])])
    expect(s).toMatchObject({ kind: 'finish', reason: expect.stringContaining('2 of 3') })
    expect(flat(s)).toEqual([[30, 8], [30, 8]])
  })

  it('keeps the weight after one session below the range and takes about 10% off after two', () => {
    expect(suggest('bench-press', [past(40, [5, 5, 4])])?.kind).toBe('again')
    const s = suggest('bench-press', [past(40, [5, 5, 4]), past(40, [5, 4, 4])])
    expect(s).toMatchObject({ kind: 'down', title: 'Drop 5 kg per side' }) // 100 kg in all → 90
    expect(flat(s)).toEqual([[35, 6], [35, 6], [35, 6]])
    // Already lowered since: the new weight gets a second try.
    expect(suggest('bench-press', [past(35, [5, 5, 4]), past(40, [5, 4, 4])])?.kind).toBe('again')
    // The session before was fine.
    expect(suggest('bench-press', [past(40, [5, 5, 4]), past(38.75, [8, 8, 8])])?.kind).toBe('again')
  })

  it('never goes below an empty bar', () => {
    expect(suggest('bench-press', [past(0, [4, 4, 4]), past(0, [4, 4, 4])])?.kind).toBe('again')
  })

  it('judges a session by its own range, and estimates a weight when today’s is far off', () => {
    // 8 reps was the top of Block A; Block C wants 10–12.
    const lighter = suggest('bench-press', [past(30, [8, 8, 8], plan(6, 8)), past(30, [8, 8, 8], plan(6, 8))], plan(10, 12))
    expect(lighter?.kind).toBe('range')
    expect(flat(lighter)).toEqual([[26.25, 10], [26.25, 10], [26.25, 10]])
    // And back again: heavier for fewer reps.
    const heavier = suggest('bench-press', [past(26.25, [12, 12, 12], plan(10, 12))], plan(6, 8))
    expect(heavier?.kind).toBe('range')
    expect(heavier!.sets[0]!.kg).toBeGreaterThan(26.25)
    expect(heavier!.sets[0]!.reps).toBe(6)
    // Close ranges just carry on.
    expect(suggest('lat-pulldown', [past(50, [10, 10, 10], plan(8, 10))], plan(10, 12))?.kind).toBe('reps')
    expect(suggest('lat-pulldown', [past(50, [11, 11, 11], plan(10, 12))], plan(8, 10))).toMatchObject({ kind: 'up', sets: [{ kg: 55, reps: 8 }, {}, {}] })
  })

  it('repeats last time after three weeks away', () => {
    const s = suggest('bench-press', [past(30, [8, 8, 8], plan(6, 8), '2026-11-20')])
    expect(s).toMatchObject({ kind: 'break', reason: expect.stringContaining('4 weeks') })
    expect(flat(s)).toEqual([[30, 8], [30, 8], [30, 8]])
  })

  it('adds reps or seconds, not weight, to unloaded exercises', () => {
    expect(flat(suggest('push-up', [past(0, [12, 12, 12], plan(8, 12))], plan(8, 12)))).toEqual([[0, 13], [0, 13], [0, 13]])
    const plank = suggest('plank', [past(0, [45, 45, 38], plan(30, 45))], plan(30, 45))
    expect(plank?.title).toBe('Go 5 seconds longer')
    expect(flat(plank)).toEqual([[0, 45], [0, 45], [0, 43]])
    // With a weight belt it's a weighted lift like any other.
    expect(suggest('pull-up', [past(10, [8, 8, 8])])).toMatchObject({ kind: 'up', title: 'Add 2.5 kg' })
  })

  it('says nothing without history, or for cardio and mobility', () => {
    expect(suggest('bench-press', [])).toBeNull()
    expect(suggest('rower-steady', [past(0, [20])], plan(20, 25, 1))).toBeNull()
    expect(suggest('cat-cow', [past(0, [10])], plan(10, 10, 1))).toBeNull()
  })

  it('uses round steps in pounds and smaller ones for light weights', () => {
    const step = (id: string, kg: number, unit: WeightUnit) => weightStep(ex(id), defaultLoadRule(ex(id)), kg, unit)
    expect(step('bench-press', 45, 'lb')).toBeCloseTo(2.5 * 0.45359237) // 5 lb on the bar
    expect(step('lateral-raise', 6, 'kg')).toBe(1)
    expect(step('cable-lateral-raise', 7.5, 'kg')).toBe(2.5)
    expect(step('leg-press', 60, 'kg')).toBe(2.5) // a side
    expect(step('kb-row', 16, 'kg')).toBe(4)
  })

  it('gives every built-in lift numbers that can be used', () => {
    for (const e of SEED_EXERCISES) {
      for (const reps of [[4, 4, 4], [7, 7, 7], [8, 8, 8], [15, 15, 15]]) {
        const s = suggest(e.id, [past(12, reps), past(12, reps)])
        for (const x of s?.sets ?? []) expect(x.kg >= 0 && Number.isFinite(x.kg) && x.reps > 0, `${e.id} ${reps[0]}`).toBe(true)
      }
    }
  })
})
