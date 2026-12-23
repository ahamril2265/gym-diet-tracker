import { NON_MUSCLE_GROUPS } from '../../db/seed/exercises'
import type { Exercise, ISODate, LoadRule, WeightUnit } from '../../db/types'
import { daysBetween } from '../date'
import { formatWeightValue } from '../format'
import { round, weightToKg } from '../units'
import { totalKg } from './load'
import { loadPlates, plateBarKg } from './plates'
import { isCountedSet, type SetLike } from './strength'

/*
 * "What to lift today": add reps until every set reaches the top of the range, then add weight and start again at the
 * bottom; after two sessions below the range, take about 10% off. All weights here are as typed (see load.ts).
 */

export interface RepTarget {
  sets: number
  repMin: number
  repMax: number
}

export interface LoggedSet {
  kg: number
  reps: number
}

/** The ticked working sets, as plain numbers. */
export const loggedSets = (sets: SetLike[]): LoggedSet[] => sets.flatMap((s) => (isCountedSet(s) ? [{ kg: s.kg, reps: s.reps }] : []))

/** One earlier session of an exercise: its ticked working sets and what was planned that day. */
export interface PastSession {
  date: ISODate
  target: RepTarget
  sets: LoggedSet[]
}

export interface Suggestion {
  kind: 'up' | 'down' | 'reps' | 'again' | 'finish' | 'range' | 'break'
  title: string
  reason: string
  /** Numbers for each working set; further sets repeat the last one. */
  sets: LoggedSet[]
}

/** After this long without the exercise, start from last time's numbers instead of adding to them. */
const BREAK_DAYS = 21
const TIMED_STEP_SEC = 5

/**
 * Smallest sensible change to the typed number, in kg. Light weights move in smaller steps; plate-loaded ones in steps
 * the gym's `plates` (in `unit`) can make.
 */
export function weightStep(ex: Pick<Exercise, 'id' | 'equipment'>, rule: LoadRule, kg: number, unit: WeightUnit, plates?: number[]): number {
  const metric = unit === 'kg'
  const lighterThan = (limitKg: number) => totalKg(kg, rule) < limitKg
  let step: number // of the total, except for dumbbells and kettlebells: of each one
  switch (ex.equipment) {
    case 'dumbbell':
      step = kg < 10 ? (metric ? 1 : 2.5) : metric ? 2 : 5
      return weightToKg(step, unit)
    case 'kettlebell':
      return weightToKg(metric ? 4 : 5, unit)
    case 'machine':
    case 'cable':
      step = lighterThan(25) ? (metric ? 2.5 : 5) : metric ? 5 : 10
      break
    default:
      step = metric ? 2.5 : 5
  }
  if (plates?.length && plateBarKg(ex, rule) !== null) step = loadPlates(step / 2, plates).above.perSide * 2
  return weightToKg(rule.mode === 'side' || rule.mode === 'each' ? step / 2 : step, unit)
}

const average = (sets: LoggedSet[]) => sets.reduce((sum, s) => sum + s.reps, 0) / sets.length
const isBelow = (s: PastSession) => average(s.sets) < s.target.repMin
const topKg = (s: PastSession) => Math.max(...s.sets.map((x) => x.kg))
const rangeText = (t: RepTarget) => (t.repMin === t.repMax ? `${t.repMin}` : `${t.repMin}–${t.repMax}`)

/**
 * What to do today, from the latest earlier sessions (newest first). `null` for cardio and mobility, or with nothing
 * logged yet. Each session is judged by its own planned range, since a lift can have another range on another day.
 */
