import type { Sex } from '../db/types'

/*
 * Extra nutrients the user can choose to track, besides calories and macros. Foods store them per 100 g (most
 * foods have none: the built-in Indian foods don't); log entries store them for the portion eaten, frozen when
 * logged, like macros. A missing value means "unknown", never zero.
 */

export type NutrientKey = 'fiber' | 'sugar' | 'satFat' | 'sodium' | 'cholesterol' | 'potassium' | 'calcium' | 'iron' | 'vitaminC' | 'vitaminD'

export type Nutrients = Partial<Record<NutrientKey, number>>

export interface NutrientInfo {
  key: NutrientKey
  label: string
  unit: 'g' | 'mg' | 'µg'
  /** `atLeast`: a target to reach (fibre); `atMost`: a limit to stay under (sodium). */
  goal: 'atLeast' | 'atMost'
  /** Highest believable value per 100 g, to catch typos and AI slips (table salt is ~39,000 mg sodium). */
  max100g: number
  /** Shown with this many decimals. */
  decimals: number
}

export const NUTRIENTS: NutrientInfo[] = [
  { key: 'fiber', label: 'Fibre', unit: 'g', goal: 'atLeast', max100g: 100, decimals: 1 },
  { key: 'sugar', label: 'Sugar', unit: 'g', goal: 'atMost', max100g: 100, decimals: 1 },
  { key: 'satFat', label: 'Saturated fat', unit: 'g', goal: 'atMost', max100g: 100, decimals: 1 },
  { key: 'sodium', label: 'Sodium', unit: 'mg', goal: 'atMost', max100g: 40_000, decimals: 0 },
  { key: 'cholesterol', label: 'Cholesterol', unit: 'mg', goal: 'atMost', max100g: 3_000, decimals: 0 },
  { key: 'potassium', label: 'Potassium', unit: 'mg', goal: 'atLeast', max100g: 10_000, decimals: 0 },
  { key: 'calcium', label: 'Calcium', unit: 'mg', goal: 'atLeast', max100g: 5_000, decimals: 0 },
  { key: 'iron', label: 'Iron', unit: 'mg', goal: 'atLeast', max100g: 200, decimals: 1 },
  { key: 'vitaminC', label: 'Vitamin C', unit: 'mg', goal: 'atLeast', max100g: 3_000, decimals: 0 },
  { key: 'vitaminD', label: 'Vitamin D', unit: 'µg', goal: 'atLeast', max100g: 1_000, decimals: 1 },
]

export const NUTRIENT_INFO = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n])) as Record<NutrientKey, NutrientInfo>
export const NUTRIENT_KEYS = NUTRIENTS.map((n) => n.key)

/** On for new users and existing ones after the update. */
export const DEFAULT_TRACKED: NutrientKey[] = ['fiber', 'sugar', 'sodium']

/**
 * Default daily targets / limits for adults: WHO (sugar, saturated fat, sodium, potassium) and ICMR-NIN 2020
 * (fibre, calcium, iron, vitamin C, vitamin D); cholesterol is the long-standing 300 mg guide. General guidance,
 * which the user can change.
 */
export function defaultNutrientTargets(sex: Sex): Record<NutrientKey, number> {
  return {
    fiber: 30,
    sugar: 50,
    satFat: 20,
    sodium: 2000,
    cholesterol: 300,
    potassium: 3500,
    calcium: 1000,
    iron: sex === 'female' ? 29 : 19,
    vitaminC: sex === 'female' ? 65 : 80,
    vitaminD: 15,
  }
}

export interface NutrientTracking {
  tracked: NutrientKey[]
  /** The user's own targets; a missing key uses the default. */
  targets: Nutrients
}

export const DEFAULT_NUTRIENT_TRACKING: NutrientTracking = { tracked: DEFAULT_TRACKED, targets: {} }

