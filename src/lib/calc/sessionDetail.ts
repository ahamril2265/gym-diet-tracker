import { NON_MUSCLE_GROUPS } from '../../db/seed/exercises'
import type { Exercise, Muscle, Workout, WorkoutSet } from '../../db/types'
import { IMPORT_ID } from '../workoutImport'
import { loadRuleOf, sameRule, totalKg, typedKg } from './load'
import { percentChange } from './nutrition'
import { epley1RM, isCountedSet, volume } from './strength'
import { pairWith } from './superset'

/** Sets ticked closer together than this were ticked in one go, so the gap says nothing about rest. */
const MIN_REST_MS = 10_000

export interface SetRow {
  id: string
  /** 1, 2, 3… for working sets; `null` for a warm-up. */
  number: number | null
  /** As typed. */
  kg: number | null
  reps: number | null
  /** Bar, both dumbbells and so on included. */
  totalKg: number | null
  /** Since the set ticked before it, in any exercise. `null` for the first one or when unknown. */
  restMs: number | null
}

export interface ExerciseDetail {
  exerciseId: string
  sets: SetRow[]
  volumeKg: number
  /** Best estimated 1RM of the session, from the total weight; 0 without weights. */
  e1rm: number
  target: Workout['targets'][string] | null
  /** Working sets that reached the planned reps. */
  setsOnTarget: number
}

export interface SessionDetail {
  /** Exercises in order; a superset is one group of two. */
  groups: ExerciseDetail[][]
  sets: number
  /** Without timed exercises, whose "reps" are seconds or minutes. */
  reps: number
  /** Working sets per muscle, most first. */
  muscles: [Muscle, number][]
}

/** What an exercise's "reps" are, going by its name. */
export function countUnit(ex: Pick<Exercise, 'name'> | undefined): 'reps' | 'seconds' | 'minutes' {
  const m = /\((seconds|minutes)/i.exec(ex?.name ?? '')
  return m ? (m[1]!.toLowerCase() as 'seconds' | 'minutes') : 'reps'
}

export function sessionDetail(
  workout: Pick<Workout, 'id' | 'exerciseOrder' | 'targets' | 'pairs'>,
  sets: WorkoutSet[],
  exercises: Map<string, Exercise>,
): SessionDetail {
  const done = sets.filter((s) => s.done)
  const rest = new Map<string, number>()
  // Imported files have no time per set; the import spreads them evenly.
  if (!workout.id.startsWith(IMPORT_ID)) {
    const timed = done.flatMap((s) => (s.completedAt ? [{ id: s.id, at: s.completedAt }] : [])).sort((a, b) => a.at - b.at)
    timed.forEach((s, i) => {
      const gap = i > 0 ? s.at - timed[i - 1]!.at : 0
      if (gap >= MIN_REST_MS) rest.set(s.id, gap)
    })
  }

  const muscles = new Map<Muscle, number>()
  let setCount = 0
  let reps = 0
  const detail = (exerciseId: string): ExerciseDetail => {
    const ex = exercises.get(exerciseId)
    const own = done.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.order - b.order)
    const working = own.filter((s) => !s.isWarmup)
    const target = workout.targets[exerciseId] ?? null
    setCount += working.length
    if (countUnit(ex) === 'reps') reps += working.reduce((n, s) => n + (s.reps ?? 0), 0)
    if (ex && working.length && !NON_MUSCLE_GROUPS.has(ex.muscle)) muscles.set(ex.muscle, (muscles.get(ex.muscle) ?? 0) + working.length)

    const totals = own.map((s) => ({ ...s, kg: s.kg === null ? null : totalKg(s.kg, s.load ?? loadRuleOf(ex)) }))
    let n = 0
    return {
      exerciseId,
      sets: own.map((s, i) => ({
        id: s.id,
        number: s.isWarmup ? null : ++n,
        kg: s.kg,
        reps: s.reps,
        totalKg: totals[i]!.kg,
        restMs: rest.get(s.id) ?? null,
      })),
      volumeKg: volume(totals),
      e1rm: Math.max(0, ...totals.flatMap((s) => (isCountedSet(s) ? [epley1RM(s.kg, s.reps)] : []))),
      target,
      setsOnTarget: target ? working.filter((s) => (s.reps ?? 0) >= target.repMin).length : 0,
    }
  }

  const groups: ExerciseDetail[][] = []
  const placed = new Set<string>()
  for (const id of workout.exerciseOrder) {
    if (placed.has(id)) continue
    const partner = pairWith(workout.pairs, id)?.find((x) => x !== id)
    const ids = partner && workout.exerciseOrder.includes(partner) && !placed.has(partner) ? [id, partner] : [id]
    ids.forEach((x) => placed.add(x))
    groups.push(ids.map(detail))
  }

  return {
    groups,
    sets: setCount,
    reps,
    muscles: [...muscles].sort((a, b) => b[1] - a[1]),
  }
}

/** Last time's sets as they'd be typed for this session, so the two can be read side by side. */
export function previousAsTyped(previous: WorkoutSet[], own: WorkoutSet[], ex: Exercise | undefined): WorkoutSet[] {
  const now = loadRuleOf(ex)
  const then = own.find((s) => s.load)?.load ?? now
  return sameRule(now, then) ? previous : previous.map((s) => (s.kg === null ? s : { ...s, kg: typedKg(totalKg(s.kg, now), then) }))
}

export interface SessionTotals {
  volumeKg: number
  durationMs: number
}

/** "+6% volume, 4 min shorter", or `null` when there's nothing to compare. */
export function compareSessions(now: SessionTotals, before: SessionTotals): string | null {
  const parts: string[] = []
  const pct = percentChange(before.volumeKg, now.volumeKg)
  if (pct !== null && now.volumeKg > 0) {
    const r = Math.round(pct)
    parts.push(r === 0 ? 'Same volume' : `${r > 0 ? '+' : '−'}${Math.abs(r)}% volume`)
  }
  const min = Math.round(now.durationMs / 60_000) - Math.round(before.durationMs / 60_000)
  parts.push(min === 0 ? 'same length' : `${Math.abs(min)} min ${min > 0 ? 'longer' : 'shorter'}`)
  const text = parts.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
