import { describe, expect, it } from 'vitest'
import type { RoundEntry, SplitDay } from '../../db/types'
import { planRotation, rotationLabel, roundFromHistory } from './rotation'
import { computeStreak, streakTimeline } from './streak'

const day = (id: string, order: number): SplitDay => ({ id, splitId: 's', name: id, order, exercises: [] })
const days = [day('legs', 2), day('push', 0), day('pull', 1)]
const done = (dayId: string): RoundEntry => ({ dayId, workoutId: `w-${dayId}` })
const skipped = (dayId: string): RoundEntry => ({ dayId, workoutId: null })
const TODAY = '2026-11-24'

describe('planRotation', () => {
  const next = (...round: RoundEntry[]) => planRotation(days, round, undefined, TODAY).next?.id

  it('offers the earliest routine still to do, whatever the order they are done in', () => {
    expect(next()).toBe('push')
    expect(next(done('push'))).toBe('pull')
    expect(next(done('pull'))).toBe('push')
    expect(next(done('legs'))).toBe('push')
    expect(next(done('legs'), done('push'))).toBe('pull')
  })

  it('leaves out skipped routines', () => {
    expect(next(skipped('push'))).toBe('pull')
    expect(next(done('push'), skipped('pull'))).toBe('legs')
  })

  it('says where each routine stands, in the order of the plan', () => {
    const { routines } = planRotation(days, [done('legs'), skipped('push')], undefined, TODAY)
    expect(routines.map((r) => [r.day.id, r.state])).toEqual([
      ['push', 'skipped'],
      ['pull', 'left'],
      ['legs', 'done'],
    ])
  })

  it('starts over when the routines left to do were deleted from the plan', () => {
    const p = planRotation(days.slice(1), [done('push'), done('pull')], undefined, TODAY)
    expect(p.next?.id).toBe('push')
    expect(p.routines.every((r) => r.state === 'left')).toBe(true)
  })

  it('reports the routine finished today, not one from another day', () => {
    const on = (date: string) => planRotation(days, [done('push')], { splitDayId: 'push', date }, TODAY).doneToday?.name
    expect(on(TODAY)).toBe('push')
    expect(on('2026-11-23')).toBeUndefined()
  })

  it('has nothing to offer without routines', () => {
    expect(planRotation([], [], undefined, TODAY)).toEqual({ next: null, doneToday: null, routines: [] })
  })
})

describe('roundFromHistory (plans that did not keep track)', () => {
  const ids = ['push', 'pull', 'legs', 'cardio']
  const w = (splitDayId: string, id = `w-${splitDayId}`) => ({ id, splitDayId })

  it('counts everything up to the last routine done as handled', () => {
    expect(roundFromHistory(ids, [])).toEqual([])
    expect(roundFromHistory(ids, [w('pull'), w('push')])).toEqual([done('push'), done('pull')])
    expect(roundFromHistory(ids, [w('cardio'), w('legs')])).toEqual([])
  })

  it('marks ones that were passed over as skipped, and does not look into the rotation before', () => {
    expect(roundFromHistory(ids, [w('legs'), w('push'), w('cardio', 'old'), w('pull', 'old')])).toEqual([done('push'), skipped('pull'), done('legs')])
  })

  it('keeps the latest workout of a routine done twice', () => {
    expect(roundFromHistory(ids, [w('pull', 'second'), w('pull', 'first'), w('push')])).toEqual([done('push'), { dayId: 'pull', workoutId: 'second' }])
  })
})

describe('number of rotations', () => {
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
