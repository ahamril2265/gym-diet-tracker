import { beforeEach, describe, expect, it } from 'vitest'
import { loadAchievements } from './achievements'
import { db } from './db'
import { initDb } from './init'
import {
  dismissPlanChange,
  lineUp,
  movePlan,
  readRotation,
  removePlan,
  setCurrentRotation,
  setPlanRepeat,
  setRotations,
  startPlan,
  undoPlanChange,
} from './plan'
import { SPLIT_TEMPLATES } from './seed/splitTemplates'
import { applyTemplate, lineUpTemplate, replaceActive, saveSplit } from './splits'
import type { Split, SplitDay } from './types'
import { deleteWorkout, finishWorkout, startWorkout } from './workouts'

const HOUR = 3_600_000
let clock = 0

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
  clock = new Date(2026, 8, 21, 18, 0).getTime() // a Monday
})

/** Routines a1, a2, a3 for plan "a" and so on. */
function plan(id: string, rotations: number | null, routines = 3): [Split, SplitDay[]] {
  const days = Array.from({ length: routines }, (_, i): SplitDay => ({ id: `${id}${i + 1}`, splitId: id, name: `${id.toUpperCase()}${i + 1}`, order: i, exercises: [] }))
  return [{ id, name: `Plan ${id.toUpperCase()}`, schedule: Array(7).fill(null), mode: 'rotation', rotations, createdAt: 0 }, days]
}