export function suggestNext(input: {
  exercise: Pick<Exercise, 'id' | 'name' | 'muscle' | 'equipment'>
  rule: LoadRule
  target: RepTarget
  unit: WeightUnit
  /** Plates the gym has, in `unit`. */
  plates?: number[]
  today: ISODate
  sessions: PastSession[]
}): Suggestion | null {
  const { exercise, rule, target, unit, today } = input
  const [last, before] = input.sessions.filter((s) => s.sets.length > 0)
  if (!last || NON_MUSCLE_GROUPS.has(exercise.muscle)) return null

  const timed = /\(seconds/i.test(exercise.name)
  const count = timed ? 'seconds' : 'reps'
  const inc = timed ? TIMED_STEP_SEC : 1
  const avg = average(last.sets)
  const allAtTop = last.sets.every((s) => s.reps >= target.repMax)
  const weightless = last.sets.every((s) => totalKg(s.kg, rule) <= 0)

  const moreReps = last.sets.map((s) => ({ kg: s.kg, reps: Math.max(s.reps, Math.min(s.reps + inc, target.repMax)) }))
  const moreTitle = timed ? `Go ${TIMED_STEP_SEC} seconds longer` : 'One more rep'

  /** Every set moved by whole weight steps, restarting at the bottom of the range. */
  const moved = (steps: (s: LoggedSet, step: number) => number): LoggedSet[] =>
    last.sets.map((s) => {
      const step = weightStep(exercise, rule, s.kg, unit, input.plates)
      return { kg: Math.max(0, round(s.kg + steps(s, step) * step, 4)), reps: target.repMin }
    })
  const inSteps = (s: LoggedSet, step: number, totalChange: number) => totalChange / (totalKg(s.kg + step, rule) - totalKg(s.kg, rule))
  const changeTitle = (sets: LoggedSet[]) => {
    const deltas = sets.map((s, i) => round(s.kg - last.sets[i]!.kg, 4))
    const d = deltas[0]!
    const word = d > 0 ? 'Add' : 'Drop'
    if (deltas.some((x) => Math.abs(x - d) > 0.01)) return d > 0 ? 'A bit more weight on every set' : 'Drop about 10% on every set'
    const per = rule.mode === 'side' ? ' per side' : rule.mode !== 'each' ? '' : exercise.equipment === 'dumbbell' ? ' per dumbbell' : exercise.equipment === 'kettlebell' ? ' per kettlebell' : ' on each side'
    return `${word} ${formatWeightValue(Math.abs(d), unit)} ${unit}${per}`
  }

  const days = daysBetween(last.date, today)
  const afterBreak = days >= BREAK_DAYS
  const breakSuggestion = (): Suggestion => ({
    kind: 'break',
    title: 'Repeat last time',
    reason: `It’s been ${Math.floor(days / 7)} weeks since you did this. Settle back in before adding more.`,
    sets: last.sets.map((s) => ({ ...s })),
  })

  if (weightless) {
    if (afterBreak) return breakSuggestion()
    return allAtTop
      ? {
          kind: 'reps',
          title: moreTitle,
          reason: `You reached ${target.repMax} ${count} on every set. Keep adding, or pick a harder version.`,
          sets: last.sets.map((s) => ({ kg: s.kg, reps: s.reps + inc })),
        }
      : { kind: 'reps', title: moreTitle, reason: `Work towards ${target.repMax} ${count} on every set.`, sets: moreReps }
  }

  // Another rep range than last time, and last time's reps don't fit it: estimate the weight for the new range.
  const otherRange = last.target.repMin !== target.repMin || last.target.repMax !== target.repMax
  if (otherRange && (avg < target.repMin || last.sets.every((s) => s.reps > target.repMax))) {
    const factor = Math.min(1.2, (1 + avg / 30) / (1 + target.repMax / 30))
    const lighter = avg < target.repMin
    const sets = moved((s, step) => {
      const n = inSteps(s, step, totalKg(s.kg, rule) * (factor - 1))
      return lighter ? Math.round(n) : Math.floor(n + 1e-9)
    })
    // Rounded to nothing: the usual rules below handle it.
    if (lighter ? sets.some((s, i) => s.kg < last.sets[i]!.kg) : !afterBreak && sets.every((s, i) => s.kg > last.sets[i]!.kg)) {
      return {
        kind: 'range',
        title: lighter ? 'Lighter, for more reps' : 'Heavier, for fewer reps',
        reason: `Today’s plan is ${rangeText(target)} reps; last time you averaged ${round(avg, 0)}. This is an estimate, so adjust it if it feels wrong.`,
        sets,
      }
    }
  }

  if (afterBreak) return breakSuggestion()

  if (allAtTop) {
    if (last.sets.length < last.target.sets) {
      return {
        kind: 'finish',
        title: 'Same weight, every set',
        reason: `You did ${last.sets.length} of ${last.target.sets} sets last time. Finish them all, then add weight.`,
        sets: last.sets.map((s) => ({ kg: s.kg, reps: target.repMax })),
      }
    }
    const sets = moved(() => 1)
    return {
      kind: 'up',
      title: changeTitle(sets),
      reason: `You reached ${target.repMax} ${count} on every set. Start again at ${target.repMin}.`,
      sets,
    }
  }

  if (isBelow(last)) {
    // A weight that was already lowered gets its own second try.
    if (before && isBelow(before) && topKg(last) >= topKg(before) - 0.01) {
      const sets = moved((s, step) => -Math.max(1, Math.round(inSteps(s, step, totalKg(s.kg, rule) * 0.1))))
      if (sets.every((s, i) => s.kg < last.sets[i]!.kg)) {
        return {
          kind: 'down',
          title: changeTitle(sets),
          reason: 'You averaged fewer reps than planned two sessions running. Build back up from here.',
          sets,
        }
      }
    }
    return {
      kind: 'again',
      title: 'Same weight again',
      reason: `Last time you averaged fewer than ${last.target.repMin} ${count}. Try for one more on each set.`,
      sets: moreReps,
    }
  }

  return {
    kind: 'reps',
    title: timed ? moreTitle : 'Same weight, one more rep',
    reason: `Reach ${target.repMax} ${count} on every set, then add weight.`,
    sets: moreReps,
  }
}
