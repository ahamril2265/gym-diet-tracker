import { beforeEach, describe, expect, it } from 'vitest'
import { loadAchievements } from './achievements'
import { db } from './db'
import { initDb } from './init'
import {
  deleteActivePlan,
  dismissPlanChange,
  lineUp,
  movePlan,
  readRotation,
  removePlan,
  restorePlan,
  setCurrentRotation,
  setPlanRepeat,
  setRotations,
  skipRoutine,
  startPlan,
  undoPlanChange,
  unskipRoutine,
} from './plan'
import { SPLIT_TEMPLATES } from './seed/splitTemplates'
import { applyTemplate, deleteRoutine, lineUpTemplate, replaceActive, saveSplit, setPlanMode } from './splits'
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

  it('counts one when every routine is done, in any order', async () => {
    await replaceActive(...plan('a', 4, 4))
    await train('a1', 'a3')
    expect((await next()).next?.id).toBe('a2') // passed over, so it comes back
    await train('a2')
    expect((await next()).next?.id).toBe('a4')
    expect((await active()).rotationsDone ?? 0).toBe(0)
    await train('a4')
    expect((await active()).rotationsDone).toBe(1)
    // The usual order again.
    expect((await next()).next?.id).toBe('a1')
    await train('a4', 'a1', 'a2')
    expect((await active()).rotationsDone).toBe(1)
    await train('a3')
    expect((await active()).rotationsDone).toBe(2)
  })

  it('doing a routine again is a bonus: it neither counts nor changes what is next', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a2', 'a1', 'a2')
    expect((await active()).rotationsDone ?? 0).toBe(0)
    expect((await next()).next?.id).toBe('a3')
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

  it('a deleted workout has to be done again', async () => {
    await replaceActive(...plan('a', 4))
    const id = await train('a1')
    await train('a2')
    await deleteWorkout(id)
    expect((await next()).next?.id).toBe('a1')
    await train('a1')
    expect((await next()).next?.id).toBe('a3')
  })

  it('deleting the workout that completed a rotation does not throw the next one back', async () => {
    await replaceActive(...plan('a', 4))
    const id = await train('a1', 'a2', 'a3')
    await train('a1')
    await deleteWorkout(id)
    expect((await active()).rotationsDone).toBe(0)
    expect((await next()).next?.id).toBe('a2')
  })

  it('goes on from past workouts for a plan that did not keep track of its rotation', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a2')
    await db.splits.update('a', { round: undefined }) // as version 1.1 left it
    expect((await next()).next?.id).toBe('a3')
    await train('a3')
    expect((await active()).rotationsDone).toBe(1)
    await db.splits.update('a', { round: undefined })
    expect((await next()).next?.id).toBe('a1')
  })

  it('deleting the only routine left completes the rotation', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a2')
    await deleteRoutine('a3')
    expect((await next()).next?.id).toBe('a1')
    await train('a1')
    expect((await active()).rotationsDone).toBe(1)
    expect((await next()).next?.id).toBe('a2')
  })

  it('after training by weekday, goes on from the last workout', async () => {
    await replaceActive(...plan('a', null))
    await train('a3')
    await setPlanMode('week')
    await train('a1')
    await setPlanMode('rotation')
    expect((await next()).next?.id).toBe('a2')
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

describe('deleting the current plan', () => {
  const everything = async () => ({
    settings: await settings(),
    splits: await db.splits.orderBy('id').toArray(),
    days: await db.splitDays.orderBy('id').toArray(),
  })
  const streaks = async () => (await loadAchievements(db, '2026-10-10')).filter((b) => b.unlockedOn).map((b) => [b.id, b.unlockedOn])

  it('leaves no plan if none is lined up, and keeps the workouts', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a2')
    const workouts = await db.workouts.toArray()
    await deleteActivePlan(clock)
    expect((await settings()).activeSplitId).toBeNull()
    expect(await db.splits.count()).toBe(0)
    expect(await db.splitDays.count()).toBe(0)
    expect(await db.workouts.toArray()).toEqual(workouts)
  })

  it('starts the plan lined up next, from its first rotation', async () => {
    await replaceActive(...plan('a', 4))
    await lineUp(...plan('b', 3))
    await lineUp(...plan('c', null))
    await train('a1')
    const deleted = await deleteActivePlan(clock)
    expect(deleted?.next?.name).toBe('Plan B')
    expect(await active()).toMatchObject({ id: 'b', rotationsDone: 0, since: clock })
    expect((await settings()).plans).toMatchObject({ queue: ['c'], change: null })
    expect(await db.splits.get('a')).toBeUndefined()
    expect((await next()).next?.id).toBe('b1')
  })

  it('can be undone, back to exactly how it was', async () => {
    await replaceActive(...plan('a', 4))
    await train('a1', 'a3')
    let before = await everything()
    expect(await restorePlan((await deleteActivePlan(clock))!)).toBe(true)
    expect(await everything()).toEqual(before)
    expect((await next()).next?.id).toBe('a2')

    await lineUp(...plan('b', 3))
    before = await everything()
    expect(await restorePlan((await deleteActivePlan(clock))!)).toBe(true)
    expect((await everything()).settings).toEqual(before.settings)
    expect((await next()).next?.id).toBe('a2')
  })

  it('cannot be undone once another plan is chosen', async () => {
    await replaceActive(...plan('a', 4))
    const deleted = (await deleteActivePlan(clock))!
    await replaceActive(...plan('b', null))
    expect(await restorePlan(deleted)).toBe(false)
    expect((await active()).id).toBe('b')
    expect(await db.splits.count()).toBe(1)
  })

  it('waits until a running workout is finished', async () => {
    await replaceActive(...plan('a', 4))
    const id = await startWorkout('a1', new Date(clock))
    expect(await deleteActivePlan(clock)).toBeNull()
    expect((await active()).id).toBe('a')
    await finishWorkout(id, clock + HOUR)
    expect(await deleteActivePlan(clock)).not.toBeNull()
  })

  it('also lets go of the plan put away before it', async () => {
    await replaceActive(...plan('a', 1))
    await lineUp(...plan('b', null))
    await train('a1', 'a2', 'a3')
    expect((await active()).id).toBe('b')
    await deleteActivePlan(clock)
    expect(await db.splits.count()).toBe(0)
    expect(await db.splitDays.count()).toBe(0)
  })

  it('takes no streak or badge away, in a rotation or by weekday', async () => {
    await db.profile.add({ id: 'me', name: 'Test', sex: 'male', age: 30, heightCm: 175, weightKg: 75, activity: 'moderate', goal: 'recomp', createdAt: 0, updatedAt: 0 })
    await replaceActive(...plan('a', null))
    for (let week = 0; week < 2; week++) {
      await train('a1')
      clock += 24 * HOUR
      await train('a2')
      clock += 24 * HOUR
      await train('a3')
      clock += 2 * 24 * HOUR
    }
    let before = await streaks()
    expect(before.map(([id]) => id)).toEqual(expect.arrayContaining(['streak-7', 'perfect-week-1']))
    await deleteActivePlan(clock)
    expect(await streaks()).toEqual(before)

    // The same workouts under a weekday plan: Monday, Wednesday and Friday.
    const [split, days] = plan('w', null)
    await replaceActive({ ...split, mode: 'week', schedule: [null, 'w1', null, 'w2', null, 'w3', null] }, days)
    before = await streaks()
    expect(before.map(([id]) => id)).toContain('streak-7')
    await deleteActivePlan(clock)
    expect(await streaks()).toEqual(before)
  })
})

describe('skipping a routine', () => {
  it('leaves it out of this rotation only', async () => {
    await replaceActive(...plan('a', 4))
    await skipRoutine('a2')
    expect((await next()).routines.map((r) => r.state)).toEqual(['left', 'skipped', 'left'])
    await train('a1')
    expect((await next()).next?.id).toBe('a3')
    await train('a3')
    expect((await active()).rotationsDone).toBe(1)
    await train('a1')
    expect((await next()).next?.id).toBe('a2')
  })

  it('can be taken back, or done after all', async () => {
    await replaceActive(...plan('a', 4))
    await skipRoutine('a1')
    await unskipRoutine('a1')
    expect((await next()).next?.id).toBe('a1')
    await skipRoutine('a1')
    await train('a1')
    expect((await next()).routines.map((r) => r.state)).toEqual(['done', 'left', 'left'])
    await unskipRoutine('a1') // done, so there is nothing to take back
    expect((await next()).next?.id).toBe('a2')
  })

  it('skipping the last one left completes the rotation, and starts the next plan if it was the last', async () => {
    await replaceActive(...plan('a', 2))
    await lineUp(...plan('b', null))
    await train('a1', 'a2')
    await skipRoutine('a3', clock)
    expect(await active()).toMatchObject({ id: 'a', rotationsDone: 1 })
    await train('a1', 'a2')
    await skipRoutine('a3', clock)
    expect((await active()).id).toBe('b')
    expect((await settings()).plans.change).toMatchObject({ workoutId: null, from: 'a', to: 'b' })
    await undoPlanChange()
    expect(await active()).toMatchObject({ id: 'a', rotations: 3, rotationsDone: 2 })
    expect((await next()).next?.id).toBe('a1')
  })

  it('does nothing for a routine that is not in the plan, or by weekday', async () => {
    await replaceActive(...plan('a', 4))
    await skipRoutine('zz')
    await setPlanMode('week')
    await skipRoutine('a1')
    await setPlanMode('rotation')
    expect((await next()).next?.id).toBe('a1')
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
