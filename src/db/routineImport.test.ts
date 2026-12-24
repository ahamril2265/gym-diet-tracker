import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { initDb } from './init'
import { importPlan, type ResolvedPlan } from './routineImport'
import { applyTemplate } from './splits'
import { SPLIT_TEMPLATES } from './seed/splitTemplates'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
})

const active = async () => {
  const split = await db.splits.get((await db.settings.get('app'))!.activeSplitId!)
  const days = await db.splitDays.where('splitId').equals(split!.id).sortBy('order')
  return { split: split!, days }
}

const newRaise = { name: 'Cable Y-Raise', muscle: 'shoulders', equipment: 'cable', isCompound: false } as const

const plan: ResolvedPlan = {
  name: 'AI plan',
  mode: 'rotation',
  routines: [
    { name: 'Push', weekdays: [], exercises: [{ exerciseId: 'bench-press', sets: 4, repMin: 6, repMax: 8 }, { create: newRaise, sets: 3, repMin: 12, repMax: 15 }] },
    { name: 'Pull', weekdays: [], exercises: [{ exerciseId: 'barbell-row', sets: 3, repMin: 8, repMax: 10 }, { create: newRaise, sets: 2, repMin: 15, repMax: 15 }] },
  ],
}

describe('importPlan', () => {
  it('replace: becomes the whole plan with its own mode, creating each new exercise once', async () => {
    await applyTemplate(SPLIT_TEMPLATES[0]!)
    await importPlan(plan, 'replace')
    const { split, days } = await active()
    expect(split).toMatchObject({ name: 'AI plan', mode: 'rotation' })
    expect(days.map((d) => d.name)).toEqual(['Push', 'Pull'])
    const customs = await db.exercises.filter((e) => e.custom).toArray()
    expect(customs.map((e) => e.name)).toEqual(['Cable Y-Raise'])
    expect(days[0]!.exercises[1]).toEqual({ exerciseId: customs[0]!.id, sets: 3, repMin: 12, repMax: 15 })
    expect(days[1]!.exercises[1]!.exerciseId).toBe(customs[0]!.id)
  })

  it('replace: a weekday plan gets its schedule', async () => {
    await importPlan({ ...plan, mode: 'week', routines: plan.routines.map((r, i) => ({ ...r, weekdays: i ? [2, 5] : [1, 4] })) }, 'replace')
    const { split, days } = await active()
    expect(split.mode).toBe('week')
    expect(split.schedule).toEqual([null, days[0]!.id, days[1]!.id, null, days[0]!.id, days[1]!.id, null])
  })

  it('next: waits until the current rotation plan is done', async () => {
    await importPlan({ ...plan, name: 'First', rotations: null }, 'replace')
    await importPlan({ ...plan, name: 'Second', rotations: 6 }, 'next', 3)
    expect((await active()).split).toMatchObject({ name: 'First', rotations: 3 })
    const [id] = (await db.settings.get('app'))!.plans.queue
    expect(await db.splits.get(id!)).toMatchObject({ name: 'Second', mode: 'rotation', rotations: 6 })
    expect(await db.splitDays.where('splitId').equals(id!).count()).toBe(2)
  })

  it('add: appends routines after yours, keeps your plan type, and reuses an existing custom exercise', async () => {
    await applyTemplate(SPLIT_TEMPLATES[0]!)
    await importPlan(plan, 'replace')
    await importPlan({ ...plan, routines: [{ ...plan.routines[0]!, name: 'Push B', weekdays: [3] }] }, 'add')
    const { split, days } = await active()
    expect(split.mode).toBe('rotation')
    expect(days.map((d) => d.name)).toEqual(['Push', 'Pull', 'Push B'])
    expect(split.schedule.every((d) => d === null)).toBe(true) // rotation plans ignore weekdays
    expect(await db.exercises.filter((e) => e.custom).count()).toBe(1)
  })

  it('add to a weekday plan: imported weekdays replace what was on those days', async () => {
    await applyTemplate(SPLIT_TEMPLATES[0]!)
    await importPlan({ ...plan, mode: 'week', routines: [{ ...plan.routines[0]!, name: 'Extra', weekdays: [0] }] }, 'add')
    const { split, days } = await active()
    expect(split.schedule[0]).toBe(days.find((d) => d.name === 'Extra')!.id)
  })
})
