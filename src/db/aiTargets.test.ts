import { beforeEach, describe, expect, it } from 'vitest'
import { applyAiTargets, setGoalMode, setTargetsOverride, updateSettings } from './actions'
import { db } from './db'
import { initDb } from './init'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
  await db.profile.put({ id: 'me', name: 'T', sex: 'male', age: 30, heightCm: 175, weightKg: 75, activity: 'light', goal: 'cut', createdAt: 0, updatedAt: 0 })
})

const targets = { kcal: 2150, protein: 165, carbs: 220, fat: 68 }

describe('applyAiTargets', () => {
  it('sets the targets, merges tracked nutrient targets and remembers they came from the AI', async () => {
    await updateSettings({ nutrientTracking: { tracked: ['fiber', 'sodium'], targets: { fiber: 38 } } })
    await applyAiTargets({ targets, nutrients: { sodium: 1800 }, reason: 'Moderate deficit.' }, 123)
    const s = (await db.settings.get('app'))!
    expect(s.targetsOverride).toEqual(targets)
    expect(s.targetsOrigin).toEqual({ by: 'ai', at: 123, reason: 'Moderate deficit.' })
    expect(s.nutrientTracking.targets).toEqual({ fiber: 38, sodium: 1800 })
  })

  it('stops being "from the AI" after a manual edit, a reset or a goal change', async () => {
    await applyAiTargets({ targets, nutrients: {}, reason: 'x' })
    await setTargetsOverride({ ...targets, kcal: 2200 })
    expect((await db.settings.get('app'))!.targetsOrigin).toBeNull()

    await applyAiTargets({ targets, nutrients: {}, reason: 'x' })
    await setGoalMode('recomp')
    const s = (await db.settings.get('app'))!
    expect(s.targetsOverride).toBeNull()
    expect(s.targetsOrigin).toBeNull()
  })
})
