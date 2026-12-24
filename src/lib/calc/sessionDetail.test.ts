import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../../db/seed/exercises'
import type { WorkoutSet } from '../../db/types'
import { countUnit } from '../cardio'
import { compareSessions, previousAsTyped, sessionDetail } from './sessionDetail'

const exercises = new Map(SEED_EXERCISES.map((e) => [e.id, e]))
const T0 = 1_000_000_000
const mk = (id: string, exerciseId: string, order: number, kg: number | null, reps: number, atSec: number, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id, workoutId: 'w', exerciseId, date: '2026-12-20', order, kg, reps, isWarmup: false, done: true, completedAt: T0 + atSec * 1000, ...extra,
})
const target = (sets: number, repMin: number, repMax: number) => ({ sets, repMin, repMax })
const workout = {
  id: 'w',
  exerciseOrder: ['bench-press', 'lateral-raise', 'plank', 'tricep-pushdown'],
  targets: { 'bench-press': target(3, 8, 10), 'lateral-raise': target(1, 12, 15) },
  pairs: [['lateral-raise', 'tricep-pushdown']] as [string, string][],
}
const sets = [
  mk('b2', 'bench-press', 2, 22.5, 7, 330),
  mk('bw', 'bench-press', 0, 0, 10, 60, { isWarmup: true }),
  mk('b1', 'bench-press', 1, 20, 8, 150),
  mk('l1', 'lateral-raise', 0, 8, 12, 500),
  mk('t1', 'tricep-pushdown', 0, 25, 12, 505),
  mk('p1', 'plank', 0, null, 45, 700),
  mk('px', 'plank', 1, null, 45, 800, { done: false }),
]

describe('sessionDetail', () => {
  const d = sessionDetail(workout, sets, exercises)
  const [bench, raise, plank] = [d.groups[0]![0]!, d.groups[1]![0]!, d.groups[2]![0]!]

  it('numbers working sets after the warm-ups, with total weights', () => {
    expect(bench.sets.map((s) => [s.id, s.number, s.kg, s.totalKg])).toEqual([['bw', null, 0, 20], ['b1', 1, 20, 60], ['b2', 2, 22.5, 65]])
    expect(bench.volumeKg).toBe(60 * 8 + 65 * 7)
    expect(bench.e1rm).toBeCloseTo(65 * (1 + 7 / 30))
  })

  it('measures rest from the set before, in any exercise, unless ticked together', () => {
    expect(bench.sets.map((s) => s.restMs)).toEqual([null, 90_000, 180_000])
    expect(raise.sets[0]!.restMs).toBe(170_000)
    expect(d.groups[1]![1]!.sets[0]!.restMs).toBeNull() // 5 s after its partner
  })

  it('has no rest times for imported workouts', () => {
    const imported = sessionDetail({ ...workout, id: 'import-hevy-1' }, sets, exercises)
    expect(imported.groups.flat().flatMap((e) => e.sets).every((s) => s.restMs === null)).toBe(true)
  })

  it('keeps a superset together', () => {
    expect(d.groups.map((g) => g.map((e) => e.exerciseId))).toEqual([['bench-press'], ['lateral-raise', 'tricep-pushdown'], ['plank']])
  })

  it('counts sets, reps and muscles, leaving seconds and warm-ups out of the reps', () => {
    expect(d.sets).toBe(5)
    expect(d.reps).toBe(8 + 7 + 12 + 12)
    expect(d.muscles).toEqual([['chest', 2], ['shoulders', 1], ['triceps', 1], ['abs', 1]])
    expect(plank).toMatchObject({ e1rm: 0, volumeKg: 0, target: null })
    expect([countUnit(exercises.get('plank')), countUnit(exercises.get('bench-press'))]).toEqual(['seconds', 'reps'])
  })

  it('checks the plan', () => {
    expect([bench.setsOnTarget, bench.target!.sets, raise.setsOnTarget]).toEqual([1, 3, 1])
  })

  it('copes with a deleted exercise', () => {
    const g = sessionDetail({ ...workout, exerciseOrder: ['gone'], pairs: undefined }, [mk('g', 'gone', 0, 40, 5, 0)], exercises)
    expect(g.groups[0]![0]!.volumeKg).toBe(200)
    expect(g.muscles).toEqual([])
  })
})

describe('previousAsTyped', () => {
  const prev = [mk('a', 'bench-press', 0, 20, 8, 0)]
  it('matches the way this session was typed', () => {
    const own = [mk('b', 'bench-press', 0, 60, 8, 0, { load: { mode: 'total', barKg: 0 } })]
    expect(previousAsTyped(prev, own, exercises.get('bench-press'))[0]!.kg).toBe(60)
    expect(previousAsTyped(prev, prev, exercises.get('bench-press'))[0]!.kg).toBe(20)
  })
})

describe('compareSessions', () => {
  const s = (volumeKg: number, min: number) => ({ volumeKg, durationMs: min * 60_000 })
  it('puts both changes in words', () => {
    expect(compareSessions(s(1060, 40), s(1000, 44))).toBe('+6% volume, 4 min shorter')
    expect(compareSessions(s(900, 45), s(1000, 44))).toBe('−10% volume, 1 min longer')
    expect(compareSessions(s(1001, 44), s(1000, 44))).toBe('Same volume, same length')
    expect(compareSessions(s(0, 44), s(0, 40))).toBe('4 min longer')
  })
})
