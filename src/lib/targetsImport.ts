import type { ActivityLevel, GoalMode, MacroTargets, Sex } from '../db/types'
import { extractJson, isObject } from './aiJson'
import { kcalFromMacros } from './calc/targets'
import { NUTRIENT_INFO, nutrientKeyFromName, type NutrientKey, type Nutrients } from './nutrients'

/*
 * Setting daily targets from an AI chat. The app hands the user a prompt with their profile and current targets
 * filled in; they add their goals and paste the AI's reply back. Pure: find the JSON, check it (health first), and
 * return the targets to apply.
 */

export const TARGETS_IMPORT_FORMAT = 'gym-diet-tracker/targets@1'

/** Below this the app refuses: intakes this low need medical supervision. */
export const KCAL_HARD_FLOOR = 1000
/** Usual minimums without medical supervision; going under them warns. */
export const KCAL_SOFT_FLOOR: Record<Sex, number> = { male: 1500, female: 1200 }

const LIMITS = { kcal: 8000, protein: 500, carbs: 1000, fat: 400 } as const

const ACTIVITY_TEXT: Record<ActivityLevel, string> = {
  sedentary: 'Sedentary (desk job, little or no exercise)',
  light: 'Light (exercise 1–3 days a week)',
  moderate: 'Moderate (exercise 3–5 days a week)',
  active: 'Active (hard exercise 6–7 days a week)',
  very_active: 'Very active (physical job plus hard training)',
}

const GOAL_TEXT: Record<GoalMode, string> = { bulk: 'Bulk (small surplus)', cut: 'Cut (deficit)', recomp: 'Recomp (maintenance)' }

/** Units as told to the AI. */
const UNIT_TEXT: Record<NutrientKey, string> = {
  fiber: 'g',
  sugar: 'g (a daily maximum)',
  satFat: 'g (a daily maximum)',
  sodium: 'mg (a daily maximum; not salt)',
  cholesterol: 'mg (a daily maximum)',
  potassium: 'mg',
  calcium: 'mg',
  iron: 'mg',
  vitaminC: 'mg',
  vitaminD: 'µg (not IU: µg = IU ÷ 40)',
}

export interface TargetsPromptInput {
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  activity: ActivityLevel
  goal: GoalMode
  /** The targets in use now (calculated or custom). */
  current: MacroTargets
  /** Maintenance estimate from the app's formula. */
  maintenanceKcal: number
  tracked: NutrientKey[]
  /** Current target for each tracked nutrient. */
  nutrientTargets: Record<NutrientKey, number>
}

const n = (v: number) => Math.round(v).toLocaleString('en-IN')

