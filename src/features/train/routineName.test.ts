import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../../db/seed/exercises'
import { setsPerMuscle } from '../../lib/calc/progress'
import { suggestRoutineName } from './routineName'

const map = new Map(SEED_EXERCISES.map((e) => [e.id, e]))
const plan = (exerciseId: string, sets: number) => ({ exerciseId, sets, repMin: 8, repMax: 12 })

describe('suggestRoutineName', () => {
  it('names a routine after its two most-trained muscles', () => {
    expect(suggestRoutineName([plan('bench-press', 4), plan('incline-db-press', 3), plan('tricep-pushdown', 3), plan('lateral-raise', 2)], map)).toBe(
      'Chest & Triceps',
    )
  })

  it('handles a single muscle and an empty routine', () => {
    expect(suggestRoutineName([plan('barbell-curl', 3)], map)).toBe('Biceps')
    expect(suggestRoutineName([], map)).toBe('My routine')
  })

  it('leaves cardio and mobility out of the name', () => {
    const items = [plan('rower-sprint', 8), plan('cat-cow', 6), plan('bench-press', 3), plan('tricep-pushdown', 2)]
    expect(suggestRoutineName(items, map)).toBe('Chest & Triceps')
    expect(suggestRoutineName(items.slice(0, 2), map)).toBe('My routine')
  })
})

describe('setsPerMuscle', () => {
  it("doesn't count cardio or mobility sets", () => {
    const workout = { id: 'w', date: '2026-12-01', startedAt: 0, endedAt: 1 } as Parameters<typeof setsPerMuscle>[0][number]
    const set = (id: string, exerciseId: string, kg: number | null) => ({ id, workoutId: 'w', exerciseId, date: '2026-12-01', order: 0, kg, reps: 30, isWarmup: false, done: true })
    const counts = setsPerMuscle([workout], [set('a', 'rower-sprint', null), set('b', 'dead-hang', null), set('c', 'bench-press', 60)], map, '2026-12-01', '2026-12-01')
    expect(counts).toEqual({ chest: 1 })
  })
})
