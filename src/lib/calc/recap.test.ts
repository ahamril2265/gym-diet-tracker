import { describe, expect, it } from 'vitest'
import type { ISODate, Workout, WorkoutSet } from '../../db/types'
import { fromISODate } from '../date'
import { formatWeekRange } from '../format'
import { defaultRecapWeek, recapWeeks, weekRecap, type RecapData } from './recap'

// Monday 14 to Sunday 20 December 2026.
const MON = '2026-12-14'
const TODAY = '2026-12-21'

let n = 0
/** A finished workout with one 5-rep bench set per weight. */
function session(date: ISODate, ...kgs: number[]): { w: Workout; s: WorkoutSet[] } {
  const id = `w${++n}`
  const startedAt = fromISODate(date).getTime() + n
  return {
    w: { id, date, splitDayId: null, name: 'Push', startedAt, endedAt: startedAt + 1, notes: '', exerciseOrder: ['bench-press'], exerciseNotes: {}, targets: {} },
    s: kgs.map((kg, order) => ({ id: `${id}-${order}`, workoutId: id, exerciseId: 'bench-press', date, order, kg, reps: 5, isWarmup: false, done: true })),
  }
}

function data(sessions: ReturnType<typeof session>[], more: Partial<RecapData> = {}): RecapData {
  return {
    today: TODAY,
    workouts: sessions.map((x) => x.w),
    sets: sessions.flatMap((x) => x.s),
    exercises: new Map(),
    foodDays: [],
    bodyWeights: [],
    cardio: [],
    cardioGoal: 150,
    proteinTarget: 150,
    streakRule: { maxRest: 2 },
    ...more,
  }
}

describe('weekRecap', () => {
  it('counts Monday to Sunday and compares with the week before', () => {
    const r = weekRecap(
      data([session('2026-12-13', 100), session(MON, 100, 100), session('2026-12-20', 100), session(TODAY, 100)]),
      MON,
    )
    expect([r.from, r.to, r.inProgress]).toEqual([MON, '2026-12-20', false])
    expect(r.workouts).toHaveLength(2)
    expect(r.workoutsBefore).toBe(1)
    expect(r.trained).toEqual([true, false, false, false, false, false, true])
    expect(r.volumeKg).toBe(1500)
    expect(r.volumeChange).toBe(200)
  })

  it('does not compare a week that is still going', () => {
    const r = weekRecap(data([session('2026-12-16', 100), session(TODAY, 50)]), TODAY)
    expect([r.inProgress, r.workoutsBefore, r.volumeChange]).toEqual([true, null, null])
    expect(weekRecap(data([], { today: '2026-12-20' }), MON).inProgress).toBe(true) // Sunday isn't over
    expect(weekRecap(data([session('2026-12-16', 1)]), MON).workoutsBefore).toBeNull() // nor your first week
  })

  it('counts records against all earlier history and lists the best per exercise', () => {
    const r = weekRecap(data([session('2026-12-01', 80), session('2026-12-15', 85), session('2026-12-17', 90)]), MON)
    expect(r.prCount).toBe(2)
    expect(r.records.map((p) => p.kg)).toEqual([90])
    // The first session of a lift only sets the baseline.
    expect(weekRecap(data([session('2026-12-15', 85)]), MON).prCount).toBe(0)
  })

  it('gives the streak as it stood at the end of that week', () => {
    const d = data([session('2026-12-14', 1), session('2026-12-17', 1)], { today: '2026-12-30' })
    expect(weekRecap(d, MON).streak).toBe(0) // 18, 19, 20 off: broken on Sunday
    const kept = data([session('2026-12-14', 1), session('2026-12-17', 1), session('2026-12-18', 1)], { today: '2026-12-30' })
    expect(weekRecap(kept, MON).streak).toBe(7)
    expect(weekRecap(kept, '2026-12-28').streak).toBe(0)
  })

  it('counts days that reached the protein target', () => {
    const foodDays = [
      { date: '2026-12-13', protein: 200 },
      { date: '2026-12-14', protein: 149.6 },
      { date: '2026-12-15', protein: 149 },
      { date: '2026-12-20', protein: 180 },
    ]
    const r = weekRecap(data([], { foodDays }), MON)
    expect([r.proteinDays, r.foodDays]).toEqual([2, 3])
  })

  it('compares the weight average with the last one before the week', () => {
    const w = (date: ISODate, kg: number) => ({ date, kg })
    const r = weekRecap(data([], { bodyWeights: [w('2026-12-08', 76), w('2026-12-12', 75), w('2026-12-20', 74), w(TODAY, 60)] }), MON)
    expect(r.weight).toEqual({ kg: 74, change: -1.5 })
    expect(weekRecap(data([], { bodyWeights: [w('2026-11-20', 80), w('2026-12-15', 74)] }), MON).weight).toEqual({ kg: 74, change: null })
    expect(weekRecap(data([], { bodyWeights: [w('2026-12-12', 75)] }), MON).weight).toBeNull()
  })
})

describe('which weeks to show', () => {
  it('opens on the last finished week, or this one if that was empty', () => {
    expect(defaultRecapWeek(data([session('2026-12-16', 1)]))).toBe(MON)
    expect(defaultRecapWeek(data([session(TODAY, 1)]))).toBe(TODAY)
  })

  it('goes back to the first week with anything logged', () => {
    expect(recapWeeks(data([session('2026-12-16', 1)], { bodyWeights: [{ date: '2026-12-06', kg: 70 }] }))).toEqual({ first: '2026-11-30', current: TODAY })
    expect(recapWeeks(data([]))).toEqual({ first: TODAY, current: TODAY })
  })
})

it('names a week by its dates', () => {
  expect(formatWeekRange(MON)).toBe('14–20 Dec')
  expect(formatWeekRange('2026-12-28')).toBe('28 Dec – 3 Jan')
})
