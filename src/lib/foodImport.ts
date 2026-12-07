import type { Food, Macros, Meal, Serving } from '../db/types'
import { extractJson, isObject } from './aiJson'
import { MEALS, portionLabel } from './calc/nutrition'
import { kcalFromMacros } from './calc/targets'
import { NUTRIENT_INFO, type NutrientKey, type Nutrients } from './nutrients'

/*
 * Importing food nutrition written by an AI chat. The app gives the user a prompt listing the exact fields (per 100 g
 * macros plus the nutrients they track); the user describes their food to any AI and pastes the reply back. All pure:
 * find the JSON, check every number, and spot foods already in the library.
 */

export const FOOD_IMPORT_FORMAT = 'gym-diet-tracker/foods@1'

export const FOOD_LIMITS = { foods: 30, name: 60, servings: 6, servingGrams: [1, 2000] } as const

/** How a nutrient is described to the AI (unit and what to count). */
const PROMPT_NOTES: Record<NutrientKey, string> = {
  fiber: 'dietary fibre, g',
  sugar: 'total sugars, g',
  satFat: 'saturated fat, g',
  sodium: 'sodium, mg (not salt: sodium mg = salt g × 400)',
  cholesterol: 'cholesterol, mg',
  potassium: 'potassium, mg',
  calcium: 'calcium, mg',
  iron: 'iron, mg',
  vitaminC: 'vitamin C, mg',
  vitaminD: 'vitamin D, µg (not IU: µg = IU ÷ 40)',
}

