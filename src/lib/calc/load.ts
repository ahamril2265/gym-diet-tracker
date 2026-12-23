import type { Exercise, LoadMode, LoadRule, WorkoutSet } from '../../db/types'
import { round } from '../units'

/*
 * What the number typed for a set means. `WorkoutSet.kg` always stays exactly as typed; volume, records, 1RM and
 * badges use the total worked out here, so changing how you type never looks like getting stronger.
 */

/** Typical empty bars, in kg. EZ and Smith bars vary a lot, so the weight can be changed per exercise. */
const BAR_KG = { barbell: 20, 'ez-bar': 10, smith: 15 } as const

/** Held as one dumbbell, or worked one arm at a time. */
const ONE_DUMBBELL = new Set(['goblet-squat', 'db-row', 'db-swing', 'db-pullover', 'concentration-curl', 'db-overhead-extension', 'db-kickback', 'db-hip-thrust'])
/** Machines loaded with plates on both sides (sled weight unknown, so 0 until set). */
const PLATE_MACHINES = new Set(['leg-press', 'hack-squat', 'pendulum-squat', 'single-leg-press', 'leg-press-calf-raise'])
/** Barbell lifts loaded at one end only. */
const ONE_END = new Set(['t-bar-row', 'landmine-press'])
/** Bars that aren't the usual weight for their kind. */
const OTHER_BAR_KG: Record<string, number> = { 'trap-bar-deadlift': 25 }

/** How an exercise is counted until the user chooses: plates on one side for bars, each dumbbell, else the full weight. */
export function defaultLoadRule(ex: Pick<Exercise, 'id' | 'equipment'>): LoadRule {
  if (ONE_END.has(ex.id)) return { mode: 'total', barKg: 0 }
  if (PLATE_MACHINES.has(ex.id)) return { mode: 'side', barKg: 0 }
  if (ex.equipment === 'barbell' || ex.equipment === 'ez-bar' || ex.equipment === 'smith') return { mode: 'side', barKg: OTHER_BAR_KG[ex.id] ?? BAR_KG[ex.equipment] }
  if (ex.equipment === 'dumbbell' && !ONE_DUMBBELL.has(ex.id)) return { mode: 'each', barKg: 0 }
  return { mode: 'total', barKg: 0 }
}

/** The rule in use for an exercise. */
export const loadRuleOf = (ex: Pick<Exercise, 'id' | 'equipment' | 'load'> | undefined): LoadRule =>
  ex ? (ex.load ?? defaultLoadRule(ex)) : { mode: 'total', barKg: 0 }

/** Weight actually lifted for a typed value. */
export function totalKg(kg: number, rule: LoadRule): number {
  switch (rule.mode) {
    case 'each':
      return kg * 2
    case 'side':
      return kg * 2 + rule.barKg
    case 'plates':
      return kg + rule.barKg
    default:
      return kg
  }
}

/** The number to type under `rule` to lift `total` (never below 0). */
export function typedKg(total: number, rule: LoadRule): number {
  const v = rule.mode === 'each' ? total / 2 : rule.mode === 'side' ? (total - rule.barKg) / 2 : rule.mode === 'plates' ? total - rule.barKg : total
  return Math.max(0, round(v, 2))
}

export const sameRule = (a: LoadRule, b: LoadRule) => a.mode === b.mode && a.barKg === b.barKg

type LoadSet = Pick<WorkoutSet, 'exerciseId' | 'kg' | 'load'>

/** The same sets with `kg` as the total lifted, ready for volume, records and 1RM. A set's own rule wins. */
export function withTotals<T extends LoadSet>(sets: T[], exercises: Map<string, Pick<Exercise, 'id' | 'equipment' | 'load'>>): T[] {
  return sets.map((s) => (s.kg === null ? s : { ...s, kg: totalKg(s.kg, s.load ?? loadRuleOf(exercises.get(s.exerciseId))) }))
}

/** Which of the choices make sense for an exercise's equipment. */
export function loadModesFor(ex: Pick<Exercise, 'equipment' | 'muscle'>): LoadMode[] {
  // Rowers, stairmasters and so on: no weight to count.
  if (ex.muscle === 'cardio' && ex.equipment === 'machine') return ['total']
  switch (ex.equipment) {
    case 'barbell':
    case 'ez-bar':
    case 'smith':
    case 'machine':
      return ['side', 'plates', 'total']
    case 'dumbbell':
    case 'kettlebell':
      return ['each', 'total']
    case 'cable':
      return ['total', 'each']
    default:
      return ['total']
  }
}

const FULL_LABEL: Partial<Record<Exercise['equipment'], string>> = {
  dumbbell: 'One dumbbell only',
  kettlebell: 'One kettlebell only',
  machine: 'Full weight (machine stack)',
  cable: 'Full weight (one stack)',
}

/** What the user types, in words, e.g. "Each dumbbell" or "Plates on one side". */
export function loadModeLabel(mode: LoadMode, ex: Pick<Exercise, 'equipment'>): string {
  if (mode === 'side') return 'Plates on one side'
  if (mode === 'plates') return ex.equipment === 'machine' ? 'Plates on both sides' : 'Plates on both sides, without the bar'
  if (mode === 'each') return ex.equipment === 'kettlebell' ? 'Each kettlebell' : ex.equipment === 'cable' ? 'Each of two stacks' : 'Each dumbbell'
  return FULL_LABEL[ex.equipment] ?? 'Full weight, bar included'
}
