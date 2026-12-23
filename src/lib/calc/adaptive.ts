import type { BodyWeight, ISODate, MacroTargets, Profile, Settings } from '../../db/types'
import { addDays, daysBetween } from '../date'
import { KCAL_SOFT_FLOOR } from '../targetsImport'
import { bmrMifflinStJeor, calcTargets, GOAL_KCAL_ADJUSTMENT, KCAL_PER_G, tdee } from './targets'

/*
 * Targets that learn: what you really burn = what you ate, minus what your body stored (from your weight trend).
 * Gives at most one small suggestion a week, never below the usual minimums. Pure; nothing changes until accepted.
 */

/** Days looked at, ending yesterday (today's food isn't finished). */
export const WINDOW_DAYS = 28
/** Needed before the first check: about three weeks of steady logging. */
export const NEED = { days: 20, foodDays: 15, weighIns: 4 } as const
/** Most the calories move in one suggestion. */
export const MAX_STEP = 150
/** Smaller differences aren't worth a change. */
const MIN_STEP = 50
const DAYS_BETWEEN_CHECKS = 7
const STALE_WEIGHT_DAYS = 10
/** Energy in a kilogram of body weight gained or lost. */
const KCAL_PER_KG = 7700
/** Day-to-day weight swings from water and food, at least (kg). */
const MIN_WEIGHT_NOISE = 0.5
/** How far off the formula usually is (kcal), and the most doubt accepted in our own estimate. */
const FORMULA_DOUBT = 300

export interface TargetCheckInput {
  profile: Profile
  settings: Pick<Settings, 'targetsOverride' | 'targetsOrigin' | 'targetCheck'>
  /** kcal logged per day; days with nothing logged are left out. */
  eaten: Map<ISODate, number>
  weights: BodyWeight[]
  today: ISODate
}

export type CheckStatus =
  /** Not enough logged yet. */
  | 'collecting'
  /** No recent weigh-in. */
  | 'stale'
  /** Weight readings too few or too jumpy to tell. */
  | 'unclear'
  /** The result is implausibly low or high: food is probably missing, or counted twice. */
  | 'too-low'
  | 'too-high'
  /** Targets changed, or a suggestion declined, less than a week ago. */
  | 'waiting'
  | 'on-track'
  /** Eating less would be next, but not below the safe minimum. */
  | 'at-minimum'
  | 'suggest'

export interface TargetCheck {
  status: CheckStatus
  have: { days: number; foodDays: number; weighIns: number }
  /** Logged days left out because they look half-logged. */
  skipped: number
  current: MacroTargets
  /** Formula maintenance, for comparison. */
  formula: number
  /** How far the targets aim from maintenance, in kcal (negative = below). */
  gap: number
  /** From here on `null` until there's a believable estimate. */
  burn: number | null
  avgEaten: number | null
  kgPerWeek: number | null
  next: MacroTargets | null
  /** When waiting: the next check. */
  nextOn: ISODate | null
}

