import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
import { initDb } from './init'
import type { SplitDay } from './types'
import {
  addExercise,
  addSet,
  deleteWorkout,
  exerciseHistory,
  fillSets,
  finishWorkout,
  getActiveWorkout,
  historyBestsFor,
  previousNoteFor,
  previousSetsFor,
  removeExercise,
  replaceExercise,
  setExerciseNote,
  setLoadRule,
  setRemainingWeight,
  startWorkout,
  switchVariant,
  updateSet,
} from './workouts'

const day: SplitDay = {
  id: 'day-push',
  splitId: 'split',
  name: 'Push',
  order: 0,
  exercises: [
    { exerciseId: 'bench-press', sets: 3, repMin: 6, repMax: 8 },
    { exerciseId: 'lateral-raise', sets: 2, repMin: 12, repMax: 15 },
  ],
}

const setsOf = async (workoutId: string, exerciseId: string) =>
  (await db.sets.where('workoutId').equals(workoutId).toArray())
    .filter((s) => s.exerciseId === exerciseId)
    .sort((a, b) => a.order - b.order)

/** Logs every set of an exercise with the given numbers and ticks it. */
async function logAll(workoutId: string, exerciseId: string, kg: number, reps: number, at: number) {
  for (const [i, s] of (await setsOf(workoutId, exerciseId)).entries()) {
    await updateSet(s.id, { kg, reps, done: true, completedAt: at + i })
  }
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
  await db.splitDays.put(day)
})

describe('previousNoteFor', () => {
  it('finds the latest earlier note for the exercise, from any routine, skipping workouts without one', async () => {
    const at = (d: number) => new Date(2026, 11, d, 18, 0)
    const w1 = await startWorkout('day-push', at(1))
    await setExerciseNote(w1, 'bench-press', '  Widen grip  ')
    await finishWorkout(w1)
    const w2 = await startWorkout(null, at(3)) // a different routine
    await addExercise(w2, 'bench-press')
    await setExerciseNote(w2, 'bench-press', 'Left shoulder tight on set 3')
    await finishWorkout(w2)
    const w3 = await startWorkout('day-push', at(5)) // no note this time
    await finishWorkout(w3)

    const now = (await db.workouts.get(await startWorkout('day-push', at(7))))!
    expect(await previousNoteFor('bench-press', now)).toEqual({ note: 'Left shoulder tight on set 3', date: '2026-12-03', workoutName: 'Workout' })
    expect(await previousNoteFor('lateral-raise', now)).toBeNull()

    // Today's own note never counts as "last time".
    await setExerciseNote(now.id, 'bench-press', 'today')
    expect((await previousNoteFor('bench-press', now))?.note).toBe('Left shoulder tight on set 3')
    // Notes before the first workout aren't found from it.
    expect(await previousNoteFor('bench-press', (await db.workouts.get(w1))!)).toBeNull()
  })

  it('clearing a note removes it', async () => {
    const id = await startWorkout('day-push')
    await setExerciseNote(id, 'bench-press', 'x')
    await setExerciseNote(id, 'bench-press', '   ')
    expect((await db.workouts.get(id))!.exerciseNotes).toEqual({})
  })
})

describe('replaceExercise (swap)', () => {
  it('keeps the planned sets and reps and the spot in the session', async () => {
    const id = await startWorkout('day-push')
    expect(await replaceExercise(id, 'bench-press', 'db-bench-press')).toBe(true)
    const w = (await db.workouts.get(id))!
    expect(w.exerciseOrder).toEqual(['db-bench-press', 'lateral-raise'])
    expect(w.targets['db-bench-press']).toEqual({ sets: 3, repMin: 6, repMax: 8 })
    expect(w.targets['bench-press']).toBeUndefined()
    expect(await setsOf(id, 'db-bench-press')).toHaveLength(3)
  })

  it('refuses an exercise that is already in the session, changing nothing', async () => {
    const id = await startWorkout('day-push')
    const before = await db.workouts.get(id)
    expect(await replaceExercise(id, 'bench-press', 'lateral-raise')).toBe(false)
    expect(await db.workouts.get(id)).toEqual(before)
    expect(await setsOf(id, 'bench-press')).toHaveLength(3)
  })
})

