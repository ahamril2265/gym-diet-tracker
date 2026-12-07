import { describe, expect, it } from 'vitest'
import {
  cleanNutrients,
  DEFAULT_NUTRIENT_TRACKING,
  formatNutrient,
  nutrientTargets,
  per100NutrientsFromPortion,
  scaleNutrients,
  sumNutrients,
} from './nutrients'

describe('scaleNutrients', () => {
  it('scales known values to the portion and keeps unknown ones unknown', () => {
    expect(scaleNutrients({ fiber: 8, sodium: 410 }, 150)).toEqual({ fiber: 12, sodium: 615 })
    expect(scaleNutrients({ fiber: 3.33 }, 50)).toEqual({ fiber: 1.7 }) // 0.1 g for grams
    expect(scaleNutrients(undefined, 100)).toBeUndefined()
    expect(scaleNutrients({}, 100)).toBeUndefined()
  })

  it('round-trips through a logged portion', () => {
    const per100 = per100NutrientsFromPortion({ sodium: 615, fiber: 12 }, 150)
    expect(scaleNutrients(per100, 150)).toEqual({ sodium: 615, fiber: 12 })
    expect(per100NutrientsFromPortion({ fiber: 1 }, 0)).toBeUndefined()
  })
})

describe('sumNutrients', () => {
  it('adds known values and counts entries without one', () => {
    const { total, missing } = sumNutrients([{ nutrients: { fiber: 4.2, sodium: 300 } }, { nutrients: { fiber: 1.3 } }, {}])
    expect(total.fiber).toBe(5.5)
    expect(missing.fiber).toBe(1)
    expect(total.sodium).toBe(300)
    expect(missing.sodium).toBe(2)
    expect(total.iron).toBe(0)
    expect(missing.iron).toBe(3)
  })
})

describe('nutrientTargets', () => {
  it('uses defaults by sex unless the user set their own', () => {
    expect(nutrientTargets(DEFAULT_NUTRIENT_TRACKING, 'male')).toMatchObject({ iron: 19, vitaminC: 80, sodium: 2000, fiber: 30 })
    expect(nutrientTargets(DEFAULT_NUTRIENT_TRACKING, 'female')).toMatchObject({ iron: 29, vitaminC: 65 })
    expect(nutrientTargets({ tracked: ['fiber'], targets: { fiber: 38 } }, 'male').fiber).toBe(38)
  })
})

describe('formatting and cleaning', () => {
  it('formats with the nutrient’s unit and decimals', () => {
    expect(formatNutrient('sodium', 1840.4)).toBe('1,840 mg')
    expect(formatNutrient('fiber', 18.46)).toBe('18.5 g')
    expect(formatNutrient('vitaminD', 4)).toBe('4 µg')
  })

  it('drops unknown keys and bad numbers', () => {
    expect(cleanNutrients({ fiber: 3, sodium: -1, iron: Number.NaN, nope: 4 } as never)).toEqual({ fiber: 3 })
    expect(cleanNutrients({ sodium: -1 })).toBeUndefined()
  })
})
