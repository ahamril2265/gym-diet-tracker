import type { CardioEffort, CardioKind, CardioLog, Exercise, ISODate, LengthUnit } from '../db/types'
import { round } from './units'

/** What can be logged, in the order offered. `distance` and `incline`: whether asking for them makes sense. */
export const CARDIO: Record<CardioKind, { label: string; distance: boolean; incline: boolean }> = {
  walk: { label: 'Walk', distance: true, incline: true },
  run: { label: 'Run', distance: true, incline: true },
  cycle: { label: 'Cycling', distance: true, incline: false },
  stairs: { label: 'Stairs', distance: false, incline: false },
  row: { label: 'Rowing', distance: true, incline: false },
  elliptical: { label: 'Elliptical', distance: true, incline: false },
  swim: { label: 'Swimming', distance: true, incline: false },
  rope: { label: 'Jump rope', distance: false, incline: false },
  sport: { label: 'Sport', distance: false, incline: false },
  other: { label: 'Other', distance: true, incline: false },
}
export const CARDIO_KINDS = Object.keys(CARDIO) as CardioKind[]

export const EFFORTS: CardioEffort[] = ['easy', 'moderate', 'hard']
export const EFFORT_LABEL: Record<CardioEffort, string> = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' }
export const EFFORT_HINT: Record<CardioEffort, string> = {
  easy: 'You could sing.',
  moderate: 'You could talk, but not sing.',
  hard: 'Only a few words at a time. Counts double toward your goal.',
}

export const QUICK_MINUTES = [10, 20, 30, 45, 60]
const MAX_MINUTES = 600
const MAX_KM = 500
const MAX_INCLINE = 40

export const CARDIO_GOAL = { min: 30, max: 600, step: 10 }
export const STEP_GOAL = { min: 2000, max: 30_000, step: 500 }

export type CardioDraft = Pick<CardioLog, 'date' | 'kind' | 'minutes' | 'effort' | 'km' | 'incline' | 'note'>

/** Why an entry can't be saved, or `null` when it can. */
export function cardioProblem(d: CardioDraft, today: ISODate): string | null {
  if (!Number.isInteger(d.minutes) || d.minutes < 1) return 'Enter whole minutes, like 30'
  if (d.minutes > MAX_MINUTES) return `One entry can be up to ${MAX_MINUTES} minutes`
  if (d.km !== undefined && !(d.km > 0 && d.km <= MAX_KM)) return 'That distance doesn’t look right'
  if (d.incline !== undefined && !(d.incline > 0 && d.incline <= MAX_INCLINE)) return `Incline can be up to ${MAX_INCLINE}%`
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || d.date > today) return 'Pick today or an earlier day'
  return null
}

// ---------------------------------------------------------------- calories

type ByEffort = Record<CardioEffort, number>

/** Energy used, as multiples of resting (MET), after the Compendium of Physical Activities. */
const MET: Record<Exclude<CardioKind, 'walk' | 'run'>, ByEffort> = {
  cycle: { easy: 4, moderate: 6.8, hard: 8.8 },
  stairs: { easy: 5, moderate: 7, hard: 9 },
  row: { easy: 4.8, moderate: 7, hard: 8.5 },
  elliptical: { easy: 4, moderate: 5, hard: 7 },
  swim: { easy: 5.3, moderate: 7, hard: 9.8 },
  rope: { easy: 8.8, moderate: 11.8, hard: 12.3 },
  sport: { easy: 4, moderate: 7, hard: 9 },
  other: { easy: 3.5, moderate: 5, hard: 8 },
}

/** Speeds assumed without a distance, km/h. */
const SPEED: Record<'walk' | 'run', ByEffort> = {
  walk: { easy: 4, moderate: 5, hard: 6.5 },
  run: { easy: 8, moderate: 10, hard: 12 },
}

/** Rough calories burned. Walking and running go by speed and incline (ACSM's equations), the rest by effort. */
export function cardioKcal(c: Pick<CardioDraft, 'kind' | 'minutes' | 'km' | 'incline'> & { effort: CardioEffort | null }, weightKg: number): number {
  const effort = c.effort ?? 'moderate'
  let met: number
  if (c.kind === 'walk' || c.kind === 'run') {
    const metresPerMin = c.km ? (c.km * 1000) / c.minutes : (SPEED[c.kind][effort] * 1000) / 60
    const grade = (c.incline ?? 0) / 100
    const oxygen = c.kind === 'walk' ? metresPerMin * (0.1 + 1.8 * grade) : metresPerMin * (0.2 + 0.9 * grade)
    met = (oxygen + 3.5) / 3.5
  } else {
    met = MET[c.kind][effort]
  }
  return Math.round((Math.min(met, 20) * weightKg * c.minutes) / 60)
}

// ---------------------------------------------------------------- exercises in a workout

export type CountUnit = 'reps' | 'seconds' | 'minutes'

/** What an exercise's "reps" are, going by its name. */
export function countUnit(ex: Pick<Exercise, 'name'> | undefined): CountUnit {
  const m = /\((seconds|minutes)/i.exec(ex?.name ?? '')
  return m ? (m[1]!.toLowerCase() as CountUnit) : 'reps'
}

/** Cardio logged as a time: it has no weight, and it counts toward the weekly minutes. */
export const isTimedCardio = (ex: Partial<Pick<Exercise, 'name' | 'muscle'>> | undefined): boolean =>
  ex?.muscle === 'cardio' && countUnit({ name: ex.name ?? '' }) !== 'reps'

const KIND_WORDS: [RegExp, CardioKind][] = [
  [/walk|hike/i, 'walk'],
  [/run|jog|treadmill/i, 'run'],
  [/bike|cycl|spin/i, 'cycle'],
  [/stair|step/i, 'stairs'],
  [/\brow/i, 'row'],
  [/ellip|cross.?trainer/i, 'elliptical'],
  [/swim/i, 'swim'],
  [/rope|skipping/i, 'rope'],
]

/** The kind of cardio an exercise is, going by its name. */
export const kindOfExercise = (name: string): CardioKind => KIND_WORDS.find(([words]) => words.test(name))?.[1] ?? 'other'

// ---------------------------------------------------------------- text

const KM_PER_MILE = 1.609344

export const distanceUnit = (unit: LengthUnit) => (unit === 'cm' ? 'km' : 'mi')
export const distanceFromKm = (km: number, unit: LengthUnit) => round(unit === 'cm' ? km : km / KM_PER_MILE, 2)
export const distanceToKm = (v: number, unit: LengthUnit) => round(unit === 'cm' ? v : v * KM_PER_MILE, 3)
export const formatDistance = (km: number, unit: LengthUnit) => `${distanceFromKm(km, unit)} ${distanceUnit(unit)}`

/** "20 min", "30 s" or "8 reps". */
export function formatCount(n: number | string, counts: CountUnit): string {
  return `${n} ${counts === 'minutes' ? 'min' : counts === 'seconds' ? 's' : 'reps'}`
}

/** Whole minutes for totals: "75 min". */
export const formatMinutes = (minutes: number) => `${Math.round(minutes)} min`

/** Distance and incline, where known: "3.5 km · 6%". */
export function cardioExtras(c: { km?: number; incline?: number }, unit: LengthUnit): string {
  return [...(c.km ? [formatDistance(c.km, unit)] : []), ...(c.incline ? [`${c.incline}%`] : [])].join(' · ')
}
