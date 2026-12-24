import { resolveTargets } from '../hooks/useAppData'
import { withTotals } from '../lib/calc/load'
import type { RecapData } from '../lib/calc/recap'
import { ROTATION_MAX_REST } from '../lib/calc/rotation'
import { toISODate } from '../lib/date'
import { loadCardio } from './cardio'
import { db } from './db'
import type { ISODate } from './types'

/** Everything the weekly recap needs, read in one go. `null` before onboarding. */
export async function loadRecapData(today: ISODate = toISODate()): Promise<RecapData | null> {
  return db.transaction('r', [db.profile, db.settings, db.workouts, db.sets, db.exercises, db.splits, db.foodLogs, db.bodyWeights, db.cardio], async () => {
    const [profile, settings] = await Promise.all([db.profile.get('me'), db.settings.get('app')])
    if (!profile || !settings) return null
    const workouts = await db.workouts.filter((w) => w.endedAt !== null).toArray()
    const finished = new Set(workouts.map((w) => w.id))
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    const split = settings.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    const protein = new Map<ISODate, number>()
    await db.foodLogs.each((l) => void protein.set(l.date, (protein.get(l.date) ?? 0) + l.macros.protein))
    return {
      today,
      workouts,
      sets: withTotals((await db.sets.toArray()).filter((s) => finished.has(s.workoutId)), exercises),
      exercises,
      foodDays: [...protein].map(([date, p]) => ({ date, protein: p })),
      bodyWeights: await db.bodyWeights.toArray(),
      cardio: await loadCardio(),
      cardioGoal: settings.cardioGoalMin,
      proteinTarget: resolveTargets(profile, settings).targets.protein,
      streakRule: split?.mode === 'rotation' ? { maxRest: ROTATION_MAX_REST } : { schedule: split?.schedule ?? null },
    }
  })
}
