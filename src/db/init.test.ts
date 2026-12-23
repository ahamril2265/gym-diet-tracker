import { afterEach, describe, expect, it } from 'vitest'
import { createDb, type AppDB } from './db'
import { initDb } from './init'
import { SEED_EXERCISES } from './seed/exercises'
import { instantiateTemplate, SPLIT_TEMPLATES } from './seed/splitTemplates'

let db: AppDB | undefined

afterEach(async () => {
  await db?.delete()
})

describe('initDb', () => {
  it('gives an existing install the default nutrient tracking', async () => {
    db = createDb('test-init-nutrients')
    const first = await initDb(db)
    const { nutrientTracking: _, ...older } = first
    await db.settings.put(older as typeof first)
    const settings = await initDb(db)
    expect(settings.nutrientTracking).toEqual({ tracked: ['fiber', 'sugar', 'sodium'], targets: {} })
  })

  it('adds exercises from a newer seed version to an existing install, keeping edits', async () => {
    db = createDb('test-init-upgrade')
    await initDb(db)
    // An install from seed version 1: without the version-2 exercises, and with a user edit.
    await db.exercises.bulkDelete(['smith-squat', 'rower-sprint', 'cat-cow'])
    await db.exercises.update('bench-press', { name: 'Flat Bench' })
    const settings = (await db.settings.get('app'))!
    await db.settings.put({ ...settings, seedVersions: { ...settings.seedVersions, exercises: 1 } })

    await initDb(db)
    expect(await db.exercises.get('rower-sprint')).toMatchObject({ muscle: 'cardio', custom: false })
    expect(await db.exercises.get('cat-cow')).toMatchObject({ muscle: 'mobility' })
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length)
    expect((await db.exercises.get('bench-press'))?.name).toBe('Flat Bench')
  })

  it("keeps the user's own exercise instead of adding a built-in with the same name", async () => {
    db = createDb('test-init-custom')
    await initDb(db)
    // An install from seed version 2 whose owner had already made one of the version-3 exercises.
    await db.exercises.bulkDelete(['kb-swing', 'upright-row'])
    await db.exercises.add({ id: 'custom-1', name: 'kettlebell swing', muscle: 'glutes', equipment: 'kettlebell', isCompound: true, custom: true })
    const settings = (await db.settings.get('app'))!
    await db.settings.put({ ...settings, seedVersions: { ...settings.seedVersions, exercises: 2 } })

    await initDb(db)
    expect(await db.exercises.get('kb-swing')).toBeUndefined()
    expect(await db.exercises.get('custom-1')).toMatchObject({ name: 'kettlebell swing', muscle: 'glutes' })
    expect(await db.exercises.get('upright-row')).toMatchObject({ custom: false })
  })

  it('creates default settings and seeds the exercise library once', async () => {
    db = createDb('test-init')
    const settings = await initDb(db)
    expect(settings.onboarded).toBe(false)
    expect(settings.weightUnit).toBe('kg')
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length)
    expect(SEED_EXERCISES.length).toBeGreaterThanOrEqual(60)

    // A user edit to a seeded exercise survives the next launch.
    await db.exercises.update('bench-press', { name: 'Flat Bench' })
    await initDb(db)
    expect((await db.exercises.get('bench-press'))?.name).toBe('Flat Bench')
    expect(await db.exercises.count()).toBe(SEED_EXERCISES.length)
  })
})

describe('split templates', () => {
  it('only reference exercises that exist in the library', () => {
    const ids = new Set(SEED_EXERCISES.map((e) => e.id))
    for (const t of SPLIT_TEMPLATES) {
      for (const d of t.days) {
        for (const [id] of d.exercises) expect(ids.has(id), `${t.id} → ${id}`).toBe(true)
      }
    }
  })

  it('instantiate into a 7-day schedule pointing at real day ids', () => {
    for (const t of SPLIT_TEMPLATES) {
      const { split, days } = instantiateTemplate(t)
      expect(split.schedule).toHaveLength(7)
      const dayIds = new Set(days.map((d) => d.id))
      for (const id of split.schedule) if (id !== null) expect(dayIds.has(id)).toBe(true)
      expect(days.every((d) => d.splitId === split.id)).toBe(true)
    }
  })
})
