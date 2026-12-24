import type { BodyWeight, ISODate, Workout, WorkoutSet } from '../../db/types'
import { addDays, fromISODate } from '../date'
import { ROTATION_MAX_REST } from './rotation'
import { streakTimeline } from './streak'
import { detectPRs, emptyBests, isCountedSet, volume, withSets, type Bests } from './strength'

/*
 * Achievements are worked out from what's logged, never stored: the same history always gives the same badges and
 * unlock dates, so there's nothing to fake, back up or migrate. Each badge family turns history into a timeline of
 * (date, value) points where value never goes down; a tier unlocks on the first date its goal is reached.
 */

export type AchievementGroup = 'training' | 'strength' | 'nutrition' | 'body'
export type AchievementUnit = 'count' | 'days' | 'weeks' | 'kg' | 'ratio'

export interface AchievementInput {
  today: ISODate
  /** Finished workouts only (`endedAt` set). */
  workouts: Pick<Workout, 'id' | 'date' | 'startedAt' | 'splitDayId'>[]
  sets: Pick<WorkoutSet, 'id' | 'workoutId' | 'exerciseId' | 'date' | 'order' | 'kg' | 'reps' | 'isWarmup' | 'done'>[]
  /** Days with cardio outside a workout: they count for streaks. */
  cardioDates?: ISODate[]
  /** Current split's week (index = `Date#getDay()`, `null` = rest), or `null` with no split. */
  schedule: (string | null)[] | null
  /** Set when the split is a rotation: its routine ids in order (weekday `schedule` is then ignored). */
  rotation?: string[]
  /** Routine ids of rotation plans used before, so their weeks still count. */
  pastRotations?: string[][]
  /** Protein eaten per day with food logged. */
  foodDays: { date: ISODate; protein: number }[]
  water: { date: ISODate; ml: number }[]
  bodyWeights: BodyWeight[]
  measurementDates: ISODate[]
  photoDates: ISODate[]
  /** Used for lift ratios before the first weigh-in. */
  profileWeightKg: number
  proteinTarget: number
  waterGoal: number
}

export interface Badge {
  /** Stable id, e.g. `workouts-50`. */
  id: string
  family: string
  group: AchievementGroup
  title: string
  description: string
  /** 1-based level within the family (Bronze, Silver, Gold, Platinum); 0 for one-off badges. */
  tier: number
  goal: number
  /** Best value so far (capped display is up to the UI). */
  current: number
  unit: AchievementUnit
  unlockedOn: ISODate | null
}

type Point = { date: ISODate; value: number }

interface Family {
  family: string
  group: AchievementGroup
  unit: AchievementUnit
  /** One-off badges have a single goal and tier 0. */
  tiers: { goal: number; title: string; description: string }[]
  single?: boolean
  timeline: (input: AchievementInput) => Point[]
}

export const TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold', 'Platinum'] as const

const BENCH = 'bench-press'
const SQUAT = 'back-squat'
const DEADLIFT = 'deadlift'