describe('switchVariant (same lift, other equipment)', () => {
  it('moves ticked sets and the note, and prefills the rest from the other version', async () => {
    const id = await startWorkout('day-push')
    const [first] = await setsOf(id, 'bench-press')
    await updateSet(first!.id, { kg: 22.5, reps: 8, done: true, completedAt: 1 })
    await setExerciseNote(id, 'bench-press', 'rack was busy')
    expect(await switchVariant(id, 'bench-press', 'db-bench-press')).toBe(true)

    const w = (await db.workouts.get(id))!
    expect(w.exerciseOrder).toEqual(['db-bench-press', 'lateral-raise'])
    expect(w.exerciseNotes).toEqual({ 'db-bench-press': 'rack was busy' })
    const moved = await setsOf(id, 'db-bench-press')
    expect(moved.map((s) => [s.order, s.kg, s.done])).toEqual([[0, 22.5, true], [1, null, false], [2, null, false]])
    expect(await setsOf(id, 'bench-press')).toHaveLength(0)
  })

  it('refuses a version that is already in the session', async () => {
    const id = await startWorkout('day-push')
    expect(await switchVariant(id, 'bench-press', 'lateral-raise')).toBe(false)
    expect(await setsOf(id, 'bench-press')).toHaveLength(3)
  })
})

describe('supersets in a workout', () => {
  const pairs = async (id: string) => (await db.workouts.get(id))!.pairs

  it('come from the plan and follow swaps and removals', async () => {
    await db.splitDays.put({ ...day, exercises: [{ ...day.exercises[0]!, withNext: true }, day.exercises[1]!] })
    const id = await startWorkout('day-push')
    expect(await pairs(id)).toEqual([['bench-press', 'lateral-raise']])
    await replaceExercise(id, 'lateral-raise', 'cable-lateral-raise')
    await switchVariant(id, 'bench-press', 'db-bench-press')
    expect(await pairs(id)).toEqual([['db-bench-press', 'cable-lateral-raise']])
    await removeExercise(id, 'db-bench-press')
    expect(await pairs(id)).toEqual([])
  })

  it('are absent from a plan without them', async () => {
    expect(await pairs(await startWorkout('day-push'))).toBeUndefined()
  })
})

describe('setRemainingWeight', () => {
  it('changes only working sets that are not ticked', async () => {
    const id = await startWorkout('day-push')
    const [a, b] = await setsOf(id, 'bench-press')
    await updateSet(a!.id, { kg: 10, reps: 8, isWarmup: true })
    await updateSet(b!.id, { kg: 20, reps: 8, done: true })
    await setRemainingWeight(id, 'bench-press', 22.5)
    expect((await setsOf(id, 'bench-press')).map((s) => s.kg)).toEqual([10, 20, 22.5])
  })
})

describe('setLoadRule', () => {
  const d1 = new Date(2026, 8, 21, 18, 0)
  const d2 = new Date(2026, 8, 24, 18, 0)
  const full = { mode: 'total', barKg: 0 } as const

  async function twoSessions() {
    const w1 = await startWorkout('day-push', d1)
    await logAll(w1, 'bench-press', 40, 5, d1.getTime() + 1000)
    await finishWorkout(w1, d1.getTime() + 3_600_000)
    return startWorkout('day-push', d2)
  }
  const best = async (id: string) => (await historyBestsFor('bench-press', (await db.workouts.get(id))!)).kgByReps[5]

  it('recounts past sets when they were always typed this way', async () => {
    const id = await twoSessions()
    expect(await best(id)).toBe(100)
    await setLoadRule('bench-press', full, true, id)
    expect(await best(id)).toBe(40)
    expect((await setsOf(id, 'bench-press')).map((s) => s.kg)).toEqual([40, 40, 40])
  })

  it('from now on: past totals stay, and prefilled and previous numbers are converted', async () => {
    const id = await twoSessions()
    const [first] = await setsOf(id, 'bench-press')
    await updateSet(first!.id, { kg: 105 }) // typed today as the full weight, before changing the rule
    await setLoadRule('bench-press', full, false, id)
    expect(await best(id)).toBe(100)
    expect((await setsOf(id, 'bench-press')).map((s) => s.kg)).toEqual([105, 100, 100])
    const prev = await previousSetsFor('bench-press', (await db.workouts.get(id))!)
    expect(prev.map((s) => s.kg)).toEqual([100, 100, 100])
  })
})

