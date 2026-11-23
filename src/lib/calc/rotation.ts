import type { ISODate, SplitDay, Workout } from '../../db/types'

/*
 * Rotation plans: routines are done in order (Push → Pull → Legs → Push…) whenever you train, instead of on
 * set weekdays. The next routine is always the one after the last one you finished, so a missed day skips
 * nothing.
 */

/** Untrained days in a row that keep a streak alive in a rotation plan (the user's choice). */
export const ROTATION_MAX_REST = 2

export const inRotationOrder = (days: SplitDay[]) => [...days].sort((a, b) => a.order - b.order)

export interface RotationPlan {
  /** The routine to do next, or `null` with no routines. */
  next: SplitDay | null
  /** A routine from the rotation already finished today, if any. */
  doneToday: SplitDay | null
}

export function planRotation(
  days: SplitDay[],
  /** Finished workouts (any order); only ones from this rotation's routines count. */
  finished: Pick<Workout, 'splitDayId' | 'date' | 'startedAt'>[],
  today: ISODate,
): RotationPlan {
  const ordered = inRotationOrder(days)
  if (!ordered.length) return { next: null, doneToday: null }
  const index = new Map(ordered.map((d, i) => [d.id, i]))
  let last: (typeof finished)[number] | undefined
  for (const w of finished) {
    if (w.splitDayId && index.has(w.splitDayId) && (!last || w.startedAt > last.startedAt)) last = w
  }
  if (!last) return { next: ordered[0]!, doneToday: null }
  const i = index.get(last.splitDayId!)!
  return { next: ordered[(i + 1) % ordered.length]!, doneToday: last.date === today ? ordered[i]! : null }
}