const FAMILIES: Family[] = [
  {
    family: 'first-workout',
    group: 'training',
    unit: 'count',
    single: true,
    tiers: [{ goal: 1, title: 'First rep', description: 'Finish your first workout' }],
    timeline: workoutCount,
  },
  {
    family: 'workouts',
    group: 'training',
    unit: 'count',
    tiers: [10, 50, 100, 250].map((goal) => ({ goal, title: 'Regular', description: `Finish ${goal} workouts` })),
    timeline: workoutCount,
  },
  {
    family: 'streak',
    group: 'training',
    unit: 'days',
    tiers: [7, 30, 100].map((goal) => ({ goal, title: 'On a roll', description: `Keep a ${goal}-day streak (training or planned rest)` })),
    timeline: bestStreak,
  },
  {
    family: 'perfect-week',
    group: 'training',
    unit: 'weeks',
    tiers: [1, 4, 12].map((goal) => ({
      goal,
      title: 'Perfect week',
      description: goal === 1 ? 'Do every planned workout in a week' : `Do every planned workout in ${goal} weeks`,
    })),
    timeline: perfectWeeks,
  },
  {
    family: 'prs',
    group: 'strength',
    unit: 'count',
    tiers: [1, 25, 100].map((goal) => ({ goal, title: 'Record breaker', description: goal === 1 ? 'Set a personal record' : `Set ${goal} personal records` })),
    timeline: prCount,
  },
  {
    family: 'volume',
    group: 'strength',
    unit: 'kg',
    tiers: [10_000, 100_000, 1_000_000].map((goal) => ({
      goal,
      title: 'Heavy lifter',
      description: `Lift ${(goal / 1000).toLocaleString('en-IN')} tonnes in total`,
    })),
    timeline: totalVolume,
  },
  {
    family: 'bench-bw',
    group: 'strength',
    unit: 'ratio',
    single: true,
    tiers: [{ goal: 1, title: 'Bench your body weight', description: 'Bench press 1× your body weight for a rep' }],
    timeline: (i) => liftRatio(i, BENCH),
  },
  {
    family: 'squat-bw',
    group: 'strength',
    unit: 'ratio',
    single: true,
    tiers: [{ goal: 1.5, title: 'Squat 1.5×', description: 'Back squat 1.5× your body weight for a rep' }],
    timeline: (i) => liftRatio(i, SQUAT),
  },
  {
    family: 'deadlift-bw',
    group: 'strength',
    unit: 'ratio',
    single: true,
    tiers: [{ goal: 2, title: 'Deadlift 2×', description: 'Deadlift 2× your body weight for a rep' }],
    timeline: (i) => liftRatio(i, DEADLIFT),
  },
  {
    family: 'food-days',
    group: 'nutrition',
    unit: 'days',
    tiers: [7, 30, 100].map((goal) => ({ goal, title: 'Food logger', description: `Log food on ${goal} days` })),
    timeline: (i) => countDays(i.foodDays.map((d) => d.date)),
  },
  {
    family: 'protein-days',
    group: 'nutrition',
    unit: 'days',
    tiers: [7, 30].map((goal) => ({ goal, title: 'Protein on point', description: `Hit your protein target on ${goal} days` })),
    timeline: (i) => countDays(i.foodDays.filter((d) => i.proteinTarget > 0 && Math.round(d.protein) >= i.proteinTarget).map((d) => d.date)),
  },
  {
    family: 'water-days',
    group: 'nutrition',
    unit: 'days',
    tiers: [7, 30].map((goal) => ({ goal, title: 'Hydrated', description: `Reach your water goal on ${goal} days` })),
    timeline: (i) => countDays(i.water.filter((w) => i.waterGoal > 0 && w.ml >= i.waterGoal).map((w) => w.date)),
  },
  {
    family: 'weigh-ins',
    group: 'body',
    unit: 'count',
    tiers: [10, 50].map((goal) => ({ goal, title: 'On the scale', description: `Log your weight ${goal} times` })),
    timeline: (i) => countDays(i.bodyWeights.map((b) => b.date)),
  },
  {
    family: 'first-photo',
    group: 'body',
    unit: 'count',
    single: true,
    tiers: [{ goal: 1, title: 'Picture this', description: 'Take your first progress photo' }],
    timeline: (i) => countDays(i.photoDates),
  },
  {
    family: 'first-measurement',
    group: 'body',
    unit: 'count',
    single: true,
    tiers: [{ goal: 1, title: 'Measured up', description: 'Log your first body measurement' }],
    timeline: (i) => countDays(i.measurementDates),
  },
]

/** Every badge with its progress and unlock date, in display order. */
export function computeAchievements(input: AchievementInput): Badge[] {
  const out: Badge[] = []
  for (const f of FAMILIES) {
    const points = f.timeline(input).filter((p) => p.date <= input.today)
    const current = points.length ? points[points.length - 1]!.value : 0
    f.tiers.forEach((t, i) => {
      out.push({
        id: f.single ? f.family : `${f.family}-${t.goal}`,
        family: f.family,
        group: f.group,
        title: t.title,
        description: t.description,
        tier: f.single ? 0 : i + 1,
        goal: t.goal,
        current,
        unit: f.unit,
        unlockedOn: firstReach(points, t.goal),
      })
    })
  }
  return out
}

/** First date a non-decreasing timeline reaches `goal`. */
export function firstReach(points: Point[], goal: number): ISODate | null {
  for (const p of points) if (p.value >= goal - 1e-9) return p.date
  return null
}

/** Cumulative count of distinct dates. */
function countDays(dates: ISODate[]): Point[] {
  return [...new Set(dates)].sort().map((date, i) => ({ date, value: i + 1 }))
}

function sortedWorkouts(i: AchievementInput) {
  return [...i.workouts].sort((a, b) => a.startedAt - b.startedAt)
}

function workoutCount(i: AchievementInput): Point[] {
  return sortedWorkouts(i).map((w, n) => ({ date: w.date, value: n + 1 }))
}

/** Longest streak so far, day by day, by the same rules as Today's streak (weekday or rotation plan). */
function bestStreak(i: AchievementInput): Point[] {
  const rule = i.rotation ? { maxRest: ROTATION_MAX_REST } : { schedule: i.schedule }
  const points: Point[] = []
  let best = 0
  for (const { date, streak } of streakTimeline(i.today, [...i.workouts.map((w) => w.date), ...(i.cardioDates ?? [])], rule)) {
    if (streak > best) {
      best = streak
      points.push({ date, value: best })
    }
  }
  return points
}

