/** Seconds of work assumed per set, on top of the rest period. */
export const SECONDS_PER_SET = 45

export interface PlannedExercise {
  sets: number
  isCompound: boolean
  /** Superset with the next one: they share their rests. */
  withNext?: boolean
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
    const work = ex.sets * SECONDS_PER_SET
    if (first?.withNext) return sum + work // rests counted with the first one
    if (next) return sum + work + Math.max(ex.sets, next.sets) * Math.max(restSec(ex), restSec(next))
    return sum + work + ex.sets * restSec(ex)
  }, 0)
  if (seconds === 0) return 0
  return Math.max(5, Math.round(seconds / 60 / 5) * 5)
}
