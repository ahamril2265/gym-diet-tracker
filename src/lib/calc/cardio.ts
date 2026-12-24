import type { CardioEffort, CardioKind, CardioLog, Exercise, ISODate, Workout, WorkoutSet } from '../../db/types'
import { CARDIO, countUnit, isTimedCardio, kindOfExercise } from '../cardio'
import { addDays } from '../date'
import { round } from '../units'

/** One piece of cardio, logged on its own or as an exercise in a workout. */
export interface CardioSession {
  id: string
  date: ISODate
  at: number | null
  kind: CardioKind
  label: string
  minutes: number
  /** Toward the weekly goal: hard minutes count double. */
  counted: number
  /** `null` in workouts, which don't ask. */
  effort: CardioEffort | null
  km?: number
  incline?: number
  note?: string
  /** The entry behind it, when logged on its own. */
  log: CardioLog | null
  workout: { id: string; name: string } | null
}

export function sessionFromLog(log: CardioLog): CardioSession {
  const { id, date, at, kind, minutes, effort, km, incline, note } = log
  return { id, date, at, kind, label: CARDIO[kind].label, minutes, counted: effort === 'hard' ? minutes * 2 : minutes, effort, km, incline, note, log, workout: null }
}

/** Timed cardio done in finished workouts, one per exercise. `sets`: at least all ticked cardio sets. */
export function sessionsFromWorkouts(workouts: Workout[], sets: WorkoutSet[], exercises: Map<string, Exercise>): CardioSession[] {
  const byId = new Map(workouts.filter((w) => w.endedAt !== null).map((w) => [w.id, w]))
  const out = new Map<string, CardioSession>()
  for (const s of sets) {
    const w = byId.get(s.workoutId)
    const ex = exercises.get(s.exerciseId)
    if (!w || !ex || !s.done || !s.reps || !isTimedCardio(ex)) continue
    const id = `${w.id}:${ex.id}`
    const session = out.get(id) ?? {
      id,
      date: w.date,
      at: w.startedAt,
      kind: kindOfExercise(ex.name),
      label: ex.name.replace(/\s*\([^)]*\)/, ''),
      minutes: 0,
      counted: 0,
      effort: null,
      log: null,
      workout: { id: w.id, name: w.name },
    }
    session.minutes = session.counted = session.minutes + (countUnit(ex) === 'minutes' ? s.reps : s.reps / 60)
    if (s.km) session.km = round((session.km ?? 0) + s.km, 2)
    if (s.incline) session.incline = Math.max(session.incline ?? 0, s.incline)
    out.set(id, session)
  }
  return [...out.values()]
}

/** Newest first. */
export const byNewest = (a: CardioSession, b: CardioSession) => b.date.localeCompare(a.date) || (b.at ?? 0) - (a.at ?? 0)

export interface CardioWeek {
  minutes: number
  /** Toward the goal. */
  counted: number
  sessions: CardioSession[]
}

/** The week from a Monday. */
export function cardioWeek(sessions: CardioSession[], monday: ISODate): CardioWeek {
  const to = addDays(monday, 6)
  const week = sessions.filter((s) => s.date >= monday && s.date <= to)
  const sum = (key: 'minutes' | 'counted') => Math.round(week.reduce((n, s) => n + s[key], 0))
  return { minutes: sum('minutes'), counted: sum('counted'), sessions: week }
}
