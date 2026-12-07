import { beforeEach, describe, expect, it } from 'vitest'
import type { ImportedFood } from '../lib/foodImport'
import { db } from './db'
import { importFoods } from './foodImport'
import { initDb } from './init'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
})

const curry: ImportedFood = {
  name: 'Chicken curry',
  per100g: { kcal: 165, protein: 14, carbs: 5, fat: 10 },
  nutrients: { fiber: 1.2, sodium: 380 },
  servings: [{ label: 'katori', grams: 150 }],
  eaten: { grams: 225, qty: 1.5, servingLabel: 'katori', servingGrams: 150, portionLabel: '1.5 katori', meal: 'lunch' },
  match: null,
  notes: [],
}

const DAY = '2026-12-07'

describe('importFoods', () => {
  it('saves a new food as an AI estimate and logs the eaten portion with nutrients', async () => {
    expect(await importFoods([{ food: curry, save: 'ai', logTo: 'lunch' }], DAY)).toEqual({ saved: 1, logged: 1 })
    const food = await db.foods.where('name').equals('Chicken curry').first()
    expect(food).toMatchObject({ source: 'ai', per100g: curry.per100g, nutrients: curry.nutrients, servings: curry.servings })
    const [log] = await db.foodLogs.toArray()
    expect(log).toMatchObject({
      date: DAY,
      meal: 'lunch',
      foodId: food!.id,
      grams: 225,
      portionLabel: '1.5 katori',
      macros: { kcal: 371, protein: 31.5, carbs: 11.3, fat: 22.5 },
      nutrients: { fiber: 2.7, sodium: 855 },
      serving: { label: 'katori', grams: 150, qty: 1.5 },
      aiScan: true,
    })
  })

  it('uses your existing food (unchanged) or adds the AI version under its own name', async () => {
    const roti = (await db.foods.get('in-roti'))!
    const matched = { ...curry, name: 'Roti', per100g: { kcal: 300, protein: 9, carbs: 55, fat: 5 }, nutrients: { fiber: 9 }, match: roti }
    matched.eaten = { ...curry.eaten!, grams: 80, qty: 2, servingLabel: 'roti', servingGrams: 40, portionLabel: '2 roti' }

    await importFoods([{ food: matched, save: 'existing', logTo: 'dinner' }], DAY)
    const [log] = await db.foodLogs.toArray()
    // Macros from your food; the fibre it doesn't have comes from the AI. Your food itself is unchanged.
    expect(log).toMatchObject({ foodId: 'in-roti', name: roti.name, macros: { kcal: Math.round(roti.per100g.kcal * 0.8) }, nutrients: { fiber: 7.2 } })
    expect(log!.aiScan).toBeUndefined()
    expect(await db.foods.get('in-roti')).toEqual(roti)

    await importFoods([{ food: matched, save: 'ai', logTo: null }], DAY)
    expect(await db.foods.where('name').equals('Roti (AI)').count()).toBe(1)
  })

  it('logs without saving as a snapshot, and does nothing when nothing is chosen', async () => {
    expect(await importFoods([{ food: curry, save: 'none', logTo: 'snacks' }], DAY)).toEqual({ saved: 0, logged: 1 })
    const [log] = await db.foodLogs.toArray()
    expect(log).toMatchObject({ foodId: null, name: 'Chicken curry', meal: 'snacks', aiScan: true })
    const before = await db.foods.count()
    expect(await importFoods([{ food: { ...curry, eaten: undefined }, save: 'none', logTo: null }], DAY)).toEqual({ saved: 0, logged: 0 })
    expect(await db.foods.count()).toBe(before)
  })
})
