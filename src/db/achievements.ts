import { resolveTargets } from '../hooks/useAppData'
import { computeAchievements, type AchievementInput, type Badge } from '../lib/calc/achievements'
import { withTotals } from '../lib/calc/load'
import { toISODate } from '../lib/date'
import { totalMl } from '../lib/water'
import type { ISODate } from './types'
import { db, type AppDB } from './db'
import { restPlan } from './plan'

/** Everything the achievement rules need, read in one go. Photo and measurement dates come from the index (no blobs). */
export async function loadAchievementInput(database: AppDB = db, today: ISODate = toISODate()): Promise<AchievementInput | null> {
  return database.transaction('r', database.tables, async () => {
    const [profile, settings] = await Promise.all([database.profile.get('me'), database.settings.get('app')])
    if (!profile || !settings) return null

    const workouts = (await database.workouts.toArray()).filter((w) => w.endedAt !== null)
    const finished = new Set(workouts.map((w) => w.id))
    const exercises = new Map((await database.exercises.toArray()).map((e) => [e.id, e]))
    // Badges count the total lifted, not the number typed.
    const sets = withTotals((await database.sets.toArray()).filter((s) => finished.has(s.workoutId)), exercises)
    const plan = await restPlan(settings, database)
    // No routines without a plan, but earlier rotations and rest days still count.
    const rotation =
      plan?.mode === 'rotation'
        ? (await database.splitDays.where('splitId').equals(settings.activeSplitId ?? '').sortBy('order')).map((d) => d.id)
        : undefined

    const protein = new Map<ISODate, number>()
    await database.foodLogs.each((l) => void protein.set(l.date, (protein.get(l.date) ?? 0) + l.macros.protein))

    return {
      today,
      workouts: workouts.map(({ id, date, startedAt, splitDayId }) => ({ id, date, startedAt, splitDayId })),
      sets,
      cardioDates: (await database.cardio.orderBy('date').keys()) as ISODate[],
      schedule: plan?.schedule ?? null,
      ...(rotation ? { rotation } : {}),
      pastRotations: settings.plans.past,
      foodDays: [...protein].map(([date, p]) => ({ date, protein: p })),
      water: (await database.water.toArray()).map((w) => ({ date: w.date, ml: totalMl(w) })),
      bodyWeights: await database.bodyWeights.toArray(),
      measurementDates: (await database.measurements.orderBy('date').keys()) as ISODate[],
      photoDates: (await database.photos.orderBy('date').keys()) as ISODate[],
      profileWeightKg: profile.weightKg,
      proteinTarget: resolveTargets(profile, settings).targets.protein,
      waterGoal: settings.waterGoalMl,
    }
  })
}

export async function loadAchievements(database: AppDB = db, today?: ISODate): Promise<Badge[]> {
  const input = await loadAchievementInput(database, today)
  return input ? computeAchievements(input) : []
}