describe('what to lift today', () => {
  const at = (d: number) => new Date(2026, 8, d, 18, 0)
  async function session(d: number, kg: number, reps: number, dayId = 'day-push') {
    const id = await startWorkout(dayId, at(d))
    await logAll(id, 'bench-press', kg, reps, at(d).getTime() + 1000)
    await finishWorkout(id, at(d).getTime() + 3_600_000)
  }
  const numbers = async (id: string) => (await setsOf(id, 'bench-press')).map((s) => [s.kg, s.reps])

  it('fills in more weight after the top of the range, and can go back to last time without touching ticked sets', async () => {
    await session(21, 20, 8)
    const id = await startWorkout('day-push', at(24))
    expect(await numbers(id)).toEqual([[21.25, 6], [21.25, 6], [21.25, 6]]) // 2.5 kg more on the bar
    const [first] = await setsOf(id, 'bench-press')
    await updateSet(first!.id, { done: true, completedAt: at(24).getTime() + 1 })
    await fillSets(id, 'bench-press', [{ kg: 20, reps: 8 }])
    expect(await numbers(id)).toEqual([[21.25, 6], [20, 8], [20, 8]])
  })

  it('looks at the last two sessions, each with the range planned that day', async () => {
    await session(21, 40, 4)
    await session(24, 40, 5)
    const id = await startWorkout('day-push', at(27))
    // Total 100 kg, so 10 kg off: 5 a side.
    expect(await numbers(id)).toEqual([[35, 6], [35, 6], [35, 6]])
    expect((await exerciseHistory('bench-press', (await db.workouts.get(id))!)).suggestion?.kind).toBe('down')
  })

  it('only suggests weights the gym has plates for', async () => {
    await session(21, 20, 8)
    const settings = (await db.settings.get('app'))!
    await db.settings.put({ ...settings, plates: { ...settings.plates, kg: [20, 10, 5, 2.5] } })
    expect(await numbers(await startWorkout('day-push', at(24)))).toEqual([[22.5, 6], [22.5, 6], [22.5, 6]])
  })

  it('repeats warm-ups as they were', async () => {
    const id = await startWorkout('day-push', at(21))
    await logAll(id, 'bench-press', 20, 8, at(21).getTime() + 1000)
    const [warm] = await setsOf(id, 'bench-press')
    await updateSet(warm!.id, { isWarmup: true, kg: 5, reps: 12 })
    await addSet(id, 'bench-press')
    const added = (await setsOf(id, 'bench-press')).at(-1)!
    await updateSet(added.id, { done: true, completedAt: at(21).getTime() + 9000 })
    await finishWorkout(id, at(21).getTime() + 3_600_000)
    expect(await numbers(await startWorkout('day-push', at(24)))).toEqual([[5, 12], [21.25, 6], [21.25, 6], [21.25, 6]])
  })

  it('converts suggested numbers too when the way weight is typed changes from now on', async () => {
    await session(21, 20, 8)
    const id = await startWorkout('day-push', at(24))
    await setLoadRule('bench-press', { mode: 'total', barKg: 0 }, false, id)
    expect(await numbers(id)).toEqual([[62.5, 6], [62.5, 6], [62.5, 6]])
    expect((await exerciseHistory('bench-press', (await db.workouts.get(id))!)).suggestion?.sets[0]).toEqual({ kg: 62.5, reps: 6 })
  })
})

