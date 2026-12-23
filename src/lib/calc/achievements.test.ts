import { describe, expect, it } from 'vitest'
import type { ISODate } from '../../db/types'
import { addDays } from '../date'
import { computeAchievements, firstReach, type AchievementInput, type Badge } from './achievements'

// 2026-11-02 is a Monday.
const MON = '2026-11-02'

function input(over: Partial<AchievementInput> = {}): AchievementInput {
  return {
    today: '2026-11-30',
    workouts: [],
    sets: [],
    schedule: null,
    foodDays: [],
    water: [],
    bodyWeights: [],
    measurementDates: [],
    photoDates: [],
    profileWeightKg: 80,
    proteinTarget: 150,
    waterGoal: 2000,
    ...over,
  }
}

let n = 0
/** A finished workout on `date` with working sets of `exerciseId` at kg × reps. */
function session(date: ISODate, exerciseId = 'bench-press', lifts: [number, number][] = [[60, 5]]) {
  const id = `w${++n}`
  return {
    workout: { id, date, startedAt: Date.parse(`${date}T10:00:00`), splitDayId: null as string | null },
    sets: lifts.map(([kg, reps], order) => ({ id: `${id}-s${order}`, workoutId: id, exerciseId, date, order, kg, reps, isWarmup: false, done: true })),
  }
}

function withSessions(list: ReturnType<typeof session>[], over: Partial<AchievementInput> = {}) {
  return input({ workouts: list.map((s) => s.workout), sets: list.flatMap((s) => s.sets), ...over })
}

const get = (badges: Badge[], id: string) => {
  const b = badges.find((x) => x.id === id)
  if (!b) throw new Error(`no badge ${id}`)
  return b
}

describe('firstReach', () => {
  it('returns the first date the goal is reached, or null', () => {
    const pts = [
      { date: '2026-01-01', value: 1 },
      { date: '2026-01-05', value: 3 },
    ]
    expect(firstReach(pts, 2)).toBe('2026-01-05')
    expect(firstReach(pts, 4)).toBeNull()
  })
})

