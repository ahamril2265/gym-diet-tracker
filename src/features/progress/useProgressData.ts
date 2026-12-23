import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Exercise, Workout, WorkoutSet } from '../../db/types'
import { withTotals } from '../../lib/calc/load'

export interface ProgressData {
  /** Finished workouts only. */
  workouts: Workout[]
  /** `kg` is the total lifted (bar and both dumbbells counted), not the number typed. */
  sets: WorkoutSet[]
  exercises: Map<string, Exercise>
}

/** All finished workouts, their sets and the exercise library, live. */
export function useProgressData(): ProgressData | undefined {
  return useLiveQuery(async () => {
    const workouts = await db.workouts.filter((w) => w.endedAt !== null).toArray()
    const [sets, list] = await Promise.all([
      db.sets.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray(),
      db.exercises.toArray(),
    ])
    const exercises = new Map(list.map((e) => [e.id, e]))
    return { workouts, sets: withTotals(sets, exercises), exercises }
  })
}