describe('workout lifecycle', () => {
  it('starts from a split day with the planned exercises, targets and empty sets', async () => {
    const id = await startWorkout('day-push', new Date(2026, 8, 21, 18, 0))
    const w = (await db.workouts.get(id))!
    expect(w.name).toBe('Push')
    expect(w.date).toBe('2026-09-21')
    expect(w.exerciseOrder).toEqual(['bench-press', 'lateral-raise'])
    expect(w.targets['bench-press']).toEqual({ sets: 3, repMin: 6, repMax: 8 })
    const bench = await setsOf(id, 'bench-press')
    expect(bench).toHaveLength(3)
    expect(bench.every((s) => s.kg === null && s.reps === null && !s.done)).toBe(true)
  })

  it('returns the in-progress workout instead of starting a second one', async () => {
    const a = await startWorkout('day-push')
    const b = await startWorkout(null)
    expect(b).toBe(a)
    expect((await getActiveWorkout())?.id).toBe(a)
  })

  it('finishing drops unticked sets and exercises with nothing logged', async () => {
    const id = await startWorkout('day-push', new Date(2026, 8, 21, 18, 0))
    const [first] = await setsOf(id, 'bench-press')
    await updateSet(first!.id, { kg: 100, reps: 5, done: true, completedAt: Date.now() })
    await finishWorkout(id, new Date(2026, 8, 21, 19, 0).getTime())
    const w = (await db.workouts.get(id))!
    expect(w.endedAt).not.toBeNull()
    expect(w.exerciseOrder).toEqual(['bench-press'])
    expect(await db.sets.where('workoutId').equals(id).count()).toBe(1)
    expect(await getActiveWorkout()).toBeUndefined()
  })

  it('prefills the next session with the suggestion and exposes the last one as PREVIOUS', async () => {
    const monday = new Date(2026, 8, 21, 18, 0)
    const first = await startWorkout('day-push', monday)
    await logAll(first, 'bench-press', 100, 5, monday.getTime() + 60_000)
    await finishWorkout(first, monday.getTime() + 3_600_000)

    const thursday = new Date(2026, 8, 24, 18, 0)
    const second = await startWorkout('day-push', thursday)
    const bench = await setsOf(second, 'bench-press')
    // 5 reps is under the 6–8 planned: same weight, one more.
    expect(bench.map((s) => [s.kg, s.reps])).toEqual([
      [100, 6],
      [100, 6],
      [100, 6],
    ])
    // Lateral raise was never logged: still empty.
    expect((await setsOf(second, 'lateral-raise')).every((s) => s.kg === null)).toBe(true)

    const w = (await db.workouts.get(second))!
    const prev = await previousSetsFor('bench-press', w)
    expect(prev).toHaveLength(3)
    expect(prev.every((s) => s.workoutId === first)).toBe(true)
  })

  it('builds history bests only from sessions before the one being viewed', async () => {
    const d1 = new Date(2026, 8, 21, 18, 0)
    const w1 = await startWorkout('day-push', d1)
    await logAll(w1, 'bench-press', 100, 5, d1.getTime() + 1000)
    await finishWorkout(w1, d1.getTime() + 3_600_000)

    const d2 = new Date(2026, 8, 24, 18, 0)
    const w2 = await startWorkout('day-push', d2)
    await logAll(w2, 'bench-press', 110, 5, d2.getTime() + 1000)
    await finishWorkout(w2, d2.getTime() + 3_600_000)

    const bests1 = await historyBestsFor('bench-press', (await db.workouts.get(w1))!)
    const bests2 = await historyBestsFor('bench-press', (await db.workouts.get(w2))!)
    expect(bests1.count).toBe(0)
    expect(bests2.kgByReps[5]).toBe(220) // 100 a side plus the 20 kg bar
  })

  it('adds, replaces and removes exercises and sets', async () => {
    const id = await startWorkout('day-push')
    await addExercise(id, 'dips')
    let w = (await db.workouts.get(id))!
    expect(w.exerciseOrder).toEqual(['bench-press', 'lateral-raise', 'dips'])
    expect(await setsOf(id, 'dips')).toHaveLength(3)

    await replaceExercise(id, 'lateral-raise', 'cable-lateral-raise')
    w = (await db.workouts.get(id))!
    expect(w.exerciseOrder).toEqual(['bench-press', 'cable-lateral-raise', 'dips'])
    expect(await setsOf(id, 'lateral-raise')).toHaveLength(0)
    expect(await setsOf(id, 'cable-lateral-raise')).toHaveLength(2) // keeps the planned set count

    await addSet(id, 'dips')
    expect(await setsOf(id, 'dips')).toHaveLength(4)

    await removeExercise(id, 'dips')
    w = (await db.workouts.get(id))!
    expect(w.exerciseOrder).toEqual(['bench-press', 'cable-lateral-raise'])
    expect(w.targets.dips).toBeUndefined()
    expect(await setsOf(id, 'dips')).toHaveLength(0)
  })

  it('deleting a workout removes its sets', async () => {
    const id = await startWorkout('day-push')
    await deleteWorkout(id)
    expect(await db.workouts.count()).toBe(0)
    expect(await db.sets.count()).toBe(0)
  })
})
