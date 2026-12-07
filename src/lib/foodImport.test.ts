import { describe, expect, it } from 'vitest'
import { SEED_FOODS } from '../db/seed/indianFoods'
import type { Food } from '../db/types'
import { buildFoodImportPrompt, FOOD_IMPORT_FORMAT, foodKey, parseFoodImport } from './foodImport'

const tracked = ['fiber', 'sugar', 'sodium'] as const

const curry = (over: object = {}) => ({
  name: 'Chicken curry (home-style)',
  per100g: { kcal: 165, protein: 14, carbs: 5, fat: 10, fiber: 1.2, sugar: 2.1, sodium: 380 },
  servings: [{ label: 'katori', grams: 150 }],
  eaten: { serving: 'katori', quantity: 1.5, meal: 'lunch' },
  confidence: 'medium',
  ...over,
})

const reply = (foods: unknown[]) =>
  `Here's my estimate — a typical home curry with some oil.\n\n\`\`\`json\n${JSON.stringify({ format: FOOD_IMPORT_FORMAT, foods }, null, 2)}\n\`\`\`\nEnjoy!`

const parse = (text: string, library: Food[] = SEED_FOODS, t: readonly string[] = tracked) => parseFoodImport(text, library, [...t] as never)

describe('buildFoodImportPrompt', () => {
  it('asks for macros plus exactly the tracked nutrients, with units', () => {
    const p = buildFoodImportPrompt(['fiber', 'sodium'])
    expect(p).toContain(FOOD_IMPORT_FORMAT)
    expect(p).toContain('"fiber": dietary fibre, g')
    expect(p).toContain('sodium mg = salt g × 400')
    expect(p).not.toContain('"iron"')
    expect(p).toContain('"fiber": 1.2')
    expect(buildFoodImportPrompt([])).toContain('no other nutrients needed')
  })
})

describe('parseFoodImport', () => {
  it('reads a food with tracked nutrients, servings and what was eaten', () => {
    const r = parse(reply([curry()]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const [f] = r.foods
    expect(f).toMatchObject({
      name: 'Chicken curry (home-style)',
      per100g: { kcal: 165, protein: 14, carbs: 5, fat: 10 },
      nutrients: { fiber: 1.2, sugar: 2.1, sodium: 380 },
      servings: [{ label: 'katori', grams: 150 }],
      eaten: { grams: 225, qty: 1.5, servingLabel: 'katori', portionLabel: '1.5 katori', meal: 'lunch' },
      confidence: 'medium',
      notes: [],
    })
  })

  it('accepts other spellings, salt for sodium, eaten in grams and a bare list', () => {
    const json = JSON.stringify([
      {
        name: 'Paneer wrap',
        per100g: { Calories: '240', Proteins: 11, Carbohydrates: 24, 'Total fat': 11, Fibre: 2, salt: 1.2, Iron: 1.4 },
        servings: [{ label: 'wrap', grams: 220 }],
        eaten: { serving: 'grams', quantity: 180, meal: 'Snack' },
      },
    ])
    const r = parse(json)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.foods[0]).toMatchObject({
      per100g: { kcal: 240, protein: 11, carbs: 24, fat: 11 },
      nutrients: { fiber: 2, sodium: 480 },
      eaten: { grams: 180, portionLabel: '180 g', meal: 'snacks' },
    })
    expect(r.foods[0]!.notes).toEqual(['Sodium worked out from salt.', 'Not given: Sugar.', 'Ignored (not tracked): Iron.'])
  })

  it('warns, without blocking, when calories don’t match the macros', () => {
    const r = parse(reply([curry({ per100g: { kcal: 300, protein: 14, carbs: 5, fat: 10 } })]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.foods[0]!.notes[0]).toMatch(/don’t match the macros \(166 kcal\)/)
  })

  it('treats "unknown" and missing nutrients as not given, never zero', () => {
    const r = parse(reply([curry({ per100g: { kcal: 165, protein: 14, carbs: 5, fat: 10, fiber: 'unknown' } })]))
    expect(r.ok && r.foods[0]!.nutrients).toBeFalsy()
  })

  it('spots foods already in the library, by name, alias or part of a name', () => {
    const r = parse(reply([curry({ name: 'Roti', eaten: undefined }), curry({ name: 'Phulka', eaten: undefined }), curry({ name: 'Grandma’s surprise', eaten: undefined })]))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.foods.map((f) => f.match?.name ?? null)).toEqual(['Roti / Chapati', 'Roti / Chapati', null])
  })

  it('lists every problem so it can go back to the AI', () => {
    const r = parse(
      reply([
        { name: 'A', per100g: { kcal: 1200, protein: 60, carbs: 50, fat: 5 } },
        { name: 'B', per100g: { kcal: 100, protein: 'lots', carbs: 1, fat: 1, sodium: 90000 } },
        { name: 'C', per100g: { kcal: 100, protein: 5, carbs: 10 }, servings: [{ label: 'bowl', grams: 5000 }] },
        { name: 'D', per100g: { kcal: 100, protein: 5, carbs: 10, fat: 2 }, servings: [{ label: 'bowl', grams: 200 }], eaten: { serving: 'plate', quantity: 1 } },
        { per100g: {} },
      ]),
    )
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors).toEqual([
      '"A": 1200 kcal per 100 g isn\'t possible (0–900).',
      '"A": protein + carbs + fat add up to more than 100 g per 100 g.',
      '"B": protein isn\'t a number.',
      '"B": Sodium 90000 mg per 100 g isn\'t believable (0–40,000).',
      '"B" is missing protein per 100 g.',
      '"C" is missing fat per 100 g.',
      '"D": eaten serving "plate" isn\'t one of its servings (or "g").',
      'Food 5 has no name.',
    ])
  })

  it('explains replies without data', () => {
    expect(parse('Sorry, I can’t help with that.')).toEqual({ ok: false, errors: ['No food data found. Paste the AI’s whole reply, including the ```json block.'] })
    expect(parse(reply([]))).toEqual({ ok: false, errors: ['No foods found ("foods" should be a list).'] })
  })

  it('normalises names for matching', () => {
    expect(foodKey('Dal Tadka (restaurant)')).toBe('dal tadka')
    expect(foodKey('Roti / Chapati')).toBe('roti chapati')
  })
})