/** The prompt to paste into any AI chat, with the user's profile and current targets filled in. */
export function buildTargetsPrompt(p: TargetsPromptInput): string {
  const tracked = p.tracked
    .map((k) => `${NUTRIENT_INFO[k].label.toLowerCase()} ${NUTRIENT_INFO[k].goal === 'atMost' ? 'limit' : 'target'} ${n(p.nutrientTargets[k])} ${NUTRIENT_INFO[k].unit}`)
    .join(', ')
  const nutrientRules = p.tracked.length
    ? `4. "nutrients": daily amounts for the nutrients I track, using these keys and units:\n${p.tracked.map((k) => `   - "${k}": ${UNIT_TEXT[k]}`).join('\n')}\n   Leave out any you'd keep as they are.`
    : '4. "nutrients": leave it as {} (I don’t track extra nutrients).'

  return `You're helping me set my daily nutrition targets for my fitness tracker app. I'll import your answer into the app.

ME (filled in by my app):
- ${p.sex === 'male' ? 'Male' : 'Female'}, ${p.age} years, ${n(p.heightCm)} cm, ${Math.round(p.weightKg * 10) / 10} kg
- Activity: ${ACTIVITY_TEXT[p.activity]}
- Goal mode in the app: ${GOAL_TEXT[p.goal]}
- The app's formula (Mifflin-St Jeor) estimates my maintenance at about ${n(p.maintenanceKcal)} kcal a day.
- My current targets: ${n(p.current.kcal)} kcal · ${n(p.current.protein)} g protein · ${n(p.current.carbs)} g carbs · ${n(p.current.fat)} g fat${tracked ? `\n- Nutrients I track: ${tracked}` : ''}

ABOUT ME (I've filled this in):
- My goal and timeline: [e.g. lose 6 kg of fat in 4 months while keeping muscle]
- My training: [e.g. 6 days a week, weights + cardio]
- Diet: [vegetarian / eggetarian / non-vegetarian / Jain / vegan]
- Preferences or dislikes: [e.g. high protein, no whey, loves rice]
- Health notes: [e.g. none; or conditions, medicines, pregnancy]

First explain your recommendation briefly. Then give the targets as JSON for the app, following these rules exactly:

1. Put the JSON in ONE \`\`\`json code block. Only JSON inside it: no comments, no trailing commas, straight double quotes.
2. Use exactly this structure:
{
  "format": "${TARGETS_IMPORT_FORMAT}",
  "daily": { "kcal": 2100, "protein": 150, "carbs": 220, "fat": 65 },
  "nutrients": { ${p.tracked.map((k) => `"${k}": ${n(p.nutrientTargets[k])}`).join(', ')} },
  "reason": "One or two sentences on why"
}
3. "daily": whole numbers per day: "kcal" (calories) and grams of "protein", "carbs" and "fat". Make protein × 4 + carbs × 4 + fat × 9 come within 5% of kcal.
${nutrientRules}
5. Don't go below ${n(KCAL_SOFT_FLOOR.female)} kcal (women) or ${n(KCAL_SOFT_FLOOR.male)} kcal (men) a day unless a doctor supervises; the app won't accept under ${n(KCAL_HARD_FLOOR)} kcal.
6. "reason": at most 300 characters.
`
}

export interface ImportedTargets {
  targets: MacroTargets
  /** Only tracked nutrients the AI gave; the rest keep their current targets. */
  nutrients: Nutrients
  reason: string
  /** Health and arithmetic warnings, shown prominently before applying. */
  warnings: string[]
  /** Smaller notes (ignored or missing values). */
  notes: string[]
}

export type TargetsImportResult = { ok: true; value: ImportedTargets } | { ok: false; errors: string[] }

const MACRO_ALIASES: Record<string, keyof MacroTargets> = {
  kcal: 'kcal',
  calories: 'kcal',
  energy: 'kcal',
  protein: 'protein',
  proteins: 'protein',
  carbs: 'carbs',
  carbohydrate: 'carbs',
  carbohydrates: 'carbs',
  fat: 'fat',
  fats: 'fat',
}

const num = (v: unknown): number | null => {
  const x = typeof v === 'string' ? Number(v.trim().replace(/,/g, '')) : v
  return typeof x === 'number' && Number.isFinite(x) ? x : null
}

const LABEL: Record<keyof MacroTargets, string> = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' }

