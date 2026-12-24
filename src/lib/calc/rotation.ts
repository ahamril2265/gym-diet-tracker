import type { ISODate, Split, SplitDay, Workout } from '../../db/types'

/*
 * Rotation plans: routines are done in order (Push → Pull → Legs → Push…) whenever you train, instead of on
 * set weekdays. The next routine is always the one after the last one you finished, so a missed day skips
 * nothing. A plan can end after a number of rotations, when the next plan in line takes over (db/plan.ts).
 */

/** Untrained days in a row that keep a streak alive in a rotation plan (the user's choice). */
export const ROTATION_MAX_REST = 2

/** Most rotations a plan can be set to. */
export const MAX_ROTATIONS = 52

/** Offered when a plan gets a number of rotations. */
export const USUAL_ROTATIONS = 4

export const inRotationOrder = (days: SplitDay[]) => [...days].sort((a, b) => a.order - b.order)

export interface RotationPlan {
  /** The routine to do next, or `null` with no routines. */
  next: SplitDay | null
  /** What was already finished today from the rotation, if anything. */
  doneToday: { name: string } | null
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

/**
 * Whether finishing routine `i` ends a rotation. `prev` is the routine finished before it (`null` = none yet).
 * The last routine ends it. If the last one was skipped, starting again from an earlier routine does.
 */
export function endsRotation(i: number, prev: number | null, count: number): boolean {
  const last = count - 1
  if (i === last) return prev !== last || count === 1
  return prev !== null && prev !== last && i < prev
}

export interface RotationProgress {
  /** The rotation being done, 1 for the first. */
  current: number
  total: number
  /** Every rotation is done. */
  finished: boolean
}

/** Where a plan is in its rotations, or `null` when it has no limit or goes by weekday. */
export function rotationProgress(split: Pick<Split, 'mode' | 'rotations' | 'rotationsDone'>): RotationProgress | null {
  if (split.mode !== 'rotation' || !split.rotations) return null
  const done = split.rotationsDone ?? 0
  return { current: Math.min(done + 1, split.rotations), total: split.rotations, finished: done >= split.rotations }
}

/** "Rotation 2 of 4" or "4 of 4 rotations done". */
export function rotationLabel(split: Pick<Split, 'mode' | 'rotations' | 'rotationsDone'>): string | null {
  const p = rotationProgress(split)
  if (!p) return null
  return p.finished ? `${p.total} of ${p.total} rotations done` : `Rotation ${p.current} of ${p.total}`
}

export const countRotations = (n: number) => `${n} ${n === 1 ? 'rotation' : 'rotations'}`
