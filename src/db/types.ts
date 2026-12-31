import type { NutrientTracking, Nutrients } from '../lib/nutrients'
import type { ToneId } from '../lib/tones'
import type { ThemePref } from '../theme/theme'

/** Local calendar date, `YYYY-MM-DD`. Every day-based table is keyed/indexed by this. */
export type ISODate = string

export type Sex = 'male' | 'female'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
export type GoalMode = 'bulk' | 'cut' | 'recomp'
export type WeightUnit = 'kg' | 'lb'
export type LengthUnit = 'cm' | 'in'

export interface Macros {
  kcal: number
  protein: number
  carbs: number
  fat: number
}

export type MacroTargets = Macros

/** Singleton row, id is always `'me'`. Body values are always stored metric. */
export interface Profile {
  id: 'me'
  name: string
  sex: Sex
  age: number
  heightCm: number
  /** Latest known body weight; kept in sync with the newest `bodyWeights` entry. */
  weightKg: number
  activity: ActivityLevel
  goal: GoalMode
  createdAt: number
  updatedAt: number
}

export type TargetsOrigin = {
  /** When they were applied. */
  at: number
  /** Short reason, shown with the targets. */
  reason: string
} & (
  | { by: 'ai' }
  /** Suggested from the food log and weight trend. `gap`: kcal from maintenance they aim for. */
  | { by: 'learned'; gap: number }
)

export interface ReminderSetting {
  enabled: boolean
  /** `HH:mm`, local time */
  time: string
}

/** Singleton row, id is always `'app'`. */
/** An alert sound: one of the app's tones, the phone's default, a sound picked from the phone (Android), or none. */
export interface SoundChoice {
  id: ToneId | 'default' | 'phone' | 'silent'
  /** For `phone`: Android's address of the sound, and its name. */
  uri?: string
  name?: string
}

export interface SoundSettings {
  rest: SoundChoice
  /** 0–1, for the sound played with the app open. */
  restVolume: number
  restVibrate: boolean
  reminder: SoundChoice
}

export interface Settings {
  id: 'app'
  onboarded: boolean
  /** `null` means "use the calculated targets". */
  targetsOverride: MacroTargets | null
  /** Set when the custom targets came from an AI answer or a suggestion (cleared by any manual change or reset). */
  targetsOrigin: TargetsOrigin | null
  /** Weekly suggestions from the food log and weight trend. `lastAt`: when targets last changed or one was declined. */
  targetCheck: { enabled: boolean; lastAt: ISODate | null }
  activeSplitId: string | null
  restCompoundSec: number
  restAccessorySec: number
  weightUnit: WeightUnit
  lengthUnit: LengthUnit
  waterGoalMl: number
  geminiApiKey: string | null
  /** When the user agreed to meal/label photos being sent to Google Gemini; `null` = not (or withdrawn). */
  aiConsentAt: number | null
  /** When the user confirmed they're 18 or older (required by Google's Gemini terms). */
  adultConfirmedAt: number | null
  /** Android app: the user linked Health Connect (watch data). Permissions themselves live in Android. */
  watchLinked: boolean
  reminders: {
    workout: ReminderSetting
    weighIn: ReminderSetting
    water: ReminderSetting
  }
  /** Bumped when a seed list changes so new built-in items get added on next launch. */
  seedVersions: Record<string, number>
  /** Extra nutrients the user tracks (fibre, sodium…) and their own daily targets. */
  nutrientTracking: NutrientTracking
  sounds: SoundSettings
  theme: ThemePref
  /** Weight plates the gym has, in each unit. */
  plates: Record<WeightUnit, number[]>
  plans: PlanLine
  /** Built-in plans the user deleted from the list (ids of `SPLIT_TEMPLATES`). */
  hiddenTemplates: string[]
  /** Cardio minutes to reach each week; hard minutes count double. */
  cardioGoalMin: number
  /** Steps to reach each day (Android app with Health Connect). */
  stepGoal: number
}

