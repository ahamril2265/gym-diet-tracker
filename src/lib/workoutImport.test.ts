import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed/exercises'
import type { Exercise } from '../db/types'
import { guessExercise, historyMatcher, KNOWN_NAMES, parseCsv, parseDuration, parseWhen, parseWorkoutHistory, toLogged, type HistorySet } from './workoutImport'

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push","28 Mar 2025, 17:29","28 Mar 2025, 18:31","Felt ""strong"", mostly","Bench Press (Barbell)",,"Elbows in",0,"warmup",40,10,,,
"Push","28 Mar 2025, 17:29","28 Mar 2025, 18:31","Felt ""strong"", mostly","Bench Press (Barbell)",,"Elbows in",1,"normal",80,8,,,8.5
"Push","28 Mar 2025, 17:29","28 Mar 2025, 18:31","Felt ""strong"", mostly","Plank",,"",0,"normal",,,,60,
"Push","28 Mar 2025, 17:29","28 Mar 2025, 18:31","Felt ""strong"", mostly","Lateral Raise (Dumbbell)",,"",0,"dropset",10,,,,
"Pull","30 Mar 2025, 9:05","30 Mar 2025, 10:00","","Pull Up",,"",0,"failure",,9,,,
`
const STRONG = `Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE
2024-01-05 18:03:11;"Leg day";1h 5m;"Squat (Barbell)";W;60;5;0;0;"";"";
2024-01-05 18:03:11;"Leg day";1h 5m;"Squat (Barbell)";1;102,5;5;0;0;"";"";
2024-01-05 18:03:11;"Leg day";1h 5m;"Squat (Barbell)";Rest Timer;0;0;0;120;"";"";
2024-01-05 18:03:11;"Leg day";1h 5m;"Squat (Barbell)";2;102,5;4;0;0;"";"";
`

const history = (text: string) => {
  const r = parseWorkoutHistory(text)
  if (!r.ok) throw new Error(r.error)
  return r.history
}

describe('reading the file', () => {
  it('handles quotes, line breaks in quotes, a byte mark and other separators', () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n')).toEqual([['a', 'b'], ['x, "y"\nz', '2']])
    expect(parseCsv('a;b\n1,5;2')).toEqual([['a', 'b'], ['1,5', '2']])
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']])
  })

  it('reads the date styles', () => {
    const at = new Date(2025, 2, 28, 17, 29).getTime()
    for (const s of ['2025-03-28 17:29', '2025-03-28 17:29:00', '28 Mar 2025, 17:29', 'Mar 28, 2025, 5:29 PM', '28 March 2025, 5:29 pm']) expect(parseWhen(s)).toBe(at)
    expect(parseWhen('Mar 28, 2025, 12:05 AM')).toBe(new Date(2025, 2, 28, 0, 5).getTime())
    for (const s of ['', 'yesterday', '31 Feb 2025, 10:00', '28 Foo 2025']) expect(parseWhen(s)).toBeNull()
  })

  it('reads durations', () => {
    expect(['1h 5m', '45m', '01:02:00', '90', ''].map(parseDuration)).toEqual([3_900_000, 2_700_000, 3_720_000, 90_000, null])
  })
})

describe('parseWorkoutHistory', () => {
  it('reads a Hevy file', () => {
    const h = history(HEVY)
    expect(h).toMatchObject({ source: 'hevy', unit: 'kg', skipped: 1 })
    expect(h.workouts.map((w) => [w.name, w.sets.length])).toEqual([['Push', 3], ['Pull', 1]])
    const [push] = h.workouts
    expect(push!.endedAt - push!.startedAt).toBe(62 * 60_000)
    expect(push!.notes).toBe('Felt "strong", mostly')
    expect(push!.exerciseNotes).toEqual({ 'Bench Press (Barbell)': 'Elbows in' })
    expect(push!.sets[0]).toMatchObject({ weight: 40, reps: 10, warmup: true })
    expect(push!.sets[1]).toMatchObject({ weight: 80, reps: 8, warmup: false, rpe: 8.5 })
    expect(push!.sets[2]).toMatchObject({ weight: null, reps: null, seconds: 60 })
  })

  it('reads a Strong file: decimal commas, warm-ups, and no rest timers', () => {
    const h = history(STRONG)
    expect(h).toMatchObject({ source: 'strong', unit: null, skipped: 0 })
    expect(h.workouts).toHaveLength(1)
    expect(h.workouts[0]!.sets.map((s) => [s.weight, s.reps, s.warmup])).toEqual([[60, 5, true], [102.5, 5, false], [102.5, 4, false]])
    expect(h.workouts[0]!.endedAt - h.workouts[0]!.startedAt).toBe(65 * 60_000)
  })

  it('finds the unit in the header or its own column', () => {
    expect(history(HEVY.replace('weight_kg', 'weight_lbs')).unit).toBe('lb')
    expect(history('Date,Workout Name,Exercise Name,Set Order,Weight,Weight Unit,Reps\n2024-01-05 18:03:11,A,Deadlift,1,225,lbs,5').unit).toBe('lb')
  })

  it('gives a workout the same id every time, and another one a different id', () => {
    const ids = history(HEVY).workouts.map((w) => w.id)
    expect(history(HEVY).workouts.map((w) => w.id)).toEqual(ids)
    expect(new Set(ids).size).toBe(2)
    expect(ids.every((id) => /^import-[A-Za-z0-9-]{1,57}$/.test(id))).toBe(true)
  })

  it('explains files it can’t use', () => {
    expect(parseWorkoutHistory('a,b\n1,2')).toMatchObject({ ok: false, error: expect.stringContaining('Hevy or Strong') as string })
    expect(parseWorkoutHistory('')).toMatchObject({ ok: false })
    expect(parseWorkoutHistory(HEVY.replace(/Mar/g, 'März x'))).toMatchObject({ ok: false, error: expect.stringContaining('dates') as string })
  })
})

describe('historyMatcher', () => {
  const library: Exercise[] = SEED_EXERCISES
  const match = historyMatcher(library)

  it.each([
    ['Bench Press (Barbell)', 'bench-press'],
    ['Bench Press (Dumbbell)', 'db-bench-press'],
    ['Bench Press (Smith Machine)', 'smith-bench-press'],
    ['Incline Bench Press (Dumbbell)', 'incline-db-press'],
    ['Squat (Barbell)', 'back-squat'],
    ['Deadlift (Barbell)', 'deadlift'],
    ['Romanian Deadlift (Dumbbell)', 'db-romanian-deadlift'],
    ['Bicep Curl (Dumbbell)', 'db-curl'],
    ['Bent Over Row (Barbell)', 'barbell-row'],
    ['Lat Pulldown (Cable)', 'lat-pulldown'],
    ['Overhead Press (Barbell)', 'overhead-press'],
    ['Shoulder Press (Dumbbell)', 'db-shoulder-press'],
    ['Leg Press (Machine)', 'leg-press'],
    ['Leg Extension (Machine)', 'leg-extension'],
    ['Pull Up', 'pull-up'],
    ['Pull Up (Weighted)', 'pull-up'],
    ['Plank', 'plank'],
  ])('finds %s', (name, id) => {
    expect(match(name)?.id).toBe(id)
  })

  it.each(['Bench Press (Band)', 'Pull Up (Assisted)', 'Zottman Curl (Dumbbell)', 'Squat (Dumbbell)'])('leaves %s for you to decide', (name) => {
    expect(match(name)).toBeNull()
  })

  it('never matches other equipment than the name says', () => {
    for (const e of library) {
      expect(match(`${e.name} (Kettlebell)`)?.equipment ?? 'kettlebell').toBe('kettlebell')
      expect(match(e.name)).toBe(e)
    }
  })

  it('only lists exercises that exist', () => {
    const ids = new Set(library.map((e) => e.id))
    expect(Object.values(KNOWN_NAMES).filter((id) => !ids.has(id))).toEqual([])
  })

  it('guesses the details of a new exercise', () => {
    expect(guessExercise('Zottman Curl (Dumbbell)')).toEqual({ muscle: 'biceps', equipment: 'dumbbell' })
    expect(guessExercise('Leg Press Horizontal (Machine)')).toEqual({ muscle: 'quads', equipment: 'machine' })
    expect(guessExercise('Mystery Move')).toEqual({ muscle: '', equipment: 'bodyweight' })
  })
})

describe('toLogged', () => {
  const s = (o: Partial<HistorySet>): HistorySet => ({ exercise: 'X', weight: null, reps: null, seconds: null, warmup: false, ...o })

  it('converts pounds, and drops the help on assisted lifts', () => {
    expect(toLogged(s({ weight: 225, reps: 5 }), 'Deadlift', 'lb')).toEqual({ kg: 102.058, reps: 5 })
    expect(toLogged(s({ exercise: 'Pull Up (Assisted)', weight: 30, reps: 8 }), 'Pull Up (Assisted)', 'kg')).toEqual({ kg: null, reps: 8 })
  })

  it('logs time the way the exercise counts it', () => {
    expect(toLogged(s({ seconds: 90 }), 'Plank (seconds)', 'kg').reps).toBe(90)
    expect(toLogged(s({ seconds: 1200 }), 'Treadmill Run (minutes)', 'kg').reps).toBe(20)
    expect(toLogged(s({ seconds: 45 }), 'My hold', 'kg').reps).toBe(45)
  })
})
