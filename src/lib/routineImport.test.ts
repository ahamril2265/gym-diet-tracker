import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed/exercises'
import { buildImportPrompt, extractJson, libraryMatcher, parseRoutineImport } from './routineImport'

const plan = (over: object = {}) => ({
  format: 'gym-diet-tracker/routines@1',
  planName: 'PPL',
  planType: 'rotation',
  routines: [
    { name: 'Push', weekdays: [], exercises: [{ name: 'Bench Press', sets: 4, repMin: 6, repMax: 8 }] },
    { name: 'Pull', weekdays: [], exercises: [{ name: 'Barbell Row', sets: 3, repMin: 8, repMax: 10 }] },
  ],
  ...over,
})

const reply = (json: unknown) => `Here's your plan! It focuses on compound lifts.\n\n\`\`\`json\n${JSON.stringify(json, null, 2)}\n\`\`\`\n\nGood luck!`

describe('buildImportPrompt', () => {
  it('lists every library exercise by name and explains the format', () => {
    const p = buildImportPrompt(SEED_EXERCISES)
    for (const e of SEED_EXERCISES) expect(p).toContain(e.name)
    expect(p).toContain('gym-diet-tracker/routines@1')
    expect(p).toContain('"planType"')
  })
})

describe('number of rotations', () => {
  const rotations = (over: object) => {
    const r = parseRoutineImport(reply(plan(over)), SEED_EXERCISES)
    return r.ok ? [r.plan.rotations, r.plan.warnings.length] : r.errors
  }
  it('is optional, and wrong numbers mean no limit with a note', () => {
    expect(rotations({ rotations: 4 })).toEqual([4, 0])
    expect(rotations({ rotations: '6' })).toEqual([6, 0])
    expect(rotations({})).toEqual([null, 0])
    expect(rotations({ rotations: null })).toEqual([null, 0])
    expect(rotations({ rotations: 'no limit' })).toEqual([null, 0])
    expect(rotations({ rotations: 0 })).toEqual([null, 1])
    expect(rotations({ rotations: 2.5 })).toEqual([null, 1])
    expect(rotations({ rotations: 400 })).toEqual([null, 1])
  })

  it('is left out for weekday plans', () => {
    expect(rotations({ planType: 'weekdays', rotations: 4 })).toEqual([null, 0])
  })
})

