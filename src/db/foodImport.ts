import { scaleMacros } from '../lib/calc/nutrition'
import type { ImportedFood } from '../lib/foodImport'
import { scaleNutrients } from '../lib/nutrients'
import { db } from './db'
import { addLog, saveFood } from './food'
import type { ISODate, Meal } from './types'

/** What to do with one imported food, as chosen in the preview. */
export interface FoodImportChoice {
  food: ImportedFood
  /** `existing`: use the library food it matched (unchanged); `ai`: save the AI's numbers as a food; `none`: don't save. */
  save: 'existing' | 'ai' | 'none'
  /** Log the eaten portion to this meal, or `null` not to log. */
  logTo: Meal | null
}

export interface FoodImportSummary {
  saved: number
  logged: number
}

/**
 * Saves an AI import. New foods are marked as AI estimates (source "ai"); an AI version of a food you already have
 * gets " (AI)" added to its name so both stay easy to tell apart. Eaten portions are logged with macros and nutrients
 * from whichever food is used (with "use mine", the AI fills only nutrients your food lacks; the food itself isn't
 * changed), frozen like any entry. A portion logged without saving keeps its own snapshot.
 */
export async function importFoods(choices: FoodImportChoice[], date: ISODate): Promise<FoodImportSummary> {
  let saved = 0
  let logged = 0
  await db.transaction('rw', db.foods, db.foodLogs, async () => {
    for (const { food, save, logTo } of choices) {
      let foodId: string | null = null
      let per100g = food.per100g
      let nutrients = food.nutrients
      let name = food.name

      if (save === 'existing' && food.match) {
        const existing = (await db.foods.get(food.match.id)) ?? food.match
        foodId = existing.id
        per100g = existing.per100g
        // Your food's own values win; nutrients it doesn't have (built-in foods have none) come from the AI.
        nutrients = food.nutrients || existing.nutrients ? { ...food.nutrients, ...existing.nutrients } : undefined
        name = existing.name
      } else if (save === 'ai') {
        name = food.match ? `${food.name} (AI)` : food.name
        foodId = await saveFood({
          name,
          per100g: food.per100g,
          ...(food.nutrients ? { nutrients: food.nutrients } : {}),
          servings: food.servings,
          source: 'ai',
        })
        saved++
      }

      if (logTo && food.eaten) {
        const scaled = scaleNutrients(nutrients, food.eaten.grams)
        await addLog({
          date,
          meal: logTo,
          foodId,
          name,
          portionLabel: food.eaten.portionLabel,
          grams: food.eaten.grams,
          macros: scaleMacros(per100g, food.eaten.grams),
          ...(scaled ? { nutrients: scaled } : {}),
          serving: { label: food.eaten.servingLabel, grams: food.eaten.servingGrams, qty: food.eaten.qty },
          ...(save !== 'existing' ? { aiScan: true } : {}),
        })
        logged++
      }
    }
  })
  return { saved, logged }
}
