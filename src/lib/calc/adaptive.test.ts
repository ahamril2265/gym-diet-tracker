import { describe, expect, it } from 'vitest'
import type { BodyWeight, Profile } from '../../db/types'
import { addDays } from '../date'
import { checkTargets, shiftKcal, type TargetCheckInput } from './adaptive'
import { bmrMifflinStJeor, calcTargets, kcalFromMacros, tdee } from './targets'

const TODAY = '2026-12-23'
const ago = (n: number) => addDays(TODAY, -n)
const profile: Profile = { id: 'me', name: 'T', sex: 'male', age: 30, heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'cut', createdAt: 0, updatedAt: 0 }
const formula = tdee(bmrMifflinStJeor(profile), 'moderate') // about 2,634
const current = calcTargets(profile) // about 2,130

const food = (kcal: number, days = 28) => new Map(Array.from({ length: days }, (_, i) => [ago(i + 1), kcal]))
/** A weigh-in a day, changing by `perWeek`, with a small repeating wobble that averages out. */
const weights = (perWeek: number, days = 28): BodyWeight[] =>
  Array.from({ length: days + 1 }, (_, i) => ({ date: ago(i), kg: 75 - (perWeek / 7) * i + [0.3, -0.3][i % 2]! }))

const check = (over: Partial<TargetCheckInput> = {}) =>
  checkTargets({
    profile,
    settings: { targetsOverride: null, targetsOrigin: null, targetCheck: { enabled: true, lastAt: null } },
    eaten: food(2100),
    weights: weights(-0.5),
    today: TODAY,
    ...over,
  })

describe('what you burn', () => {
  it('is what you ate plus what your body gave up', () => {
    const c = check()
    // 2,100 eaten + 0.5 kg a week × 7,700 / 7 = 2,650
    expect(c.avgEaten).toBe(2100)
    expect(c.kgPerWeek).toBeCloseTo(-0.5, 1)
    expect(Math.abs(c.burn! - 2650)).toBeLessThanOrEqual(30)
  })

  it('leans on the formula when weigh-ins are few', () => {
    const steady = weights(0).map((w) => ({ ...w, kg: 75 }))
    const daily = check({ eaten: food(2200), weights: steady })
    const weekly = check({ eaten: food(2200), weights: steady.filter((_, i) => i % 7 === 0) })
    expect(daily.burn!).toBeLessThan(weekly.burn!)
    expect(weekly.burn!).toBeLessThan(formula)
  })

  it('leaves out half-logged days, today, and a mistyped weight', () => {
    const eaten = food(2100)
    for (const d of [3, 9, 15]) eaten.set(ago(d), 600)
    eaten.set(TODAY, 300)
    const c = check({ eaten, weights: weights(-0.5).map((w) => (w.date === ago(10) ? { ...w, kg: 7.45 } : w)) })
    expect(c.skipped).toBe(3)
    expect(c.avgEaten).toBe(2100)
    expect(Math.abs(c.burn! - 2650)).toBeLessThanOrEqual(30)
  })
})

