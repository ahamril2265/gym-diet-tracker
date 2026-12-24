import type { ISODate } from '../../db/types'
import { addDays, fromISODate } from '../date'

/**
 * How rest days count toward a streak. Weekday plans: a day keeps the streak when you trained or the split
 * planned rest (`schedule` entry `null`; a `null` schedule means no rest days). Rotation plans have no planned
 * rest, so up to `maxRest` untrained days in a row keep it instead.
 */
export type StreakRule = { schedule: (string | null)[] | null; maxRest?: undefined } | { schedule?: undefined; maxRest: number }

/**
 * The streak day by day (days with a workout or cardio), from your first workout to `today` (each entry is the streak at the end of that day).
 * Rest days that keep the streak count toward it. Today only breaks it once it's over: an untrained day today
 * doesn't break it yet.
 */
export function streakTimeline(today: ISODate, workoutDates: Iterable<ISODate>, rule: StreakRule): { date: ISODate; streak: number }[] {
  const trained = new Set(workoutDates)
  if (trained.size === 0) return []
  const out: { date: ISODate; streak: number }[] = []
  const schedule = rule.schedule ?? null
  const isPlannedRest = (d: ISODate) => schedule !== null && (schedule[fromISODate(d).getDay()] ?? null) === null
  let run = 0
  let restInRow = 0
  for (let d = [...trained].sort()[0]!; d <= today; d = addDays(d, 1)) {
    if (trained.has(d)) {
      run++
      restInRow = 0
    } else if (rule.maxRest !== undefined) {
      restInRow++
      if (restInRow <= rule.maxRest) run++
      else if (d !== today) run = 0
    } else if (isPlannedRest(d)) {
      run++
    } else if (d !== today) {
      run = 0
    }
    out.push({ date: d, streak: run })
  }
  return out
}

/** Current streak in days (see `streakTimeline`). */
export function computeStreak(
  today: ISODate,
  workoutDates: Iterable<ISODate>,
  /** 7 entries indexed by `Date#getDay()`; `null` = rest. `null` schedule = no rest days. */
  schedule: (string | null)[] | null,
  /** Rotation plans: untrained days in a row that keep the streak (replaces the schedule's rest days). */
  maxRest?: number,
): number {
  const timeline = streakTimeline(today, workoutDates, maxRest === undefined ? { schedule } : { maxRest })
  return timeline.length ? timeline[timeline.length - 1]!.streak : 0
}