const settings = async () => (await db.settings.get('app'))!
const active = async () => (await db.splits.get((await settings()).activeSplitId!))!
const next = async (at = clock) => {
  const split = await active()
  const days = await db.splitDays.where('splitId').equals(split.id).sortBy('order')
  const d = new Date(at)
  return readRotation(split, days, `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
}

/** Does these routines, one a day. Returns the last workout's id. */
async function train(...ids: string[]) {
  let last = ''
  for (const id of ids) {
    last = await startWorkout(id, new Date(clock))
    await finishWorkout(last, clock + HOUR)
    clock += 24 * HOUR
  }
  return last
}

describe('counting rotations', () => {
  it('counts one when the last routine is finished, however long it takes', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a2')
    expect((await active()).rotationsDone ?? 0).toBe(0)
    clock += 5 * 24 * HOUR
    await train('a3')
    expect((await active()).rotationsDone).toBe(1)
    await train('a1', 'a2', 'a3')
    expect((await active()).rotationsDone).toBe(2)
  })

  it('a skipped last routine does not hold the rotation up, and repeating it does not count twice', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a2', 'a1') // a3 skipped
    expect((await active()).rotationsDone).toBe(1)
    await train('a2', 'a3', 'a3')
    expect((await active()).rotationsDone).toBe(2)
  })

  it('ignores workouts from outside the plan', async () => {
    await replaceActive(...plan('a', 1))
    const id = await startWorkout(null, new Date(clock))
    await finishWorkout(id, clock + HOUR)
    expect((await active()).rotationsDone ?? 0).toBe(0)
  })

  it('takes a rotation back when the workout that completed it is deleted', async () => {
    await replaceActive(...plan('a', 4))
    const id = await train('a1', 'a2', 'a3')
    await deleteWorkout(id)
    expect((await active()).rotationsDone).toBe(0)
    expect((await next()).next?.id).toBe('a3')
  })

  it('can be told which rotation you are on', async () => {
    await replaceActive(...plan('a', 4))
    await setCurrentRotation('a', 4)
    await lineUp(...plan('b', null))
    await train('a1', 'a2', 'a3')
    expect((await active()).id).toBe('b')
  })

  it('an open plan editor cannot put an old count back', async () => {
    const [split, days] = plan('a', 4)
    await replaceActive(split, days)
    await train('a1', 'a2', 'a3')
    await saveSplit({ ...split, name: 'Renamed' }, days)
    expect(await active()).toMatchObject({ name: 'Renamed', rotations: 4, rotationsDone: 1 })
  })
})

describe('the next plan', () => {
  it('takes over after the last rotation and starts from its first routine', async () => {
    await replaceActive(...plan('a', 2))
    expect(await lineUp(...plan('b', 4))).toBe('lined up')
    await train('a1', 'a2', 'a3', 'a1', 'a2')
    expect((await active()).id).toBe('a')
    const id = await train('a3')
    expect((await active()).id).toBe('b')
    expect((await settings()).plans).toMatchObject({ queue: [], change: { workoutId: id, from: 'a', to: 'b' } })
    // The same evening: done for today, B1 is for next time.
    expect(await next(clock - 24 * HOUR + 2 * HOUR)).toMatchObject({ next: { id: 'b1' }, doneToday: { name: 'A3' } })
    expect(await next()).toMatchObject({ next: { id: 'b1' }, doneToday: null })
    await train('b1')
    expect((await next()).next?.id).toBe('b2')
    // The old plan is gone once the new one is under way.
    expect(await db.splits.toCollection().primaryKeys()).toEqual(['b'])
    expect(await db.splitDays.where('splitId').equals('a').count()).toBe(0)
  })

  it('repeats the list: A, B, A again, from the top', async () => {
    await replaceActive(...plan('a', 1))
    await lineUp(...plan('b', 1, 2))
    await setPlanRepeat(true)
    await train('a1', 'a2', 'a3', 'b1', 'b2')
    expect(await active()).toMatchObject({ id: 'a', rotationsDone: 0 })
    expect((await settings()).plans.queue).toEqual(['b'])
    expect((await next()).next?.id).toBe('a1')
    await train('a1', 'a2', 'a3')
    expect((await active()).id).toBe('b')
    expect((await next()).next?.id).toBe('b1')
  })

  it('with nothing lined up, the plan just goes on', async () => {
    await replaceActive(...plan('a', 1))
    await train('a1', 'a2', 'a3')
    expect(await active()).toMatchObject({ id: 'a', rotationsDone: 1 })
    expect((await next()).next?.id).toBe('a1')
    // Lining one up now starts it straight away.
    expect(await lineUp(...plan('b', null))).toBe('started')
    expect((await active()).id).toBe('b')
  })

  it('sets how long the current plan goes on', async () => {
    await replaceActive(...plan('a', null))
    await lineUp(...plan('b', null), 3)
    expect((await active()).rotations).toBe(3)
  })

  it('one more rotation: back to the old plan, then the new one again', async () => {
    await replaceActive(...plan('a', 1))
    await lineUp(...plan('b', null))
    await train('a1', 'a2', 'a3')
    await undoPlanChange()
    expect(await active()).toMatchObject({ id: 'a', rotations: 2, rotationsDone: 1 })
    expect((await settings()).plans).toMatchObject({ queue: ['b'], change: null })
    expect((await next()).next?.id).toBe('a1')
    await train('a1', 'a2', 'a3')
    expect((await active()).id).toBe('b')
  })

  it('one more rotation in a repeating list keeps the plan its length', async () => {
    await replaceActive(...plan('a', 2))
    await lineUp(...plan('b', 2))
    await setPlanRepeat(true)
    await setCurrentRotation('a', 2)
    await train('a1', 'a2', 'a3')
    await undoPlanChange()
    expect(await active()).toMatchObject({ id: 'a', rotations: 2, rotationsDone: 1 })
    expect((await settings()).plans.queue).toEqual(['b'])
  })

  it('deleting the workout that ended the plan brings the plan back', async () => {
    await replaceActive(...plan('a', 1))
    await lineUp(...plan('b', null))
    const id = await train('a1', 'a2', 'a3')
    await deleteWorkout(id)
    expect(await active()).toMatchObject({ id: 'a', rotations: 1, rotationsDone: 0 })
    expect((await settings()).plans.queue).toEqual(['b'])
    expect((await next()).next?.id).toBe('a3')
  })

  it('can be started early, reordered and removed', async () => {
    await replaceActive(...plan('a', 4))
    for (const id of ['b', 'c', 'd']) await lineUp(...plan(id, null))
    await movePlan('d', -1)
    expect((await settings()).plans.queue).toEqual(['b', 'd', 'c'])
    await removePlan('d')
    expect(await db.splitDays.where('splitId').equals('d').count()).toBe(0)
    await startPlan('c')
    expect((await active()).id).toBe('c')
    expect((await settings()).plans.queue).toEqual(['b'])
    await dismissPlanChange()
    expect((await db.splits.toCollection().primaryKeys()).sort()).toEqual(['b', 'c'])
  })

  it('replacing the current plan keeps the ones lined up', async () => {
    await replaceActive(...plan('a', 4))
    await lineUp(...plan('b', null))
    await applyTemplate(SPLIT_TEMPLATES[0]!, { mode: 'rotation', rotations: 2 })
    expect(await active()).toMatchObject({ mode: 'rotation', rotations: 2 })
    expect((await settings()).plans.queue).toEqual(['b'])
    expect(await db.splits.count()).toBe(2)
  })

  it('templates line up as rotations', async () => {
    const block = SPLIT_TEMPLATES.find((t) => t.id === 'arm-block-b')!
    await replaceActive(...plan('a', 4))
    await lineUpTemplate(block, block.rotations ?? null)
    const [id] = (await settings()).plans.queue
    expect(await db.splits.get(id!)).toMatchObject({ name: block.name, mode: 'rotation', rotations: 4 })
  })

  it('raising the number keeps the plan going', async () => {
    await replaceActive(...plan('a', 1))
    await lineUp(...plan('b', null))
    await setRotations('a', 2)
    await train('a1', 'a2', 'a3')
    expect((await active()).id).toBe('a')
  })
})

it('badges for full weeks stay when the plan changes', async () => {
  await db.profile.add({ id: 'me', name: 'Test', sex: 'male', age: 30, heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'recomp', createdAt: 0, updatedAt: 0 })
  await replaceActive(...plan('a', 1))
  await lineUp(...plan('b', null))
  await train('a1', 'a2', 'a3', 'b1')
  const perfect = async () => (await loadAchievements(db, '2026-10-01')).find((b) => b.id === 'perfect-week-1')
  expect((await perfect())?.unlockedOn).toBe('2026-09-23')
  await applyTemplate(SPLIT_TEMPLATES[0]!)
  expect((await perfect())?.unlockedOn).toBe('2026-09-23')
})