/** Rotation plans around the active one (db/plan.ts). */
export interface PlanLine {
  /** Lined up after the active plan, next first (ids of `splits`). */
  queue: string[]
  /** A finished plan goes to the end of the line, so the list repeats. */
  repeat: boolean
  /** The last change of plan, until another workout is finished. `workoutId`: the one that ended the plan, if one did. */
  change: { workoutId: string | null; from: string; to: string } | null
  /** Routine ids of rotation plans used before, so their full weeks still count for badges. */
  past: string[][]
  /** How the plan that was deleted last counted rest days: streaks go on by that while there is no plan. */
  rest?: Pick<Split, 'mode' | 'schedule'>
}

export type Muscle =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'traps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'abs'
  /** Not a muscle: conditioning work. Logged with reps = seconds or minutes, as the exercise name says, and kg left empty. */
  | 'cardio'
  /** Not a muscle: mobility drills and holds. Logged with reps = seconds or minutes, as the exercise name says, and kg left empty. */
  | 'mobility'

export type Equipment =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'cable'
  | 'bodyweight'
  | 'ez-bar'
  | 'kettlebell'
  | 'smith'
  | 'band'

export interface Exercise {
  id: string
  name: string
  muscle: Muscle
  equipment: Equipment
  isCompound: boolean
  custom: boolean
  /**
   * Exercise ids the user picked as stand-ins (custom exercises). Built-in alternatives live in code
   * (seed/alternatives.ts), not here. Not indexed, so adding it needed no schema change.
   */
  alternatives?: string[]
  /** How the weight typed for this exercise is counted; missing = the default for its equipment (lib/calc/load.ts). */
  load?: LoadRule
}

/** What a typed weight means: the full weight, each of two dumbbells, plates on one side, or all plates without the bar. */
export type LoadMode = 'total' | 'each' | 'side' | 'plates'

export interface LoadRule {
  mode: LoadMode
  /** Empty bar or sled, added for `side` and `plates`. */
  barKg: number
}

export interface SplitExercise {
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  /** First of a superset: done back to back with the next exercise (see lib/calc/superset.ts). */
  withNext?: boolean
}

/**
 * A split is a weekly plan. `schedule` has 7 entries indexed like `Date#getDay()`
 * (0 = Sunday … 6 = Saturday); each entry is a `SplitDay.id` or `null` for a rest day.
 */
export interface Split {
  id: string
  name: string
  schedule: (string | null)[]
  /**
   * How routines are planned: `week` (default) follows `schedule`; `rotation` does the days in `order`, one after
   * another whenever you train (`schedule` is kept so switching back restores it). Missing = `week`.
   */
  mode?: PlanMode
  /** Rotation plans: how many rotations until the next plan in line; missing or `null` = no limit. */
  rotations?: number | null
  /** Rotations finished so far. */
  rotationsDone?: number
  /** The workout that completed the last rotation. */
  lastCounted?: string
  /**
   * Routines done or skipped in this rotation, in any order; the rest are still to do. Missing = worked out from
   * past workouts (a new plan, or one from before this was kept).
   */
  round?: RoundEntry[]
  /** `round` just before the workout in `lastCounted`, to go back to if that workout is deleted. */
  lastRound?: RoundEntry[]
  /** When it took over from the plan before it. Workouts before that don't decide what's up next. */
  since?: number
  createdAt: number
}

export type PlanMode = 'week' | 'rotation'

export interface RoundEntry {
  /** `SplitDay.id` */
  dayId: string
  /** The workout it was done in; `null` = skipped. */
  workoutId: string | null
}

export interface SplitDay {
  id: string
  splitId: string
  name: string
  order: number
  exercises: SplitExercise[]
}

