import { describe, expect, it } from 'vitest'
import type { Sex } from '../db/types'
import { defaultNutrientTargets } from './nutrients'
import { buildTargetsPrompt, parseTargetsImport, TARGETS_IMPORT_FORMAT } from './targetsImport'

const male: { sex: Sex; weightKg: number } = { sex: 'male', weightKg: 75 }
const tracked = ['fiber', 'sodium'] as const

const reply = (data: object) =>
  `For a steady cut, aim for a 450 kcal deficit with high protein.\n\n\`\`\`json\n${JSON.stringify({ format: TARGETS_IMPORT_FORMAT, ...data }, null, 2)}\n\`\`\``

const parse = (text: string, who = male, t: readonly string[] = tracked) => parseTargetsImport(text, who, [...t] as never)

describe('buildTargetsPrompt', () => {
  it('fills in the profile, current targets and tracked nutrients', () => {
    const p = buildTargetsPrompt({
      sex: 'male',
      age: 30,
      heightCm: 175,
      weightKg: 75,
      activity: 'active',
      goal: 'cut',
      current: { kcal: 2340, protein: 165, carbs: 241, fat: 68 },
      maintenanceKcal: 2840,
      tracked: ['fiber', 'sodium'],
      nutrientTargets: defaultNutrientTargets('male'),
    })
    expect(p).toContain('Male, 30 years, 175 cm, 75 kg')
    expect(p).toContain('Active (hard exercise 6–7 days a week)')
    expect(p).toContain('maintenance at about 2,840 kcal')
    expect(p).toContain('2,340 kcal · 165 g protein · 241 g carbs · 68 g fat')
    expect(p).toContain('fibre target 30 g, sodium limit 2,000 mg')
    expect(p).toContain('"sodium": mg (a daily maximum; not salt)')
    expect(p).toContain(TARGETS_IMPORT_FORMAT)
    expect(p).not.toContain('"iron"')
  })
})

describe('parseTargetsImport', () => {
  it('reads daily targets, tracked nutrient targets and the reason', () => {
    const r = parse(reply({ daily: { kcal: 2150, protein: 165, carbs: 220, fat: 68 }, nutrients: { fiber: 35, sodium: 1800 }, reason: 'Moderate deficit.' }))
    expect(r).toEqual({
      ok: true,
      value: { targets: { kcal: 2150, protein: 165, carbs: 220, fat: 68 }, nutrients: { fiber: 35, sodium: 1800 }, reason: 'Moderate deficit.', warnings: [], notes: [] },
    })
  })

  it('accepts other spellings and notes ignored or kept nutrients', () => {
    const r = parse(reply({ targets: { Calories: '2,000', Protein: 150, Carbohydrates: 200.4, Fats: 67 }, nutrients: { Fibre: 32, Iron: 18 } }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.targets).toEqual({ kcal: 2000, protein: 150, carbs: 200, fat: 67 })
    expect(r.value.nutrients).toEqual({ fiber: 32 })
    expect(r.value.notes).toEqual(['Not tracked, so ignored: Iron. Switch them on in Me → Nutrients first.', 'Keeping your current targets for: Sodium.'])
  })

  it('refuses under 1,000 kcal and impossible numbers', () => {
    const r = parse(reply({ daily: { kcal: 900, protein: 600, carbs: 50, fat: 30 }, nutrients: { sodium: 0 } }))
    expect(r).toEqual({
      ok: false,
      errors: [
        '900 kcal a day is under 1,000. Intakes that low need medical supervision, so the app won\'t set them.',
        'Protein should be 0–500 g a day (got 600).',
        'Sodium target should be more than 0 and at most 4,00,000 mg (got 0).', // Indian digit grouping, as elsewhere in the app
      ],
    })
  })

  it('warns below the usual minimum for the person’s sex, and about extreme macros', () => {
    const woman = parse(reply({ daily: { kcal: 1100, protein: 100, carbs: 110, fat: 28 } }), { sex: 'female', weightKg: 60 })
    expect(woman.ok && woman.value.warnings).toEqual([expect.stringMatching(/below 1,200, the usual minimum for women/)])

    // 300×4 + 300×4 + 20×9 = 2,580 kcal: close enough to 2,500, so no sum warning.
    const man = parse(reply({ daily: { kcal: 2500, protein: 300, carbs: 300, fat: 20 } }))
    expect(man.ok && man.value.warnings).toEqual([
      'Protein is 4.0 g per kg of body weight, well above the 1.6–2.2 g/kg usually advised.',
      'Fat is only 7% of calories; under 15% is unusually low.',
    ])
  })

  it('flags macros that don’t add up to the calories', () => {
    const r = parse(reply({ daily: { kcal: 2000, protein: 150, carbs: 300, fat: 70 } }))
    expect(r.ok && r.value.warnings).toEqual(['The macros add up to 2,430 kcal, not 2,000. Ask the AI to fix them, or apply and adjust in Targets.'])
  })

  it('explains replies without targets', () => {
    expect(parse('I can’t give medical advice.')).toEqual({ ok: false, errors: ['No targets data found. Paste the AI’s whole reply, including the ```json block.'] })
    expect(parse(reply({ daily: { kcal: 2000, protein: 150 } }))).toEqual({ ok: false, errors: ['Missing carbs, fat in "daily".'] })
  })
})