export function parseTargetsImport(text: string, who: { sex: Sex; weightKg: number }, tracked: NutrientKey[]): TargetsImportResult {
  let raw: unknown
  try {
    raw = extractJson(text, 'targets data')
  } catch (e) {
    return { ok: false, errors: [(e as Error).message] }
  }
  if (!isObject(raw)) return { ok: false, errors: ['The targets data should be a JSON object with "daily".'] }
  const daily = isObject(raw.daily) ? raw.daily : isObject(raw.targets) ? raw.targets : raw

  const errors: string[] = []
  const warnings: string[] = []
  const notes: string[] = []

  const macros: Partial<MacroTargets> = {}
  for (const [key, value] of Object.entries(daily)) {
    const m = MACRO_ALIASES[key.toLowerCase().replace(/[^a-z]/g, '')]
    if (!m) continue
    const v = num(value)
    if (v === null) errors.push(`${LABEL[m]} isn't a number.`)
    else macros[m] = Math.round(v)
  }
  const missing = (['kcal', 'protein', 'carbs', 'fat'] as const).filter((m) => macros[m] === undefined)
  if (missing.length) return { ok: false, errors: [...errors, `Missing ${missing.map((m) => LABEL[m].toLowerCase()).join(', ')} in "daily".`] }
  const t = macros as MacroTargets

  if (t.kcal < KCAL_HARD_FLOOR) {
    errors.push(`${n(t.kcal)} kcal a day is under ${n(KCAL_HARD_FLOOR)}. Intakes that low need medical supervision, so the app won't set them.`)
  } else if (t.kcal > LIMITS.kcal) {
    errors.push(`${n(t.kcal)} kcal a day is more than ${n(LIMITS.kcal)}.`)
  }
  for (const key of ['protein', 'carbs', 'fat'] as const) {
    if (t[key] < 0 || t[key] > LIMITS[key]) errors.push(`${LABEL[key]} should be 0–${LIMITS[key]} g a day (got ${t[key]}).`)
  }

  // Warnings: allowed, but shown before applying.
  if (t.kcal >= KCAL_HARD_FLOOR && t.kcal < KCAL_SOFT_FLOOR[who.sex]) {
    warnings.push(
      `${n(t.kcal)} kcal is below ${n(KCAL_SOFT_FLOOR[who.sex])}, the usual minimum for ${who.sex === 'male' ? 'men' : 'women'} without medical supervision. Please check with a doctor.`,
    )
  }
  const implied = Math.round(kcalFromMacros(t))
  if (Math.abs(implied - t.kcal) > Math.max(100, t.kcal * 0.1)) {
    warnings.push(`The macros add up to ${n(implied)} kcal, not ${n(t.kcal)}. Ask the AI to fix them, or apply and adjust in Targets.`)
  }
  if (who.weightKg > 0) {
    const perKg = t.protein / who.weightKg
    if (perKg > 3.5) warnings.push(`Protein is ${perKg.toFixed(1)} g per kg of body weight, well above the 1.6–2.2 g/kg usually advised.`)
    else if (perKg < 0.8) warnings.push(`Protein is ${perKg.toFixed(1)} g per kg of body weight, below the 0.8 g/kg minimum for adults.`)
  }
  if (t.kcal > 0 && (t.fat * 9) / t.kcal < 0.15) warnings.push(`Fat is only ${Math.round(((t.fat * 9) / t.kcal) * 100)}% of calories; under 15% is unusually low.`)

  // Nutrient targets: tracked ones only.
  const nutrients: Nutrients = {}
  const ignored: string[] = []
  if (isObject(raw.nutrients)) {
    for (const [key, value] of Object.entries(raw.nutrients)) {
      const k = nutrientKeyFromName(key)
      const v = num(value)
      if (!k || v === null) continue
      const info = NUTRIENT_INFO[k]
      if (!tracked.includes(k)) {
        ignored.push(info.label)
        continue
      }
      const max = info.max100g * 10
      if (v <= 0 || v > max) errors.push(`${info.label} target should be more than 0 and at most ${n(max)} ${info.unit} (got ${v}).`)
      else nutrients[k] = Math.round(v * 10) / 10
    }
  }
  if (ignored.length) notes.push(`Not tracked, so ignored: ${ignored.join(', ')}. Switch them on in Me → Nutrients first.`)
  const kept = tracked.filter((k) => nutrients[k] === undefined).map((k) => NUTRIENT_INFO[k].label)
  if (kept.length) notes.push(`Keeping your current targets for: ${kept.join(', ')}.`)

  if (errors.length) return { ok: false, errors }
  const reason = typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 300) : ''
  return { ok: true, value: { targets: t, nutrients, reason, warnings, notes } }
}