describe('computeAchievements', () => {
  it('starts with nothing unlocked and no progress', () => {
    const badges = computeAchievements(input())
    expect(badges.length).toBe(31)
    expect(badges.every((b) => b.unlockedOn === null && b.current === 0)).toBe(true)
    expect(new Set(badges.map((b) => b.id)).size).toBe(badges.length)
  })

  it('counts workouts and dates the unlock to the 10th', () => {
    const list = Array.from({ length: 12 }, (_, i) => session(addDays(MON, i)))
    const b = computeAchievements(withSessions(list))
    expect(get(b, 'first-workout').unlockedOn).toBe(MON)
    expect(get(b, 'workouts-10')).toMatchObject({ unlockedOn: addDays(MON, 9), current: 12, tier: 1 })
    expect(get(b, 'workouts-50')).toMatchObject({ unlockedOn: null, current: 12, tier: 2 })
  })

  it('ignores days after today', () => {
    const b = computeAchievements(withSessions([session('2026-12-05')]))
    expect(get(b, 'first-workout').unlockedOn).toBeNull()
  })

  describe('streak', () => {
    it('counts planned rest days and remembers the best run', () => {
      // Training Mon/Wed/Fri, rest otherwise: 2 weeks of perfect training = 14-day run, then a missed Monday.
      const schedule = [null, 'a', null, 'a', null, 'a', null]
      const days = [0, 2, 4, 7, 9, 11].map((d) => addDays(MON, d))
      const b = computeAchievements(withSessions(days.map((d) => session(d)), { schedule, today: addDays(MON, 20) }))
      expect(get(b, 'streak-7').unlockedOn).toBe(addDays(MON, 6))
      // Run is Mon 2 → Sun 15 (14 days); Mon 16 missed breaks it.
      expect(get(b, 'streak-7').current).toBe(14)
      expect(get(b, 'streak-30').unlockedOn).toBeNull()
    })

    it('without a split, only trained days count', () => {
      const days = [0, 1, 2, 4].map((d) => addDays(MON, d))
      const b = computeAchievements(withSessions(days.map((d) => session(d)), { today: addDays(MON, 4) }))
      expect(get(b, 'streak-7').current).toBe(3)
    })

    it("doesn't break on today before you've trained", () => {
      const days = [0, 1, 2].map((d) => addDays(MON, d))
      const b = computeAchievements(withSessions(days.map((d) => session(d)), { today: addDays(MON, 3) }))
      expect(get(b, 'streak-7').current).toBe(3)
    })
  })

  it('counts perfect weeks only when every planned day was trained', () => {
    const schedule = [null, 'a', null, 'a', null, 'a', null]
    const week1 = [0, 2, 4].map((d) => addDays(MON, d))
    const week2 = [7, 9].map((d) => addDays(MON, d)) // Friday missed
    const week3 = [14, 16, 18].map((d) => addDays(MON, d))
    const b = computeAchievements(withSessions([...week1, ...week2, ...week3].map((d) => session(d)), { schedule }))
    expect(get(b, 'perfect-week-1').unlockedOn).toBe(addDays(MON, 4))
    expect(get(b, 'perfect-week-4').current).toBe(2)
  })

  it('rotation plans: a perfect week means every routine done that week', () => {
    const s = (date: string, splitDayId: string) => {
      const x = session(date)
      return { ...x, workout: { ...x.workout, splitDayId } }
    }
    const list = [
      s(MON, 'push'),
      s(addDays(MON, 3), 'pull'),
      s(addDays(MON, 6), 'legs'), // week 1 complete on Sunday
      s(addDays(MON, 8), 'push'),
      s(addDays(MON, 10), 'pull'), // week 2 missing legs
    ]
    const b = computeAchievements(withSessions(list, { rotation: ['push', 'pull', 'legs'] }))
    expect(get(b, 'perfect-week-1').unlockedOn).toBe(addDays(MON, 6))
    expect(get(b, 'perfect-week-4').current).toBe(1)
  })

  it('rotation plans: streaks allow two rest days in a row', () => {
    const days = [0, 3, 6, 9].map((d) => addDays(MON, d)) // every third day
    const b = computeAchievements(withSessions(days.map((d) => session(d)), { rotation: ['a'], today: addDays(MON, 9) }))
    expect(get(b, 'streak-7')).toMatchObject({ unlockedOn: addDays(MON, 6), current: 10 })
  })

  it('needs a split for perfect weeks', () => {
    const b = computeAchievements(withSessions([session(MON)]))
    expect(get(b, 'perfect-week-1').current).toBe(0)
  })

  it('replays PRs like the workout summary: the first session is only a baseline', () => {
    const b = computeAchievements(
      withSessions([
        session(MON, 'bench-press', [[60, 5]]),
        session(addDays(MON, 2), 'bench-press', [[60, 5]]), // same: no PR
        session(addDays(MON, 4), 'bench-press', [
          [62.5, 5],
          [65, 5],
        ]), // two PRs
      ]),
    )
    expect(get(b, 'prs-1')).toMatchObject({ unlockedOn: addDays(MON, 4), current: 2 })
  })

  it('totals volume over working sets only', () => {
    const s = session(MON, 'back-squat', [[100, 10]])
    s.sets.push({ ...s.sets[0]!, id: 'warm', isWarmup: true, kg: 500, reps: 10 })
    const b = computeAchievements(withSessions([s]))
    expect(get(b, 'volume-10000').current).toBe(1000)
  })

  describe('lift ratios', () => {
    it('uses the latest weigh-in on or before the lift', () => {
      const b = computeAchievements(
        withSessions([session(addDays(MON, 5), 'bench-press', [[80, 1]])], {
          bodyWeights: [
            { date: MON, kg: 84 },
            { date: addDays(MON, 3), kg: 79.5 },
            { date: addDays(MON, 10), kg: 90 },
          ],
        }),
      )
      expect(get(b, 'bench-bw')).toMatchObject({ unlockedOn: addDays(MON, 5), current: 1 })
    })

    it('falls back to profile weight and rounds down', () => {
      const b = computeAchievements(withSessions([session(MON, 'deadlift', [[159.5, 1]])], { profileWeightKg: 80 }))
      expect(get(b, 'deadlift-bw')).toMatchObject({ unlockedOn: null, current: 1.99 })
    })

    it('ignores other exercises and warm-ups', () => {
      const s = session(MON, 'front-squat', [[200, 1]])
      const b = computeAchievements(withSessions([s]))
      expect(get(b, 'squat-bw').current).toBe(0)
    })
  })

  it('counts food, protein and water days', () => {
    const days = Array.from({ length: 8 }, (_, i) => addDays(MON, i))
    const b = computeAchievements(
      input({
        foodDays: days.map((date, i) => ({ date, protein: i % 2 ? 149.6 : 120 })),
        water: days.map((date, i) => ({ date, ml: i < 7 ? 2000 : 1999 })),
      }),
    )
    expect(get(b, 'food-days-7').unlockedOn).toBe(addDays(MON, 6))
    expect(get(b, 'protein-days-7').current).toBe(4) // 149.6 rounds to 150
    expect(get(b, 'water-days-7').unlockedOn).toBe(addDays(MON, 6))
  })

  it('unlocks body badges from weigh-ins, photos and measurements', () => {
    const b = computeAchievements(
      input({
        bodyWeights: Array.from({ length: 10 }, (_, i) => ({ date: addDays(MON, i), kg: 80 })),
        photoDates: [addDays(MON, 3), addDays(MON, 3)],
        measurementDates: [addDays(MON, 1)],
      }),
    )
    expect(get(b, 'weigh-ins-10').unlockedOn).toBe(addDays(MON, 9))
    expect(get(b, 'first-photo')).toMatchObject({ unlockedOn: addDays(MON, 3), current: 1, tier: 0 })
    expect(get(b, 'first-measurement').unlockedOn).toBe(addDays(MON, 1))
  })
})