/** Targets in effect: the user's where set, otherwise the defaults for their sex. */
export function nutrientTargets(tracking: NutrientTracking, sex: Sex): Record<NutrientKey, number> {
  const defaults = defaultNutrientTargets(sex)
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, tracking.targets[k] ?? defaults[k]])) as Record<NutrientKey, number>
}

const round = (key: NutrientKey, v: number) => {
  const f = 10 ** NUTRIENT_INFO[key].decimals
  return Math.round(v * f) / f
}

/** Nutrients for `grams` of a food given per 100 g. Unknown stays unknown. */
export function scaleNutrients(per100: Nutrients | undefined, grams: number): Nutrients | undefined {
  if (!per100) return undefined
  const f = Math.max(0, grams) / 100
  const out: Nutrients = {}
  for (const k of NUTRIENT_KEYS) {
    const v = per100[k]
    if (v !== undefined) out[k] = round(k, v * f)
  }
  return Object.keys(out).length ? out : undefined
}

/** Per-100 g values implied by a logged portion (when an entry's food no longer exists). */
export function per100NutrientsFromPortion(n: Nutrients | undefined, grams: number): Nutrients | undefined {
  if (!n || grams <= 0) return undefined
  const out: Nutrients = {}
  for (const k of NUTRIENT_KEYS) {
    const v = n[k]
    if (v !== undefined) out[k] = (v * 100) / grams
  }
  return out
}

export interface NutrientTotals {
  total: Record<NutrientKey, number>
  /** Entries with no value for the nutrient (their amount is unknown, not zero). */
  missing: Record<NutrientKey, number>
}

/** Day totals per nutrient, counting how many entries had no value. */
export function sumNutrients(entries: { nutrients?: Nutrients }[]): NutrientTotals {
  const total = {} as Record<NutrientKey, number>
  const missing = {} as Record<NutrientKey, number>
  for (const k of NUTRIENT_KEYS) {
    let t = 0
    let m = 0
    for (const e of entries) {
      const v = e.nutrients?.[k]
      if (v === undefined) m++
      else t += v
    }
    total[k] = round(k, t)
    missing[k] = m
  }
  return { total, missing }
}

/** "18.5", "1,840": the number alone, rounded for the nutrient. */
export function nutrientNumber(key: NutrientKey, value: number): string {
  return round(key, value).toLocaleString('en-IN', { maximumFractionDigits: NUTRIENT_INFO[key].decimals })
}

/** "18.5 g", "1,840 mg", "4.2 µg". */
export function formatNutrient(key: NutrientKey, value: number): string {
  return `${nutrientNumber(key, value)} ${NUTRIENT_INFO[key].unit}`
}

/** Nutrient names an AI might write, lowercased with non-letters removed. */
const NUTRIENT_ALIASES: Record<string, NutrientKey> = {
  fiber: 'fiber',
  fibre: 'fiber',
  dietaryfiber: 'fiber',
  dietaryfibre: 'fiber',
  sugar: 'sugar',
  sugars: 'sugar',
  totalsugars: 'sugar',
  addedsugar: 'sugar',
  addedsugars: 'sugar',
  satfat: 'satFat',
  saturatedfat: 'satFat',
  saturatedfats: 'satFat',
  sodium: 'sodium',
  cholesterol: 'cholesterol',
  potassium: 'potassium',
  calcium: 'calcium',
  iron: 'iron',
  vitaminc: 'vitaminC',
  vitc: 'vitaminC',
  vitamind: 'vitaminD',
  vitd: 'vitaminD',
}

/** "Fibre", "saturated_fat", "Vitamin C" → the nutrient's key; `undefined` for anything else. */
export function nutrientKeyFromName(name: string): NutrientKey | undefined {
  return NUTRIENT_ALIASES[name.toLowerCase().replace(/[^a-z]/g, '')]
}

/** Keeps only known keys with sensible numbers; `undefined` when nothing is left. */
export function cleanNutrients(n: Nutrients | undefined): Nutrients | undefined {
  if (!n) return undefined
  const out: Nutrients = {}
  for (const k of NUTRIENT_KEYS) {
    const v = n[k]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}