export function checkTargets({ profile, settings, eaten, weights, today }: TargetCheckInput): TargetCheck {
  const from = addDays(today, -WINDOW_DAYS)
  const bmr = bmrMifflinStJeor(profile)
  const formula = tdee(bmr, profile.activity)
  const current = settings.targetsOverride ?? calcTargets(profile)
  const gap = planGap(profile, settings, formula)

  const logged = [...eaten].filter(([d, kcal]) => d >= from && d < today && kcal > 0)
  // Under half a usual day, or well under what a body burns at rest: something wasn't logged.
  const fullDay = Math.max(0.5 * median(logged.map(([, k]) => k)), 0.6 * bmr)
  const food = logged.filter(([, k]) => k >= fullDay)
  const inWindow = weights.filter((w) => w.date >= from && w.date <= today)
  // A typing slip (7.45 for 74.5) would swamp everything else.
  const mid = median(inWindow.map((w) => w.kg))
  const weighed = inWindow.filter((w) => Math.abs(w.kg - mid) <= 0.06 * mid).sort((a, b) => a.date.localeCompare(b.date))

  const firstFood = food.reduce<ISODate | null>((a, [d]) => (!a || d < a ? d : a), null)
  const firstWeight = weighed[0]?.date
  const start = firstFood && firstWeight ? (firstFood > firstWeight ? firstFood : firstWeight) : today
  const base: TargetCheck = {
    status: 'collecting',
    have: { days: daysBetween(start, today), foodDays: food.length, weighIns: weighed.length },
    skipped: logged.length - food.length,
    current,
    formula: r10(formula),
    gap,
    burn: null,
    avgEaten: null,
    kgPerWeek: null,
    next: null,
    nextOn: null,
  }
  if (base.have.days < NEED.days || food.length < NEED.foodDays || weighed.length < NEED.weighIns) return base
  if (daysBetween(weighed[weighed.length - 1]!.date, today) > STALE_WEIGHT_DAYS) return { ...base, status: 'stale' }

  const avgEaten = food.reduce((s, [, k]) => s + k, 0) / food.length
  const { slope, error } = trend(weighed.map((w) => [daysBetween(from, w.date), w.kg]))
  const doubt = error * KCAL_PER_KG
  if (doubt > FORMULA_DOUBT) return { ...base, status: 'unclear' }

  const measured = avgEaten - slope * KCAL_PER_KG
  if (measured < 0.65 * formula) return { ...base, status: 'too-low' }
  if (measured > 1.5 * formula) return { ...base, status: 'too-high' }

  // The surer the measurement, the less the formula counts.
  const trust = FORMULA_DOUBT ** 2 / (FORMULA_DOUBT ** 2 + doubt ** 2)
  const burn = trust * measured + (1 - trust) * formula
  const known = { ...base, burn: r10(burn), avgEaten: r10(avgEaten), kgPerWeek: slope * 7 }

  const { lastAt } = settings.targetCheck
  if (lastAt && daysBetween(lastAt, today) < DAYS_BETWEEN_CHECKS) return { ...known, status: 'waiting', nextOn: addDays(lastAt, DAYS_BETWEEN_CHECKS) }

  const want = burn + gap
  let kcal = r10(Math.min(Math.max(want, current.kcal - MAX_STEP), current.kcal + MAX_STEP))
  if (Math.abs(want - current.kcal) < MIN_STEP) return { ...known, status: 'on-track' }
  if (kcal < current.kcal) {
    const underweight = profile.weightKg / (profile.heightCm / 100) ** 2 < 18.5
    kcal = Math.max(kcal, KCAL_SOFT_FLOOR[profile.sex])
    if (underweight || current.kcal - kcal < MIN_STEP) return { ...known, status: 'at-minimum' }
  }
  return { ...known, status: 'suggest', next: shiftKcal(current, kcal) }
}

/** What the targets aim for relative to maintenance: the AI's own choice, a learned target's, or the goal mode's. */
function planGap(profile: Profile, { targetsOverride, targetsOrigin }: TargetCheckInput['settings'], formula: number): number {
  if (targetsOrigin?.by === 'learned') return targetsOrigin.gap
  if (targetsOrigin?.by === 'ai' && targetsOverride) return r10(Math.min(500, Math.max(-1000, targetsOverride.kcal - formula)))
  return GOAL_KCAL_ADJUSTMENT[profile.goal]
}

/** New calories with protein kept: carbs take the change, then fat if there are no carbs left to cut. */
export function shiftKcal(t: MacroTargets, kcal: number): MacroTargets {
  const carbs = t.carbs + (kcal - t.kcal) / KCAL_PER_G.carbs
  const fat = carbs < 0 ? t.fat + (carbs * KCAL_PER_G.carbs) / KCAL_PER_G.fat : t.fat
  return { kcal, protein: t.protein, carbs: Math.max(0, Math.round(carbs)), fat: Math.max(0, Math.round(fat)) }
}

/** Straight line through the points: its slope, and how uncertain that slope is. */
function trend(points: [x: number, y: number][]): { slope: number; error: number } {
  const n = points.length
  const mx = points.reduce((s, [x]) => s + x, 0) / n
  const my = points.reduce((s, [, y]) => s + y, 0) / n
  const sxx = points.reduce((s, [x]) => s + (x - mx) ** 2, 0)
  if (sxx === 0) return { slope: 0, error: Infinity }
  const slope = points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / sxx
  const rest = points.reduce((s, [x, y]) => s + (y - my - slope * (x - mx)) ** 2, 0)
  const noise = Math.max(MIN_WEIGHT_NOISE, Math.sqrt(rest / Math.max(1, n - 2)))
  return { slope, error: noise / Math.sqrt(sxx) }
}

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length === 0 ? 0 : s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

const r10 = (v: number) => Math.round(v / 10) * 10
