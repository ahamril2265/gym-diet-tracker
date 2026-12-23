import { beforeEach, expect, it } from 'vitest'
import { addDays, toISODate } from '../lib/date'
import { applyAiTargets, setGoalMode, setTargetsOverride } from './actions'
import { acceptSuggestion, declineSuggestion, loadTargetCheck } from './adaptive'
import { db } from './db'
import { initDb } from './init'
import type { Settings } from './types'

const today = toISODate()
const settings = async () => (await db.settings.get('app')) as Settings

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
  await db.profile.put({ id: 'me', name: 'T', sex: 'male', age: 30, heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'cut', createdAt: 0, updatedAt: 0 })
  for (let i = 1; i <= 28; i++) {
    const date = addDays(today, -i)
    await db.bodyWeights.put({ date, kg: 75 })
    // Two meals a day, 2,900 kcal together.
    for (const meal of ['lunch', 'dinner'] as const)
      await db.foodLogs.add({ id: `${date}-${meal}`, date, meal, foodId: null, name: 'x', portionLabel: '1', grams: 100, macros: { kcal: 1450, protein: 80, carbs: 150, fat: 50 }, createdAt: 0 })
  }
})

it('suggests from the logged days, and changes nothing until accepted', async () => {
  const before = await settings()
  const check = (await loadTargetCheck())!
  expect(check).toMatchObject({ status: 'suggest', avgEaten: 2900 })
  expect(await settings()).toEqual(before)

  await acceptSuggestion(check)
  const after = await settings()
  expect(after.targetsOverride).toEqual(check.next)
  expect(after.targetsOrigin).toMatchObject({ by: 'learned', gap: -500 })
  expect(after.targetCheck).toEqual({ enabled: true, lastAt: today })
  expect((await loadTargetCheck())!.status).toBe('waiting')
  expect((await loadTargetCheck(addDays(today, 7)))!.gap).toBe(-500)
})

it('asks again a week after a decline, with the targets untouched', async () => {
  await declineSuggestion()
  expect((await settings()).targetsOverride).toBeNull()
  expect((await loadTargetCheck())!.status).toBe('waiting')
  expect((await loadTargetCheck(addDays(today, 7)))!.status).toBe('suggest')
})

it('waits a week after you change targets yourself, with AI, or by goal', async () => {
  const targets = { kcal: 2100, protein: 160, carbs: 200, fat: 70 }
  for (const change of [() => setTargetsOverride(targets), () => applyAiTargets({ targets, nutrients: {}, reason: '' }), () => setGoalMode('recomp')]) {
    await db.settings.update('app', { 'targetCheck.lastAt': null })
    await change()
    expect((await settings()).targetCheck.lastAt).toBe(today)
  }
})

it('can be switched off', async () => {
  await db.settings.update('app', { 'targetCheck.enabled': false })
  expect(await loadTargetCheck()).toBeNull()
})
