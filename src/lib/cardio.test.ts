import { describe, expect, it } from 'vitest'
import type { CardioSession } from './calc/cardio'
import { cardioWeek, sessionFromLog, sessionsFromWorkouts } from './calc/cardio'
import { estimateSessionMinutes, plannedFor } from './calc/workoutTime'
import { cardioExtras, cardioKcal, cardioProblem, distanceFromKm, distanceToKm, isTimedCardio, kindOfExercise, type CardioDraft } from './cardio'
import { formatSet, formatTarget } from './format'
import { SEED_EXERCISES } from '../db/seed/exercises'
import type { Workout, WorkoutSet } from '../db/types'

const TODAY = '2026-12-25'
const walk = (more: Partial<CardioDraft> = {}): CardioDraft => ({ date: TODAY, kind: 'walk', minutes: 30, effort: 'easy', ...more })
const exercises = new Map(SEED_EXERCISES.map((e) => [e.id, e]))

describe('cardioProblem', () => {
  it('accepts a normal entry and explains what is wrong with others', () => {
    expect(cardioProblem(walk({ km: 2.4, incline: 5 }), TODAY)).toBeNull()
    expect(cardioProblem(walk({ minutes: NaN }), TODAY)).toMatch(/whole minutes/)
    expect(cardioProblem(walk({ minutes: 12.5 }), TODAY)).toMatch(/whole minutes/)
    expect(cardioProblem(walk({ minutes: 900 }), TODAY)).toMatch(/600/)
    expect(cardioProblem(walk({ km: NaN }), TODAY)).toMatch(/distance/)
    expect(cardioProblem(walk({ incline: 90 }), TODAY)).toMatch(/40%/)
    expect(cardioProblem(walk({ date: '2026-12-26' }), TODAY)).toMatch(/earlier day/)
  })
})

describe('cardioKcal', () => {
  it('goes by speed and incline for walking and running', () => {
    // 5 km/h on the flat: (83.3 × 0.1 + 3.5) / 3.5 ≈ 3.4 MET for an hour at 75 kg.
    expect(cardioKcal(walk({ minutes: 60, km: 5 }), 75)).toBe(254)
    expect(cardioKcal(walk({ minutes: 60, km: 5, incline: 10 }), 75)).toBeGreaterThan(500)
    expect(cardioKcal({ kind: 'run', minutes: 30, km: 5, effort: 'moderate' }, 75)).toBe(395)
  })

  it('goes by effort for the rest, and never explodes on odd distances', () => {
    const row = (effort: 'easy' | 'hard') => cardioKcal({ kind: 'row', minutes: 20, effort }, 80)
    expect(row('hard')).toBeGreaterThan(row('easy'))
    expect(cardioKcal({ kind: 'run', minutes: 1, km: 50, effort: 'hard' }, 80)).toBeLessThan(30)
  })
})

describe('cardio exercises', () => {
  it('knows which are timed and what they are', () => {
    const timed = SEED_EXERCISES.filter(isTimedCardio)
    expect(timed.map((e) => [e.id, kindOfExercise(e.name)])).toEqual([
      ['rower-sprint', 'row'],
      ['rower-steady', 'row'],
      ['stairmaster', 'stairs'],
      ['incline-walk', 'walk'],
      ['mountain-climber', 'other'],
      ['treadmill-run', 'run'],
      ['bike-steady', 'cycle'],
      ['elliptical', 'elliptical'],
      ['bike-sprint', 'cycle'],
      ['jump-rope', 'rope'],
    ])
    expect(isTimedCardio(exercises.get('plank'))).toBe(false)
    expect(isTimedCardio(undefined)).toBe(false)
  })

  it('says minutes and seconds instead of reps', () => {
    expect(formatSet(0, 20, 'kg', 'minutes')).toBe('20 min')
    expect(formatSet(null, 30, 'kg', 'seconds')).toBe('30 s')
    expect(formatSet(0, 8, 'kg')).toBe('8 reps')
    expect(formatTarget({ sets: 1, repMin: 20, repMax: 25 }, 'minutes')).toBe('1 × 20–25 min')
    expect(formatTarget({ sets: 3, repMin: 8, repMax: 12 })).toBe('3 × 8–12')
  })

  it('counts planned minutes in the session length', () => {
    const plan = (id: string, sets: number, reps: number) => plannedFor({ exerciseId: id, sets, repMin: reps, repMax: reps }, exercises.get(id)!)
    const rest = { compoundSec: 150, accessorySec: 90 }
    expect(estimateSessionMinutes([plan('rower-steady', 1, 25)], rest)).toBe(25)
    expect(estimateSessionMinutes([plan('bench-press', 3, 8)], rest)).toBe(10)
  })
})

describe('distances', () => {
  it('shows km or miles and keeps what was typed', () => {
    expect(cardioExtras({ km: 3.5, incline: 6 }, 'cm')).toBe('3.5 km · 6%')
    expect(cardioExtras({}, 'cm')).toBe('')
    expect(distanceFromKm(distanceToKm(3.1, 'in'), 'in')).toBe(3.1)
  })
})

describe('cardioWeek', () => {
  const log = (date: string, minutes: number, effort: 'easy' | 'moderate' | 'hard'): CardioSession => sessionFromLog({ id: date + minutes, date, at: null, kind: 'run', minutes, effort })

  it('adds up Monday to Sunday, hard minutes twice', () => {
    const w = cardioWeek([log('2026-12-20', 99, 'easy'), log('2026-12-21', 30, 'easy'), log('2026-12-27', 20, 'hard'), log('2026-12-28', 99, 'easy')], '2026-12-21')
    expect([w.minutes, w.counted, w.sessions.length]).toEqual([50, 70, 2])
  })

  it('counts ticked timed cardio in finished workouts, once per exercise', () => {
    const workout = (id: string, endedAt: number | null) => ({ id, date: TODAY, name: 'Upper', startedAt: 1, endedAt }) as Workout
    const set = (workoutId: string, exerciseId: string, reps: number, more: Partial<WorkoutSet> = {}): WorkoutSet => ({
      id: Math.random().toString(),
      workoutId,
      exerciseId,
      date: TODAY,
      order: 0,
      kg: 0,
      reps,
      isWarmup: false,
      done: true,
      ...more,
    })
    const sessions = sessionsFromWorkouts(
      [workout('a', 2), workout('running', null)],
      [
        set('a', 'incline-walk', 10, { km: 0.8, incline: 6 }),
        set('a', 'incline-walk', 5, { km: 0.4, incline: 8 }),
        set('a', 'rower-sprint', 30),
        set('a', 'rower-sprint', 30),
        set('a', 'rower-sprint', 30, { done: false }),
        set('a', 'db-thruster', 12),
        set('a', 'bench-press', 8),
        set('running', 'incline-walk', 20),
      ],
      exercises,
    )
    expect(sessions.map((s) => [s.label, s.minutes, s.km, s.incline, s.workout?.name])).toEqual([
      ['Incline Treadmill Walk', 15, 1.2, 8, 'Upper'],
      ['Rower Sprint', 1, undefined, undefined, 'Upper'],
    ])
  })
})
