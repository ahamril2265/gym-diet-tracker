import { describe, expect, it } from 'vitest'
import type { SplitDay } from '../../db/types'
import { endsRotation, planRotation, rotationLabel } from './rotation'
import { computeStreak, streakTimeline } from './streak'

const day = (id: string, order: number): SplitDay => ({ id, splitId: 's', name: id, order, exercises: [] })
const days = [day('legs', 2), day('push', 0), day('pull', 1)]
const done = (splitDayId: string | null, date: string, startedAt = Date.parse(`${date}T18:00:00`)) => ({ splitDayId, date, startedAt })

describe('planRotation', () => {
  it('starts with the first routine', () => {
    expect(planRotation(days, [], '2026-11-23')).toEqual({ next: days[1], doneToday: null })
  })

  it('a missed day changes nothing: the routine after the last one done is still next', () => {
    // Push on Monday, nothing Tuesday: Wednesday is still Pull.
    expect(planRotation(days, [done('push', '2026-11-23')], '2026-11-25').next?.id).toBe('pull')
  })

  it('follows the last routine done, wrapping around, and ignores other workouts', () => {
    const history = [done('push', '2026-11-20'), done('pull', '2026-11-21'), done('legs', '2026-11-22'), done(null, '2026-11-23'), done('old-day', '2026-11-23')]
    expect(planRotation(days, history, '2026-11-24').next?.id).toBe('push')
  })

  it('doing a routine out of order continues from it', () => {
    expect(planRotation(days, [done('push', '2026-11-20'), done('legs', '2026-11-21')], '2026-11-22').next?.id).toBe('push')
  })

  it('reports the routine finished today', () => {
    const p = planRotation(days, [done('push', '2026-11-23')], '2026-11-23')
    expect(p.doneToday?.name).toBe('push')
    expect(p.next?.id).toBe('pull')
  })

  it('has nothing to offer without routines', () => {
    expect(planRotation([], [done('push', '2026-11-23')], '2026-11-23')).toEqual({ next: null, doneToday: null })
  })
})

describe('number of rotations', () => {
  it('a rotation ends with its last routine, or when starting over without it', () => {
    expect(endsRotation(2, 1, 3)).toBe(true)
    expect(endsRotation(2, null, 3)).toBe(true)
    expect(endsRotation(0, 1, 3)).toBe(true) // the last was skipped
    expect(endsRotation(0, 2, 3)).toBe(false) // already counted with the last
    expect(endsRotation(2, 2, 3)).toBe(false) // the last one twice
    expect(endsRotation(1, 1, 3)).toBe(false)
    expect(endsRotation(1, 0, 3)).toBe(false)
    expect(endsRotation(0, 0, 1)).toBe(true) // a single routine
  })

  it('is shown only for plans with a number', () => {
    expect(rotationLabel({ mode: 'rotation', rotations: 4, rotationsDone: 1 })).toBe('Rotation 2 of 4')
    expect(rotationLabel({ mode: 'rotation', rotations: 4 })).toBe('Rotation 1 of 4')
    expect(rotationLabel({ mode: 'rotation', rotations: 4, rotationsDone: 5 })).toBe('4 of 4 rotations done')
    expect(rotationLabel({ mode: 'rotation', rotations: null, rotationsDone: 9 })).toBeNull()
    expect(rotationLabel({ mode: 'week', rotations: 4 })).toBeNull()
  })
})

describe('rotation streak (up to 2 rest days in a row)', () => {
  it('counts up to two rest days and breaks on the third', () => {
    // Train Mon, rest Tue+Wed, train Thu: 4 days. Then rest Fri, Sat, Sun: the streak breaks on Sun.
    const dates = ['2026-11-02', '2026-11-05']
    expect(computeStreak('2026-11-05', dates, null, 2)).toBe(4)
    expect(computeStreak('2026-11-07', dates, null, 2)).toBe(6)
    expect(computeStreak('2026-11-09', dates, null, 2)).toBe(0)
  })

  it("doesn't break on today before you've trained", () => {
    // Rest Tue, Wed; today (Thu) untrained would be the third rest day, but it isn't over yet.
    expect(computeStreak('2026-11-05', ['2026-11-02'], null, 2)).toBe(3)
  })

  it('timeline matches the weekday rule when no rest allowance is given', () => {
    const schedule = [null, 'a', null, 'a', null, 'a', null]
    const dates = ['2026-11-02', '2026-11-04', '2026-11-06']
    const t = streakTimeline('2026-11-08', dates, { schedule })
    expect(t.map((x) => x.streak)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(computeStreak('2026-11-08', dates, schedule)).toBe(7)
  })
})
