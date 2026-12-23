import { beforeEach, describe, expect, it } from 'vitest'
import { loadAchievementInput, loadAchievements } from './achievements'
import { addPhoto } from './body'
import { db } from './db'
import { initDb } from './init'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
  await db.profile.put({
    id: 'me',
    name: 'Test',
    sex: 'male',
    age: 30,
    heightCm: 175,
    weightKg: 80,
    activity: 'moderate',
    goal: 'recomp',
    createdAt: 0,
    updatedAt: 0,
  })
})

const set = (id: string, workoutId: string, date: string, kg: number) => ({
  id,
  workoutId,
  exerciseId: 'bench-press',
  date,
  order: 0,
  kg,
  reps: 1,
  isWarmup: false,
  done: true,
})

describe('loadAchievementInput', () => {
  it('returns null before onboarding', async () => {
    await db.profile.clear()
    expect(await loadAchievementInput(db, '2026-11-13')).toBeNull()
  })

  it('reads finished workouts only, protein per day and photo dates', async () => {
    const base = { splitDayId: null, name: 'Push', notes: '', exerciseOrder: ['bench-press'], exerciseNotes: {}, targets: {} }
    await db.workouts.bulkAdd([
      { ...base, id: 'done', date: '2026-11-10', startedAt: 1, endedAt: 2 },
      { ...base, id: 'open', date: '2026-11-13', startedAt: 3, endedAt: null },
    ])
    await db.sets.bulkAdd([set('a', 'done', '2026-11-10', 30), set('b', 'open', '2026-11-13', 200)])
    const log = { meal: 'lunch' as const, foodId: null, name: 'x', portionLabel: '1', grams: 100, createdAt: 0 }
    await db.foodLogs.bulkAdd([
      { ...log, id: 'f1', date: '2026-11-11', macros: { kcal: 400, protein: 90, carbs: 0, fat: 0 } },
      { ...log, id: 'f2', date: '2026-11-11', macros: { kcal: 400, protein: 70, carbs: 0, fat: 0 } },
    ])
    await addPhoto('front', new Blob(['x'], { type: 'image/jpeg' }), '2026-11-12')

    const input = (await loadAchievementInput(db, '2026-11-13'))!
    expect(input.workouts.map((w) => w.id)).toEqual(['done'])
    expect(input.sets.map((s) => s.id)).toEqual(['a'])
    expect(input.foodDays).toEqual([{ date: '2026-11-11', protein: 160 }])
    expect(input.photoDates).toEqual(['2026-11-12'])

    const badges = await loadAchievements(db, '2026-11-13')
    const byId = new Map(badges.map((b) => [b.id, b]))
    expect(byId.get('first-workout')?.unlockedOn).toBe('2026-11-10')
    // The unfinished set doesn't count: 30 kg a side plus the 20 kg bar at 80 kg body weight is exactly 1×.
    expect(byId.get('bench-bw')).toMatchObject({ unlockedOn: '2026-11-10', current: 1 })
    expect(byId.get('first-photo')?.unlockedOn).toBe('2026-11-12')
  })
})