describe('extractJson', () => {
  it('finds JSON in a code block, or bare, and tolerates smart quotes and trailing commas', () => {
    expect(extractJson(reply({ a: 1 }))).toEqual({ a: 1 })
    expect(extractJson('Sure: {"a": [1, 2,],} done')).toEqual({ a: [1, 2] })
    expect(extractJson('{“a”: 1}')).toEqual({ a: 1 })
  })

  it('explains what went wrong', () => {
    expect(() => extractJson('no plan here')).toThrow(/No routine data found/)
    expect(() => extractJson('```json\n{ "a": }\n```')).toThrow(/isn't valid JSON/)
  })
})

describe('libraryMatcher', () => {
  const match = libraryMatcher(SEED_EXERCISES)
  it('matches loosely written names', () => {
    expect(match('bench press')?.id).toBe('bench-press')
    expect(match('DB Bench Press')?.id).toBe('db-bench-press')
    expect(match('Dumbbell Curls')?.id).toBe('db-curl')
    expect(match('Tricep Pushdowns')?.id).toBe('tricep-pushdown')
    expect(match('Pull-ups')?.id).toBe('pull-up')
    expect(match('RDL')?.id).toBe('romanian-deadlift')
    expect(match('Plank')?.id).toBe('plank')
    expect(match('Lateral Raises')?.id).toBe('lateral-raise')
    expect(match('Romanian Dedlift')?.id).toBe('romanian-deadlift') // typo
    expect(match('Trap Bar Deadlift')?.id).toBe('trap-bar-deadlift')
    expect(match('Smith Machine Bench Press')?.id).toBe('smith-bench-press')
    expect(match('KB Swings')?.id).toBe('kb-swing')
  })

  it('takes short names that fit several exercises in their usual meaning', () => {
    expect(match('DB Row')?.id).toBe('db-row')
    expect(match('Cable Rows')?.id).toBe('seated-cable-row')
    expect(match('Chest Press')?.id).toBe('machine-chest-press')
    expect(match('Leg Raises')?.id).toBe('hanging-leg-raise')
  })

  it("doesn't guess wildly", () => {
    expect(match('Cable Y-Raise')).toBeNull()
    expect(match('Sled Push')).toBeNull()
    expect(match('Leg Curl')).toBeNull() // lying or seated?
  })
})

describe('parseRoutineImport', () => {
  it('reads a rotation plan from a chatty reply', () => {
    const r = parseRoutineImport(reply(plan()), SEED_EXERCISES)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.plan).toMatchObject({ name: 'PPL', mode: 'rotation', warnings: [] })
    expect(r.plan.routines.map((x) => x.name)).toEqual(['Push', 'Pull'])
    expect(r.plan.routines[0]!.exercises[0]).toMatchObject({ sets: 4, repMin: 6, repMax: 8, match: { id: 'bench-press' } })
  })

  it('reads weekdays and "reps" ranges written as text', () => {
    const json = plan({
      planType: 'weekdays',
      routines: [
        { name: 'Upper', weekdays: ['Mon', 'thursday'], exercises: [{ name: 'Overhead Press', sets: '3', reps: '8-10' }] },
        { name: 'Lower', weekdays: ['Tue'], exercises: [{ name: 'Back Squat', sets: 5, reps: 5 }] },
      ],
    })
    const r = parseRoutineImport(reply(json), SEED_EXERCISES)
    expect(r.ok && r.plan.mode).toBe('week')
    if (!r.ok) return
    expect(r.plan.routines[0]!.weekdays).toEqual([1, 4])
    expect(r.plan.routines[0]!.exercises[0]).toMatchObject({ sets: 3, repMin: 8, repMax: 10 })
    expect(r.plan.routines[1]!.exercises[0]).toMatchObject({ repMin: 5, repMax: 5 })
  })

  it('keeps new exercises with what the AI said about them', () => {
    const json = plan({
      routines: [{ name: 'Push', exercises: [{ name: 'Cable Y-Raise', sets: 3, repMin: 12, repMax: 15, new: true, muscle: 'shoulders', equipment: 'cable', compound: false }] }],
    })
    const r = parseRoutineImport(reply(json), SEED_EXERCISES)
    expect(r.ok && r.plan.routines[0]!.exercises[0]).toMatchObject({ match: null, suggested: { muscle: 'shoulders', equipment: 'cable', isCompound: false } })
  })

  it('lists every problem with names, so they can be sent back to the AI', () => {
    const json = plan({
      planType: 'weekdays',
      routines: [
        { name: 'Push', weekdays: ['Mon', 'Funday'], exercises: [{ name: 'Bench Press', sets: 0, repMin: 8, repMax: 6 }] },
        { name: 'Pull', weekdays: ['Mon'], exercises: [] },
        { exercises: [{ name: 'Deadlift', sets: 3, repMin: 5, repMax: 5 }] },
      ],
    })
    const r = parseRoutineImport(reply(json), SEED_EXERCISES)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors).toEqual([
      '"Push": "Funday" isn\'t a weekday (use Mon, Tue, Wed, Thu, Fri, Sat, Sun).',
      '"Push" → Bench Press: sets should be 1–10.',
      '"Push" → Bench Press: reps should be whole numbers 1–100 (repMin ≤ repMax).',
      'Mon has two routines: "Push" and "Pull".',
      '"Pull" has no exercises.',
      'Routine 3 has no name.',
    ])
  })

  it('shortens long names with a warning and rejects data without routines', () => {
    const long = plan({ routines: [{ name: 'A really very long routine name here', exercises: [{ name: 'Deadlift', sets: 3, repMin: 5, repMax: 5 }] }] })
    const r = parseRoutineImport(reply(long), SEED_EXERCISES)
    expect(r.ok && r.plan.routines[0]!.name.length).toBeLessThanOrEqual(24)
    expect(r.ok && r.plan.warnings.length).toBe(1)
    expect(parseRoutineImport(reply({ planName: 'x' }), SEED_EXERCISES)).toEqual({ ok: false, errors: ['No routines found ("routines" should be a list).'] })
  })
})
