import type { Exercise, SplitExercise } from '../../db/types'
import { countUnit } from '../cardio'

/** Seconds of work assumed per set, on top of the rest period. */
export const SECONDS_PER_SET = 45

export interface PlannedExercise {
  sets: number
  isCompound: boolean
  /** Superset with the next one: they share their rests. */
  withNext?: boolean
  /** Seconds of work per set when it's planned as a time. */
  workSec?: number
}

/** A planned exercise for the estimate: timed ones take as long as planned. */
export function plannedFor(e: SplitExercise, ex: Pick<Exercise, 'name' | 'isCompound'>): PlannedExercise {
  const counts = countUnit(ex)
  const middle = (e.repMin + e.repMax) / 2
  return {
    sets: e.sets,
    isCompound: ex.isCompound,
    withNext: e.withNext,
    ...(counts === 'reps' ? {} : { workSec: counts === 'minutes' ? middle * 60 : middle }),
  }
}

/** Rough session length in minutes, rounded to the nearest 5 (e.g. "~55 min"). */
export function estimateSessionMinutes(
  exercises: PlannedExercise[],
  rest: { compoundSec: number; accessorySec: number },
): number {
  const restSec = (ex: PlannedExercise) => (ex.isCompound ? rest.compoundSec : rest.accessorySec)
  const seconds = exercises.reduce((sum, ex, i) => {
    const first = exercises[i - 1]
    const next = ex.withNext ? exercises[i + 1] : undefined
    const work = ex.sets * (ex.workSec ?? SECONDS_PER_SET)
    if (first?.withNext) return sum + work // rests counted with the first one
    if (next) return sum + work + Math.max(ex.sets, next.sets) * Math.max(restSec(ex), restSec(next))
    return sum + work + ex.sets * restSec(ex)
  }, 0)
  if (seconds === 0) return 0
  return Math.max(5, Math.round(seconds / 60 / 5) * 5)
}