/**
 * Weeks (Monday to Sunday) where every planned workout was done. Weekday plans: every day the split plans
 * training has a workout. Rotation plans, the current one and earlier ones: every routine in the rotation was
 * done that week.
 */
function perfectWeeks(i: AchievementInput): Point[] {
  // Monday → the day the week was completed.
  const weeks = new Map<ISODate, ISODate>()
  const add = (monday: ISODate, on: ISODate) => {
    const known = weeks.get(monday)
    if (!known || on < known) weeks.set(monday, on)
  }
  for (const rotation of [i.rotation ?? [], ...(i.pastRotations ?? [])]) for (const on of rotationWeeks(i, rotation)) add(mondayOf(on), on)
  if (!i.rotation) for (const on of scheduledWeeks(i)) add(mondayOf(on), on)
  return [...weeks.values()].sort().map((date, n) => ({ date, value: n + 1 }))
}

function scheduledWeeks(i: AchievementInput): ISODate[] {
  if (!i.schedule || i.schedule.every((d) => d === null)) return []
  const trained = new Set(i.workouts.map((w) => w.date))
  if (!trained.size) return []
  const first = [...trained].sort()[0]!
  const done: ISODate[] = []
  for (let monday = mondayOf(first); monday <= i.today; monday = addDays(monday, 7)) {
    const planned = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).filter((d) => i.schedule![fromISODate(d).getDay()] !== null)
    if (planned.length && planned.every((d) => trained.has(d))) done.push(planned[planned.length - 1]!)
  }
  return done
}

function rotationWeeks(i: AchievementInput, rotation: string[]): ISODate[] {
  if (!rotation.length) return []
  const byWeek = new Map<ISODate, { done: Set<string>; completedOn?: ISODate }>()
  for (const w of [...i.workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    if (!w.splitDayId || !rotation.includes(w.splitDayId) || w.date > i.today) continue
    const week = byWeek.get(mondayOf(w.date)) ?? { done: new Set<string>() }
    week.done.add(w.splitDayId)
    if (!week.completedOn && week.done.size === rotation.length) week.completedOn = w.date
    byWeek.set(mondayOf(w.date), week)
  }
  return [...byWeek.values()].flatMap((w) => (w.completedOn ? [w.completedOn] : []))
}

function mondayOf(iso: ISODate): ISODate {
  return addDays(iso, -((fromISODate(iso).getDay() + 6) % 7))
}

/** PRs set over time, replaying history workout by workout (same rules as the workout summary). */
function prCount(i: AchievementInput): Point[] {
  const setsByWorkout = groupBy(i.sets, (s) => s.workoutId)
  const bests = new Map<string, Bests>()
  const points: Point[] = []
  let total = 0
  for (const w of sortedWorkouts(i)) {
    const own = setsByWorkout.get(w.id) ?? []
    let found = 0
    for (const [exerciseId, sets] of groupBy(own, (s) => s.exerciseId)) {
      const ordered = [...sets].sort((a, b) => a.order - b.order)
      const before = bests.get(exerciseId) ?? emptyBests()
      found += detectPRs(before, ordered).size
      bests.set(exerciseId, withSets(before, ordered))
    }
    if (found) {
      total += found
      points.push({ date: w.date, value: total })
    }
  }
  return points
}

function totalVolume(i: AchievementInput): Point[] {
  const setsByWorkout = groupBy(i.sets, (s) => s.workoutId)
  let total = 0
  return sortedWorkouts(i).map((w) => {
    total += volume(setsByWorkout.get(w.id) ?? [])
    return { date: w.date, value: total }
  })
}

/** Best (kg lifted ÷ body weight that day) for one exercise; body weight = latest weigh-in on or before the set. */
function liftRatio(i: AchievementInput, exerciseId: string): Point[] {
  const finished = new Set(i.workouts.map((w) => w.id))
  const weights = [...i.bodyWeights].sort((a, b) => a.date.localeCompare(b.date))
  const bodyOn = (date: ISODate) => {
    let kg = weights[0]?.kg ?? i.profileWeightKg
    for (const b of weights) if (b.date <= date) kg = b.kg
    return kg
  }
  const sets = i.sets
    .filter((s) => s.exerciseId === exerciseId && finished.has(s.workoutId) && isCountedSet(s) && s.kg! > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const points: Point[] = []
  let best = 0
  for (const s of sets) {
    const bw = bodyOn(s.date)
    if (bw <= 0) continue
    const ratio = s.kg! / bw
    if (ratio > best) {
      best = ratio
      // Rounded down so 0.996× never shows as (or unlocks) 1×.
      points.push({ date: s.date, value: Math.floor(ratio * 100) / 100 })
    }
  }
  return points
}

function groupBy<T>(items: T[], key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const t of items) {
    const k = key(t)
    const list = m.get(k)
    if (list) list.push(t)
    else m.set(k, [t])
  }
  return m
}