/** The prompt to paste into any AI chat. It asks for exactly the nutrients the user tracks. */
export function buildFoodImportPrompt(tracked: NutrientKey[]): string {
  const extraKeys = tracked.map((k) => `     - "${k}": ${PROMPT_NOTES[k]}`).join('\n')
  const example: Record<string, number> = { kcal: 165, protein: 14, carbs: 5, fat: 10 }
  const exampleValues: Partial<Record<NutrientKey, number>> = { fiber: 1.2, sugar: 2.1, satFat: 3, sodium: 380, cholesterol: 60, potassium: 290, calcium: 30, iron: 1.1, vitaminC: 4, vitaminD: 0.1 }
  for (const k of tracked) example[k] = exampleValues[k]!
  const per100 = Object.entries(example)
    .map(([k, v]) => `"${k}": ${v}`)
    .join(', ')

  return `You're helping me log food in my nutrition tracker app. I'll import your answer into the app.

MY FOOD (I've filled this in):
- What I ate or want to save: [e.g. home-made chicken curry; 2 roti; a café paneer wrap; a recipe with ingredients]
- How much (if I ate it): [e.g. 1.5 katori, 2 roti, 250 g]
- Which meal (if I ate it): [breakfast / lunch / snacks / dinner]
- Anything that helps: [e.g. cooked in 2 tbsp oil, restaurant portion, brand name]

First give your estimate with a short explanation. Then give the data as JSON for the app, following these rules exactly:

1. Put the JSON in ONE \`\`\`json code block. Only JSON inside it: no comments, no trailing commas, straight double quotes.
2. Use exactly this structure:
{
  "format": "${FOOD_IMPORT_FORMAT}",
  "foods": [
    {
      "name": "Chicken curry (home-style)",
      "per100g": { ${per100} },
      "servings": [ { "label": "katori", "grams": 150 } ],
      "eaten": { "serving": "katori", "quantity": 1.5, "meal": "lunch" },
      "confidence": "medium"
    }
  ]
}
3. One entry per food or dish (up to ${FOOD_LIMITS.foods}). Names at most ${FOOD_LIMITS.name} characters. For a mixed dish, give values per 100 g of the dish as served, not per ingredient.
4. "per100g": all values PER 100 g of the food as eaten:
   - "kcal": energy in kcal (0–900)
   - "protein", "carbs", "fat": grams (0–100 each; together at most 100)
${extraKeys ? `   - and these extra nutrients, where you can estimate them:\n${extraKeys}\n   If you don't know a value, leave that key out. Never write 0 for "unknown".` : '   (no other nutrients needed)'}
5. "servings": 1 to ${FOOD_LIMITS.servings} common portions with their weight in grams (${FOOD_LIMITS.servingGrams[0]}–${FOOD_LIMITS.servingGrams[1]}). Prefer Indian household measures where they fit: katori ≈ 150 g, roti/chapati ≈ 40 g, tablespoon ≈ 15 g, cup ≈ 240 g, piece, slice, glass ≈ 250 g.
6. "eaten": only if I said I ate it. "serving" is one of that food's serving labels or "g"; "quantity" is how many (or grams if "g"); "meal" is breakfast, lunch, snacks or dinner. Leave "eaten" out otherwise.
7. "confidence": "high" (packaged label or standard recipe), "medium" (typical home or restaurant version) or "low" (rough guess).
`
}

export interface ImportedFood {
  name: string
  per100g: Macros
  /** Only nutrients with a value; unknown ones are left out. */
  nutrients?: Nutrients
  servings: Serving[]
  /** How much was eaten, when the reply said so. `meal` is null when it wasn't given. */
  eaten?: { grams: number; qty: number; servingLabel: string; servingGrams: number; portionLabel: string; meal: Meal | null }
  confidence?: 'high' | 'medium' | 'low'
  /** A library food with the same name, if any. */
  match: Food | null
  /** Per-food notes that don't block the import. */
  notes: string[]
}

export type FoodImportResult = { ok: true; foods: ImportedFood[]; warnings: string[] } | { ok: false; errors: string[] }

/** Lowercased name without brackets or punctuation, for spotting the same food: "Dal (home-style)" → "dal". */
export function foodKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Nutrient keys the AI might write, in any case or spelling. */
const NUTRIENT_ALIASES: Record<string, NutrientKey> = {
  fiber: 'fiber',
  fibre: 'fiber',
  dietaryfiber: 'fiber',
  dietaryfibre: 'fiber',
  sugar: 'sugar',
  sugars: 'sugar',
  totalsugars: 'sugar',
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

const MACRO_ALIASES: Record<string, keyof Macros> = {
  kcal: 'kcal',
  calories: 'kcal',
  energy: 'kcal',
  energykcal: 'kcal',
  protein: 'protein',
  proteins: 'protein',
  carbs: 'carbs',
  carbohydrate: 'carbs',
  carbohydrates: 'carbs',
  fat: 'fat',
  fats: 'fat',
  totalfat: 'fat',
}

const MEAL_ALIASES: Record<string, Meal> = { snack: 'snacks', snacks: 'snacks', breakfast: 'breakfast', lunch: 'lunch', dinner: 'dinner' }

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

const r1 = (n: number) => Math.round(n * 10) / 10

export function parseFoodImport(text: string, library: Food[], tracked: NutrientKey[]): FoodImportResult {
  let raw: unknown
  try {
    raw = extractJson(text, 'food data')
  } catch (e) {
    return { ok: false, errors: [(e as Error).message] }
  }
  // A bare list of foods, or a single food object, is accepted too.
  const list = Array.isArray(raw) ? raw : isObject(raw) && Array.isArray(raw.foods) ? raw.foods : isObject(raw) && raw.per100g ? [raw] : null
  if (!list || list.length === 0) return { ok: false, errors: ['No foods found ("foods" should be a list).'] }

  const errors: string[] = []
  const warnings: string[] = []
  if (list.length > FOOD_LIMITS.foods) errors.push(`Too many foods: ${list.length} (at most ${FOOD_LIMITS.foods}).`)

  // Library names, their aliases and each part of a "Roti / Chapati" style name.
  const byKey = new Map<string, Food>()
  for (const f of library) {
    for (const n of [f.name, ...f.name.split('/'), ...(f.aliases ?? [])]) {
      const k = foodKey(n)
      if (k && !byKey.has(k)) byKey.set(k, f)
    }
  }

  const foods: ImportedFood[] = []
  const seen = new Set<string>()
  list.slice(0, FOOD_LIMITS.foods).forEach((item, i) => {
    const label = `Food ${i + 1}`
    if (!isObject(item)) return void errors.push(`${label} isn't an object.`)
    let name = typeof item.name === 'string' ? item.name.trim() : ''
    if (!name) return void errors.push(`${label} has no name.`)
    if (name.length > FOOD_LIMITS.name) name = name.slice(0, FOOD_LIMITS.name).trim()
    const notes: string[] = []

    // Macros and nutrients, from "per100g" (keys in any spelling).
    const per = isObject(item.per100g) ? item.per100g : null
    if (!per) return void errors.push(`"${name}" has no "per100g" values.`)
    const macros: Partial<Macros> = {}
    const nutrients: Nutrients = {}
    let saltG: number | null = null
    const ignored: string[] = []
    for (const [rawKey, rawValue] of Object.entries(per)) {
      const k = rawKey.toLowerCase().replace(/[^a-z]/g, '')
      const v = num(rawValue)
      if (MACRO_ALIASES[k]) {
        if (v === null) errors.push(`"${name}": ${rawKey} isn't a number.`)
        else macros[MACRO_ALIASES[k]] = v
      } else if (NUTRIENT_ALIASES[k]) {
        const key = NUTRIENT_ALIASES[k]
        if (v === null) continue // "unknown", "n/a" and the like: leave it out
        if (!tracked.includes(key)) {
          ignored.push(NUTRIENT_INFO[key].label)
          continue
        }
        const info = NUTRIENT_INFO[key]
        if (v < 0 || v > info.max100g) errors.push(`"${name}": ${info.label} ${v} ${info.unit} per 100 g isn't believable (0–${info.max100g.toLocaleString('en-IN')}).`)
        else nutrients[key] = v
      } else if (k === 'salt' && v !== null) {
        saltG = v
      }
    }
    // Salt instead of sodium: 1 g salt ≈ 400 mg sodium.
    if (saltG !== null && nutrients.sodium === undefined && tracked.includes('sodium') && saltG >= 0 && saltG <= 100) {
      nutrients.sodium = Math.round(saltG * 400)
      notes.push('Sodium worked out from salt.')
    }

    const missingMacros = (['kcal', 'protein', 'carbs', 'fat'] as const).filter((m) => macros[m] === undefined)
    if (missingMacros.length) return void errors.push(`"${name}" is missing ${missingMacros.join(', ')} per 100 g.`)
    const m = macros as Macros
    if (m.kcal < 0 || m.kcal > 900) errors.push(`"${name}": ${m.kcal} kcal per 100 g isn't possible (0–900).`)
    for (const key of ['protein', 'carbs', 'fat'] as const) {
      if (m[key] < 0 || m[key] > 100) errors.push(`"${name}": ${key} ${m[key]} g per 100 g isn't possible (0–100).`)
    }
    if (m.protein + m.carbs + m.fat > 100.5) errors.push(`"${name}": protein + carbs + fat add up to more than 100 g per 100 g.`)

    // The same sum check as the food editor: AIs sometimes get the arithmetic wrong.
    const implied = Math.round(kcalFromMacros(m))
    if (m.kcal > 0 && Math.abs(implied - m.kcal) > Math.max(20, m.kcal * 0.15)) {
      notes.push(`Calories (${Math.round(m.kcal)} kcal) don’t match the macros (${implied} kcal). Check the numbers.`)
    }
    const notGiven = tracked.filter((k) => nutrients[k] === undefined).map((k) => NUTRIENT_INFO[k].label)
    if (notGiven.length) notes.push(`Not given: ${notGiven.join(', ')}.`)
    if (ignored.length) notes.push(`Ignored (not tracked): ${[...new Set(ignored)].join(', ')}.`)

    // Servings.
    const servings: Serving[] = []
    const servingList = Array.isArray(item.servings) ? item.servings : []
    for (const s of servingList.slice(0, FOOD_LIMITS.servings)) {
      if (!isObject(s)) continue
      const sLabel = typeof s.label === 'string' ? s.label.trim().slice(0, 20) : ''
      const grams = num(s.grams)
      if (!sLabel || grams === null || grams < FOOD_LIMITS.servingGrams[0] || grams > FOOD_LIMITS.servingGrams[1]) {
        errors.push(`"${name}": each serving needs a label and ${FOOD_LIMITS.servingGrams[0]}–${FOOD_LIMITS.servingGrams[1]} g.`)
        continue
      }
      if (!servings.some((x) => x.label.toLowerCase() === sLabel.toLowerCase())) servings.push({ label: sLabel, grams: r1(grams) })
    }

    // What was eaten, if the reply said so.
    let eaten: ImportedFood['eaten']
    if (isObject(item.eaten)) {
      const want = typeof item.eaten.serving === 'string' ? item.eaten.serving.trim().toLowerCase() : 'g'
      const qty = num(item.eaten.quantity ?? item.eaten.qty ?? item.eaten.amount)
      const isGrams = ['g', 'gram', 'grams', 'gm'].includes(want)
      const serving = isGrams ? { label: 'g', grams: 1 } : servings.find((s) => s.label.toLowerCase() === want)
      const mealRaw = typeof item.eaten.meal === 'string' ? item.eaten.meal.trim().toLowerCase() : ''
      if (!serving) errors.push(`"${name}": eaten serving "${String(item.eaten.serving)}" isn't one of its servings (or "g").`)
      else if (qty === null || qty <= 0 || qty > (isGrams ? 5000 : 50)) errors.push(`"${name}": eaten quantity should be more than 0 (up to ${isGrams ? '5000 g' : '50'}).`)
      else {
        const grams = r1(serving.grams * qty)
        eaten = {
          grams,
          qty,
          servingLabel: serving.label,
          servingGrams: serving.grams,
          portionLabel: portionLabel(qty, serving.label),
          meal: MEAL_ALIASES[mealRaw] ?? (MEALS.includes(mealRaw as Meal) ? (mealRaw as Meal) : null),
        }
      }
    }

    const confidence = ['high', 'medium', 'low'].includes(String(item.confidence)) ? (item.confidence as ImportedFood['confidence']) : undefined
    if (confidence === 'low') notes.push('The AI marked this as a rough guess.')

    const key = foodKey(name)
    if (seen.has(key)) warnings.push(`"${name}" appears more than once.`)
    seen.add(key)

    foods.push({
      name,
      per100g: { kcal: Math.round(m.kcal), protein: r1(m.protein), carbs: r1(m.carbs), fat: r1(m.fat) },
      ...(Object.keys(nutrients).length ? { nutrients } : {}),
      servings,
      ...(eaten ? { eaten } : {}),
      ...(confidence ? { confidence } : {}),
      match: byKey.get(key) ?? null,
      notes,
    })
  })

  if (errors.length) return { ok: false, errors }
  return { ok: true, foods, warnings }
}
