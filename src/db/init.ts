import type { AppDB } from './db'
import { DEFAULT_SETTINGS } from './defaults'
import { EXERCISE_SEED_VERSION, EXTRA_EXERCISE_IDS, SEED_EXERCISES } from './seed/exercises'
import { FOOD_SEED_VERSION, SEED_FOODS } from './seed/indianFoods'
import { upgradeWaterGoal, upgradeWaterLog } from '../lib/water'
import type { Settings } from './types'

const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

/**
 * Runs once per launch before the UI renders: makes sure the settings row exists
 * and adds any built-in seed rows that are missing (never overwrites user edits).
 */
export async function initDb(db: AppDB): Promise<Settings> {
  return db.transaction('rw', db.settings, db.exercises, db.foods, db.water, async () => {
    const stored = await db.settings.get('app')
    // Fields added to Settings in later versions get their defaults.
    let settings: Settings = { ...DEFAULT_SETTINGS, ...(stored && upgradeWaterGoal(stored)) }
    // Water was counted in glasses until December 2026.
    const glasses = Boolean(stored && 'waterGoalGlasses' in stored)
    if (glasses) await db.water.bulkPut((await db.water.toArray()).map(upgradeWaterLog))
    if (!stored || glasses || Object.keys(DEFAULT_SETTINGS).some((k) => !(k in stored))) await db.settings.put(settings)

    if ((settings.seedVersions.exercises ?? 0) < EXERCISE_SEED_VERSION) {
      const present = await db.exercises.toArray()
      const existing = new Set(present.map((e) => e.id))
      // Someone who already made "Kettlebell Swing" themselves keeps theirs, with its history, instead of two.
      const customNames = new Set(present.filter((e) => e.custom).map((e) => nameKey(e.name)))
      await db.exercises.bulkAdd(SEED_EXERCISES.filter((e) => !existing.has(e.id) && !(EXTRA_EXERCISE_IDS.has(e.id) && customNames.has(nameKey(e.name)))))
      settings = { ...settings, seedVersions: { ...settings.seedVersions, exercises: EXERCISE_SEED_VERSION } }
      await db.settings.put(settings)
    }

    if ((settings.seedVersions.foods ?? 0) < FOOD_SEED_VERSION) {
      const existing = new Set(await db.foods.toCollection().primaryKeys())
      await db.foods.bulkAdd(SEED_FOODS.filter((f) => !existing.has(f.id)))
      settings = { ...settings, seedVersions: { ...settings.seedVersions, foods: FOOD_SEED_VERSION } }
      await db.settings.put(settings)
    }
    return settings
  })
}
