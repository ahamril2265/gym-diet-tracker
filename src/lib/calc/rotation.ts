import type { ISODate, RoundEntry, Split, SplitDay, Workout } from '../../db/types'

/*
 * Rotation plans: routines are done in order (Push → Pull → Legs → Push…) whenever you train, instead of on
 * set weekdays. The order is only a suggestion: any routine can be done first, and the next one is always the
 * earliest that's still to do. A rotation is complete once each is done or skipped. A plan can end after a number
 * of rotations, when the next plan in line takes over (db/plan.ts).
 */

/** Untrained days in a row that keep a streak alive in a rotation plan (the user's choice). */
export const ROTATION_MAX_REST = 2

/** Most rotations a plan can be set to. */
export const MAX_ROTATIONS = 52

/** Offered when a plan gets a number of rotations. */
export const USUAL_ROTATIONS = 4

export const inRotationOrder = (days: SplitDay[]) => [...days].sort((a, b) => a.order - b.order)

export type RoutineState = 'left' | 'done' | 'skipped'

export interface RotationPlan {
  /** The routine to do next, or `null` with no routines. */
  next: SplitDay | null
  /** What was already finished today from the rotation, if anything. */
  doneToday: { name: string } | null
  /** Every routine in the plan's order, and where it stands in this rotation. */
  routines: { day: SplitDay; state: RoutineState }[]
}

/** Whether every routine has been done or skipped. */
export const roundComplete = (ids: string[], round: RoundEntry[]) => ids.every((id) => round.some((e) => e.dayId === id))

export function planRotation(
  days: SplitDay[],
  /** What's done or skipped in this rotation (Split.round). */
  round: RoundEntry[],
  /** The last finished workout of this plan. */
  last: Pick<Workout, 'splitDayId' | 'date'> | undefined,
  today: ISODate,
): RotationPlan {
  const ordered = inRotationOrder(days)
  // Complete already (the routines left to do were deleted from the plan): a new rotation starts.
  const now = roundComplete(ordered.map((d) => d.id), round) ? [] : round
  const routines = ordered.map((day) => {
    const entry = now.find((e) => e.dayId === day.id)
    return { day, state: !entry ? ('left' as const) : entry.workoutId === null ? ('skipped' as const) : ('done' as const) }
  })
  return {
    next: routines.find((r) => r.state === 'left')?.day ?? null,
    doneToday: last?.date === today ? (ordered.find((d) => d.id === last.splitDayId) ?? null) : null,
    routines,
  }
}

/**
 * Where a rotation stands for a plan that didn't keep track of it: up to the routine finished last, all count as
 * handled. `newestFirst` are the plan's last finished workouts.
 */
export function roundFromHistory(ids: string[], newestFirst: Pick<Workout, 'id' | 'splitDayId'>[]): RoundEntry[] {
  const last = ids.indexOf(newestFirst[0]?.splitDayId ?? '')
  if (last === -1 || last === ids.length - 1) return []
  const round = ids.slice(0, last + 1).map((dayId): RoundEntry => ({ dayId, workoutId: null }))
  let at = last
  for (const w of newestFirst) {
    const i = ids.indexOf(w.splitDayId ?? '')
    if (i < 0) continue
    if (i > at) break // the rotation before this one
    round[i]!.workoutId ??= w.id
    at = i
  }
  return round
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
