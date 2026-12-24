import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { ISODate, Workout, WorkoutSet } from '../../db/types'
import { historyBestsFor } from '../../db/workouts'
import { withTotals } from '../../lib/calc/load'
import { percentChange } from '../../lib/calc/nutrition'
import { summarizeSession, type SessionSummary } from '../../lib/calc/session'
import { ROTATION_MAX_REST } from '../../lib/calc/rotation'
import { computeStreak } from '../../lib/calc/streak'
import type { Bests } from '../../lib/calc/strength'
import { volume } from '../../lib/calc/strength'
import { toISODate } from '../../lib/date'

/** Current streak (see computeStreak). Days with only cardio count too. */
export function useStreak(): number | undefined {
  return useLiveQuery(async () => {
    const [workouts, cardio, settings] = await Promise.all([
      db.workouts.filter((w) => w.endedAt !== null).toArray(),
      db.cardio.orderBy('date').uniqueKeys() as Promise<unknown> as Promise<ISODate[]>,
      db.settings.get('app'),
    ])
    const split = settings?.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    return computeStreak(
      toISODate(),
      [...workouts.map((w) => w.date), ...cardio],
      split?.schedule ?? null,
      split?.mode === 'rotation' ? ROTATION_MAX_REST : undefined,
    )
  })
}

export interface LastSession {
  workout: Workout
  summary: SessionSummary
  /** % change in volume vs the previous session of the same day (or same name), if any. */
  volumeChange: number | null
}

export function useLastSession(): LastSession | null | undefined {
  return useLiveQuery(async () => {
    const finished = await db.workouts
      .orderBy('startedAt')
      .reverse()
      .filter((w) => w.endedAt !== null)
      .limit(30)
      .toArray()
    const last = finished[0]
    if (!last) return null
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    const setsOf = async (id: string): Promise<WorkoutSet[]> => withTotals(await db.sets.where('workoutId').equals(id).toArray(), exercises)
    const sets = await setsOf(last.id)
    const bests: Record<string, Bests> = {}
    await Promise.all(last.exerciseOrder.map(async (id) => (bests[id] = await historyBestsFor(id, last))))
    const summary = summarizeSession(last, sets, bests)
    const previous = finished
      .slice(1)
      .find((w) => (last.splitDayId ? w.splitDayId === last.splitDayId : w.name === last.name))
    let volumeChange: number | null = null
    if (previous) {
      const prevSets = await setsOf(previous.id)
      volumeChange = percentChange(volume(prevSets), summary.volumeKg)
    }
    return { workout: last, summary, volumeChange }
  })
}
