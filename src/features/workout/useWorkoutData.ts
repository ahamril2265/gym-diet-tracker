import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Exercise, Workout, WorkoutSet } from '../../db/types'
import { exerciseHistory, previousNoteFor, type PreviousNote } from '../../db/workouts'
import type { Bests } from '../../lib/calc/strength'
import type { Suggestion } from '../../lib/calc/suggest'

export interface WorkoutData {
  workout: Workout
  sets: WorkoutSet[]
  exercises: Map<string, Exercise>
  /** Last session's sets per exercise ("PREVIOUS"). */
  previous: Record<string, WorkoutSet[]>
  /** What to lift today, per exercise. */
  suggestions: Record<string, Suggestion | null>
  /** Personal bests per exercise from before this workout (for PR badges). */
  bests: Record<string, Bests>
  /** The latest note per exercise from an earlier workout, shown as "Last time". */
  previousNotes: Record<string, PreviousNote | null>
}

/** Everything the workout screen needs, live. `undefined` while loading, `null` if not found. */
export function useWorkoutData(id: string | undefined): WorkoutData | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null
    const workout = await db.workouts.get(id)
    if (!workout) return null
    const [sets, exList] = await Promise.all([
      db.sets.where('workoutId').equals(id).toArray(),
      db.exercises.bulkGet(workout.exerciseOrder),
    ])
    const exercises = new Map(exList.flatMap((e) => (e ? [[e.id, e] as const] : [])))
    const previous: Record<string, WorkoutSet[]> = {}
    const bests: Record<string, Bests> = {}
    const suggestions: Record<string, Suggestion | null> = {}
    const previousNotes: Record<string, PreviousNote | null> = {}
    await Promise.all(
      workout.exerciseOrder.map(async (exId) => {
        const [h, note] = await Promise.all([exerciseHistory(exId, workout), previousNoteFor(exId, workout)])
        previous[exId] = h.previous
        bests[exId] = h.bests
        suggestions[exId] = h.suggestion
        previousNotes[exId] = note
      }),
    )
    return { workout, sets, exercises, previous, suggestions, bests, previousNotes }
  }, [id])
}