export interface Workout {
  id: string
  date: ISODate
  splitDayId: string | null
  /** Snapshot of the day name ("Push") so history survives split edits. */
  name: string
  startedAt: number
  endedAt: number | null
  notes: string
  /** Exercise ids in session order (drives "Up next"). */
  exerciseOrder: string[]
  exerciseNotes: Record<string, string>
  /** Planned sets/reps per exercise (from the split day, or defaults for added exercises). */
  targets: Record<string, { sets: number; repMin: number; repMax: number }>
  /** Supersets, as pairs of exercise ids (missing = none). */
  pairs?: [string, string][]
}

export interface WorkoutSet {
  id: string
  workoutId: string
  exerciseId: string
  /** Denormalised from the workout for fast history queries. */
  date: ISODate
  order: number
  /** `null` until entered. Stored in kg exactly as typed; lib/calc/load.ts works out the total lifted. */
  kg: number | null
  /** Only when this set was typed under a different rule than its exercise uses now. */
  load?: LoadRule
  reps: number | null
  isWarmup: boolean
  done: boolean
  rpe?: number
  completedAt?: number
  /** Cardio in minutes: distance covered, and the treadmill's incline in %. */
  km?: number
  incline?: number
}

export type CardioKind = 'walk' | 'run' | 'cycle' | 'stairs' | 'row' | 'elliptical' | 'swim' | 'rope' | 'sport' | 'other'
export type CardioEffort = 'easy' | 'moderate' | 'hard'

/** Cardio done outside a workout. */
export interface CardioLog {
  id: string
  date: ISODate
  /** When it was logged; `null` for entries added for an earlier day. */
  at: number | null
  kind: CardioKind
  minutes: number
  effort: CardioEffort
  km?: number
  /** % */
  incline?: number
  note?: string
}

export interface Serving {
  label: string
  grams: number
}

export type FoodSource = 'local' | 'off' | 'ai' | 'custom'

export interface Food {
  id: string
  name: string
  brand?: string
  per100g: Macros
  /** Extra nutrients per 100 g, where known (a missing value is unknown, not zero). */
  nutrients?: Nutrients
  servings: Serving[]
  source: FoodSource
  barcode?: string
  /** Seed values from IFCT 2017 / NIN tables are estimates. */
  approximate?: boolean
  imageUrl?: string
  packQuantity?: string
  aliases?: string[]
  updatedAt: number
}

export type Meal = 'breakfast' | 'lunch' | 'snacks' | 'dinner'

export interface FoodLog {
  id: string
  date: ISODate
  meal: Meal
  /** `null` when the item only exists as an inline snapshot (e.g. an AI scan). */
  foodId: string | null
  name: string
  /** Human label for the portion, e.g. "2 roti" or "1.5 katori". */
  portionLabel: string
  grams: number
  /** How the portion was chosen, so editing reopens the same serving and quantity. */
  serving?: { label: string; grams: number; qty: number }
  /** Macros for this portion, frozen at log time. */
  macros: Macros
  /** Extra nutrients for this portion, where the food had them; frozen at log time like macros. */
  nutrients?: Nutrients
  aiScan?: boolean
  createdAt: number
}

export interface BodyWeight {
  date: ISODate
  kg: number
}

export type MeasurementSite =
  | 'chest'
  | 'waist'
  | 'hips'
  | 'arm'
  | 'forearm'
  | 'thigh'
  | 'calf'
  | 'neck'
  | 'shoulders'

export interface Measurement {
  id: string
  date: ISODate
  site: MeasurementSite
  cm: number
}

export type PhotoPose = 'front' | 'side' | 'back'

export interface ProgressPhoto {
  id: string
  date: ISODate
  pose: PhotoPose
  blob: Blob
  /** Small JPEG for the grid, so a screen of thumbnails doesn't decode full photos. Added lazily for older photos. */
  thumb?: Blob
  createdAt: number
}

export interface WaterEntry {
  id: string
  ml: number
  /** When it was logged; `null` for days first counted in glasses. */
  at: number | null
}

/** One day's drinks. */
export interface WaterLog {
  date: ISODate
  entries: WaterEntry[]
}
