import type { BodyWeight, Exercise, ISODate, Workout, WorkoutSet } from '../../db/types'
import { addDays } from '../date'
import { cardioWeek, type CardioSession } from './cardio'
import { movingAverage, prHistory, weekStart, type PrEvent } from './progress'
import { streakTimeline, type StreakRule } from './streak'
import { volume } from './strength'

/* The weekly recap: Monday to Sunday, worked out from what's logged. */

export interface RecapData {
  today: ISODate
  /** Finished workouts only. */
  workouts: Workout[]
  /** `kg` is the total lifted. */
  sets: WorkoutSet[]
  exercises: Map<string, Exercise>
  /** Protein eaten per day with food logged. */
  foodDays: { date: ISODate; protein: number }[]
  bodyWeights: BodyWeight[]
  /** On its own and in finished workouts. */
  cardio: CardioSession[]
  /** Minutes a week. */
  cardioGoal: number
  proteinTarget: number
  streakRule: StreakRule
}

export interface WeekRecap {
  /** Monday and Sunday. */
  from: ISODate
  to: ISODate
  /** The week isn't over yet, so it isn't compared with the one before. */
  inProgress: boolean
  /** Oldest first. */
  workouts: Workout[]
  /** Workouts in the week before; `null` while the week is in progress, or with no workouts before it. */
  workoutsBefore: number | null
  /** Monday first. */
  trained: boolean[]
  volumeKg: number
  /** % vs the week before; `null` when there's nothing to compare. */
  volumeChange: number | null
  prCount: number
  /** The best record of each exercise, strongest first. */
  records: PrEvent[]
  /** Streak at the end of the week (or today). */
  streak: number
  foodDays: number
  proteinDays: number
  /** Toward the weekly goal: hard minutes count double. */
  cardioMinutes: number
  /** 7-day average at the last weigh-in, and its change since the week before (`null` if not weighed then). */
  weight: { kg: number; change: number | null } | null
  /** Anything logged at all? */
  hasActivity: boolean
}

export function weekRecap(data: RecapData, monday: ISODate): WeekRecap {
  const from = monday
  const to = addDays(from, 6)
  const prevFrom = addDays(from, -7)
  const inProgress = to >= data.today
  const between = (a: ISODate, b: ISODate) => (x: { date: ISODate }) => x.date >= a && x.date <= b
  const thisWeek = between(from, to)

  const workouts = data.workouts.filter(thisWeek).sort((a, b) => a.startedAt - b.startedAt)
  const before = data.workouts.filter(between(prevFrom, addDays(from, -1)))
  const volumeOf = (list: Workout[]) => {
    const ids = new Set(list.map((w) => w.id))
    return volume(data.sets.filter((s) => ids.has(s.workoutId)))
  }
  const volumeKg = volumeOf(workouts)
  const volumeBefore = inProgress ? 0 : volumeOf(before)

  const prs = workouts.length ? prHistory(data.workouts, data.sets).filter(thisWeek) : []
  const best = new Map<string, PrEvent>()
  for (const p of prs) if (p.e1rm > (best.get(p.exerciseId)?.e1rm ?? -1)) best.set(p.exerciseId, p)

  const end = inProgress ? data.today : to
  const streak = streakTimeline(data.today, [...data.workouts, ...data.cardio].map((x) => x.date), data.streakRule).find((d) => d.date === end)?.streak ?? 0

  const food = data.foodDays.filter(thisWeek)
  const cardioMinutes = cardioWeek(data.cardio, from).counted
  // Two weeks of earlier weigh-ins to compare with, plus the week their averages look back on.
  const trend = movingAverage(data.bodyWeights.filter(between(addDays(from, -21), to)))
  const last = trend.filter(thisWeek).pop()
  const base = trend.filter(between(addDays(from, -14), addDays(from, -1))).pop()

  return {
    from,
    to,
    inProgress,
    workouts,
    workoutsBefore: inProgress || !data.workouts.some((w) => w.date < from) ? null : before.length,
    trained: Array.from({ length: 7 }, (_, i) => workouts.some((w) => w.date === addDays(from, i))),
    volumeKg,
    volumeChange: volumeBefore > 0 ? ((volumeKg - volumeBefore) / volumeBefore) * 100 : null,
    prCount: prs.length,
    records: [...best.values()].sort((a, b) => b.e1rm - a.e1rm),
    streak,
    foodDays: food.length,
    proteinDays: food.filter((d) => data.proteinTarget > 0 && Math.round(d.protein) >= data.proteinTarget).length,
    cardioMinutes,
    weight: last ? { kg: last.trend, change: base ? Math.round((last.trend - base.trend) * 100) / 100 : null } : null,
    hasActivity: workouts.length > 0 || food.length > 0 || cardioMinutes > 0 || last !== undefined,
  }
}

/** Mondays the recap can show: from the first thing logged to this week. */
export function recapWeeks(data: RecapData): { first: ISODate; current: ISODate } {
  const current = weekStart(data.today)
  let first = current
  for (const list of [data.workouts, data.foodDays, data.bodyWeights, data.cardio]) for (const { date } of list) if (date < first) first = date
  return { first: weekStart(first), current }
}

/** The week to open on: the last finished one, or this week if nothing was logged then. */
export function defaultRecapWeek(data: RecapData): ISODate {
  const current = weekStart(data.today)
  const last = addDays(current, -7)
  return weekRecap(data, last).hasActivity ? last : current
}