describe('when it says nothing', () => {
  it('needs about three weeks of food and weigh-ins', () => {
    expect(check({ eaten: food(2100, 19), weights: weights(-0.5, 19) }).status).toBe('collecting')
    expect(check({ eaten: food(2100, 20), weights: weights(-0.5, 20) }).status).not.toBe('collecting')
    expect(check({ eaten: new Map(), weights: [] })).toMatchObject({ status: 'collecting', have: { days: 0, foodDays: 0, weighIns: 0 } })
    expect(check({ eaten: new Map([...food(2100)].filter((_, i) => i % 2 === 0)) }).status).toBe('collecting')
  })

  it('needs a recent weigh-in and readings that make sense', () => {
    expect(check({ weights: weights(-0.5).filter((w) => w.date < ago(12)) }).status).toBe('stale')
    const jumpy = [0, 7, 14, 21].map((i, k) => ({ date: ago(i), kg: 75 + [2.5, -2.5, -2.5, 2.5][k]! }))
    expect(check({ weights: jumpy }).status).toBe('unclear')
  })

  it('doubts results no body could have', () => {
    // Steady weight on 1,300 kcal: food is missing from the log.
    const steady = weights(0)
    expect(check({ eaten: food(1300), weights: steady })).toMatchObject({ status: 'too-low', next: null, burn: null })
    expect(check({ eaten: food(4300), weights: steady })).toMatchObject({ status: 'too-high', next: null })
  })

  it('waits a week after a change or a decline', () => {
    const settings = (lastAt: string) => ({ targetsOverride: null, targetsOrigin: null, targetCheck: { enabled: true, lastAt } })
    const eaten = food(2500)
    expect(check({ eaten, settings: settings(ago(6)) })).toMatchObject({ status: 'waiting', nextOn: addDays(TODAY, 1), next: null })
    expect(check({ eaten, settings: settings(ago(7)) }).status).toBe('suggest')
  })

  it('leaves targets alone when they already fit', () => {
    expect(check()).toMatchObject({ status: 'on-track', next: null })
  })
})

describe('suggestions', () => {
  it('move at most 150 kcal, with protein and fat kept', () => {
    const up = check({ eaten: food(2700) }) // burns about 3,250
    expect(up).toMatchObject({ status: 'suggest', next: { kcal: current.kcal + 150, protein: current.protein, fat: current.fat } })
    expect(Math.abs(kcalFromMacros(up.next!) - up.next!.kcal)).toBeLessThan(10)
    expect(check({ eaten: food(1700) }).next!.kcal).toBe(current.kcal - 150)
  })

  it('never go below the usual minimum', () => {
    const small: Profile = { ...profile, sex: 'female', heightCm: 155, weightKg: 52, activity: 'sedentary' }
    const at = (kcal: number) =>
      check({
        profile: small,
        eaten: food(1250),
        weights: weights(0).map((w) => ({ ...w, kg: w.kg - 23 })),
        settings: { targetsOverride: { kcal, protein: 100, carbs: 90, fat: 45 }, targetsOrigin: null, targetCheck: { enabled: true, lastAt: null } },
      })
    expect(at(1300).next!.kcal).toBe(1200)
    expect(at(1200)).toMatchObject({ status: 'at-minimum', next: null })
    expect(at(1100)).toMatchObject({ status: 'at-minimum', next: null })
  })

  it('never tell someone underweight to eat less', () => {
    const thin = { ...profile, weightKg: 55 }
    const c = check({ profile: thin, eaten: food(1650), weights: weights(0).map((w) => ({ ...w, kg: w.kg - 20 })) })
    expect(c).toMatchObject({ status: 'at-minimum', next: null })
  })

  it('keep the distance from maintenance that the AI, or an earlier suggestion, chose', () => {
    const targets = { kcal: 2330, protein: 165, carbs: 250, fat: 70 }
    const ai = check({ settings: { targetsOverride: targets, targetsOrigin: { by: 'ai', at: 0, reason: '' }, targetCheck: { enabled: true, lastAt: null } } })
    expect(ai.gap).toBe(-300)
    expect(ai.status).toBe('on-track')
    const learned = check({
      eaten: food(2400),
      settings: { targetsOverride: targets, targetsOrigin: { by: 'learned', at: 0, reason: '', gap: -300 }, targetCheck: { enabled: true, lastAt: null } },
    })
    expect(learned).toMatchObject({ gap: -300, status: 'suggest', next: { kcal: 2480 } })
  })
})

it('takes calories from fat once there are no carbs left', () => {
  expect(shiftKcal({ kcal: 1700, protein: 200, carbs: 10, fat: 95 }, 1550)).toEqual({ kcal: 1550, protein: 200, carbs: 0, fat: 83 })
})
