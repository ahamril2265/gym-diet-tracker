import { beforeEach, describe, expect, it } from 'vitest'
import { totalKg } from '../lib/calc/load'
import { parseWorkoutHistory, type WorkoutHistory } from '../lib/workoutImport'
import { db } from './db'
import { initDb } from './init'
import { alreadyImported, countImported, importHistory, removeImported, type ExerciseChoice, type ImportOptions } from './workoutImport'
import { previousSetsFor, setLoadRule, startWorkout } from './workouts'

const CSV = `title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe
Push,"28 Mar 2025, 17:00","28 Mar 2025, 18:00",,Bench Press (Barbell),,Elbows in,0,normal,80,8,,,
Push,"28 Mar 2025, 17:00","28 Mar 2025, 18:00",,Bench Press (Dumbbell),,,0,normal,30,10,,,
Push,"28 Mar 2025, 17:00","28 Mar 2025, 18:00",,Odd Move,,,0,normal,12,10,,,
Push,"28 Mar 2025, 17:00","28 Mar 2025, 18:00",,Bench Press (Barbell),,,1,normal,85,6,,,
Skipped,"29 Mar 2025, 17:00","29 Mar 2025, 18:00",,Yoga,,,0,normal,,,,600,
`
const parsed = parseWorkoutHistory(CSV)
const history = (parsed.ok ? parsed.history : null) as WorkoutHistory

const options = (over: Partial<ImportOptions> = {}): ImportOptions => ({
  choices: new Map<string, ExerciseChoice>([
    ['Bench Press (Barbell)', { exerciseId: 'bench-press' }],
    ['Bench Press (Dumbbell)', { exerciseId: 'db-bench-press' }],
    ['Odd Move', { create: { name: 'Odd Move', muscle: 'chest', equipment: 'cable' } }],
    ['Yoga', { skip: true }],
  ]),
  unit: 'kg',
  dumbbells: 'each',
  ...over,
})
const total = async (exerciseId: string) => (await db.sets.where('exerciseId').equals(exerciseId).sortBy('order')).map((s) => totalKg(s.kg!, s.load!))

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
})

describe('importHistory', () => {
  it('adds finished workouts, in order, with new exercises', async () => {
    expect(await importHistory(history, options())).toEqual({ workouts: 1, sets: 4 })
    const [w] = await db.workouts.toArray()
    const odd = (await db.exercises.filter((e) => e.name === 'Odd Move').toArray())[0]!
    expect(w).toMatchObject({ name: 'Push', date: '2025-03-28', splitDayId: null, exerciseOrder: ['bench-press', 'db-bench-press', odd.id], exerciseNotes: { 'bench-press': 'Elbows in' } })
    expect(odd).toMatchObject({ custom: true, muscle: 'chest', equipment: 'cable' })
    const sets = await db.sets.toArray()
    expect(sets.every((s) => s.done && s.completedAt! > w!.startedAt && s.completedAt! <= w!.endedAt!)).toBe(true)
  })

  it('counts the bar once and dumbbells as you say', async () => {
    await importHistory(history, options())
    expect(await total('bench-press')).toEqual([80, 85])
    expect(await total('db-bench-press')).toEqual([60])
    await removeImported()
    await importHistory(history, options({ dumbbells: 'both' }))
    expect(await total('db-bench-press')).toEqual([30])
  })

  it('adds nothing the second time', async () => {
    await importHistory(history, options())
    const exercises = await db.exercises.count()
    expect(await alreadyImported(history)).toBe(1)
    expect(await importHistory(history, options())).toEqual({ workouts: 0, sets: 0 })
    expect([await db.workouts.count(), await db.sets.count(), await db.exercises.count()]).toEqual([1, 4, exercises])
  })

  it('shows up as last time, in the way you type', async () => {
    await importHistory(history, options())
    // Plates on one side of a 20 kg bar.
    expect((await previousSetsFor('bench-press')).map((s) => [s.kg, s.reps])).toEqual([[30, 8], [32.5, 6]])
  })

  it('keeps its weights when past sets are recounted', async () => {
    await importHistory(history, options())
    const id = await startWorkout(null)
    await setLoadRule('bench-press', { mode: 'each', barKg: 0 }, true, id)
    expect(await total('bench-press')).toEqual([80, 85])
  })

  it('can be taken out again without touching your own workouts', async () => {
    const own = await startWorkout(null)
    await importHistory(history, options())
    expect(await countImported()).toBe(1)
    expect(await removeImported()).toBe(1)
    expect((await db.workouts.toArray()).map((w) => w.id)).toEqual([own])
    expect(await db.sets.count()).toBe(0)
  })
})
