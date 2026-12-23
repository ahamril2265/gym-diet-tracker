import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../db/defaults'
import type { Split, SplitDay } from '../db/types'
import { dueReminders, isPlannedReminderId, nextReminderCheck, planReminders, type ReminderContext } from './reminders'

const on = {
  workout: { enabled: true, time: '18:00' },
  weighIn: { enabled: true, time: '07:30' },
  water: { enabled: true, time: '11:00' },
}
const ctx: ReminderContext = { trainingDay: 'Push', trainedToday: false, weighedToday: false, water: 500, waterGoal: 2000 }
const at = (h: number, m = 0) => new Date(2026, 8, 27, h, m)
const kinds = (list: { kind: string }[]) => list.map((r) => r.kind)

describe('dueReminders', () => {
  it('only fires reminders whose time has passed', () => {
    expect(kinds(dueReminders(at(7, 29), on, ctx))).toEqual([])
    expect(kinds(dueReminders(at(7, 30), on, ctx))).toEqual(['weighIn'])
    expect(kinds(dueReminders(at(12), on, ctx))).toEqual(['weighIn', 'water'])
    expect(kinds(dueReminders(at(19), on, ctx))).toEqual(['workout', 'weighIn', 'water'])
  })

  it('skips reminders that are off, already handled, or no longer needed', () => {
    expect(dueReminders(at(19), DEFAULT_SETTINGS.reminders, ctx)).toEqual([]) // all off by default
    expect(kinds(dueReminders(at(19), on, ctx, new Set(['weighIn'])))).toEqual(['workout', 'water'])
    expect(kinds(dueReminders(at(19), on, { ...ctx, trainedToday: true, weighedToday: true, water: 2000 }))).toEqual([])
    expect(kinds(dueReminders(at(19), on, { ...ctx, trainingDay: null }))).toEqual(['weighIn', 'water']) // rest day
  })

  it('writes helpful text', () => {
    const [workout] = dueReminders(at(19), on, ctx)
    expect(workout).toMatchObject({ title: 'Time to train', body: 'Push day is on the plan today.' })
  })
})

describe('nextReminderCheck', () => {
  it('wakes at the next enabled reminder time today', () => {
    expect(nextReminderCheck(at(6), on)).toEqual(at(7, 30))
    expect(nextReminderCheck(at(7, 30), on)).toEqual(at(11))
    expect(nextReminderCheck(at(12), on)).toEqual(at(18))
  })

  it('wakes at midnight once today’s reminders have passed', () => {
    expect(nextReminderCheck(at(19), on)).toEqual(new Date(2026, 8, 28, 0, 0))
  })

  it('never wakes when every reminder is off', () => {
    expect(nextReminderCheck(at(6), DEFAULT_SETTINGS.reminders)).toBeNull()
    expect(nextReminderCheck(at(6), { ...on, weighIn: { enabled: false, time: '07:30' } })).toEqual(at(11))
  })
})

describe('planReminders', () => {
  // 27 Sep 2026 is a Sunday. Push on Mon/Thu, rest otherwise.
  const split = { id: 's', name: 'S', schedule: [null, 'push', null, null, 'push', null, null], createdAt: 0 } as unknown as Split
  const splitDays = [{ id: 'push', splitId: 's', name: 'Push', order: 0, exercises: [] }] as SplitDay[]
  const full = { ...ctx, split, splitDays }

  it('plans each enabled reminder for the coming days, in time order', () => {
    const plan = planReminders(at(6), on, full, new Set(), 3)
    expect(plan.map((p) => `${p.at.getDate()} ${p.kind}`)).toEqual([
      '27 weighIn', '27 water',
      '28 weighIn', '28 water', '28 workout', // Monday is a Push day
      '29 weighIn', '29 water',
    ])
    expect(plan.every((p) => isPlannedReminderId(p.id))).toBe(true)
    expect(new Set(plan.map((p) => p.id)).size).toBe(plan.length)
  })

  it('skips today once a reminder is past, handled or no longer needed', () => {
    const today = (p: ReturnType<typeof planReminders>) => p.filter((x) => x.at.getDate() === 27).map((x) => x.kind)
    expect(today(planReminders(at(12), on, full, new Set(), 2))).toEqual([]) // 07:30 and 11:00 have passed
    expect(today(planReminders(at(6), on, { ...full, weighedToday: true, water: 2000 }, new Set(), 2))).toEqual([])
    expect(today(planReminders(at(6), on, full, new Set(['water']), 2))).toEqual(['weighIn'])
  })

  it('keeps the same id for the same reminder across re-plans', () => {
    const a = planReminders(at(6), on, full, new Set(), 2).find((p) => p.kind === 'water')!
    const b = planReminders(at(9), on, full, new Set(), 2).find((p) => p.kind === 'water')!
    expect(a.id).toBe(b.id)
  })

  it('rotation plans: a workout reminder every day naming the routine up next, skipped once trained today', () => {
    const workoutOnly = { ...DEFAULT_SETTINGS.reminders, workout: { enabled: true, time: '18:00' } }
    const rotation = { ...full, split: { ...split, mode: 'rotation' as const }, trainingDay: 'Legs' }
    const plan = planReminders(at(6), workoutOnly, rotation, new Set(), 3)
    expect(plan.map((p) => `${p.at.getDate()} ${p.body}`)).toEqual([
      '27 Legs day is on the plan today.',
      '28 Legs day is on the plan today.',
      '29 Legs day is on the plan today.',
    ])
    expect(planReminders(at(6), workoutOnly, { ...rotation, trainedToday: true }, new Set(), 2).map((p) => p.at.getDate())).toEqual([28])
  })

  it('plans nothing when reminders are off or there is no split for workouts', () => {
    expect(planReminders(at(6), DEFAULT_SETTINGS.reminders, full)).toEqual([])
    expect(planReminders(at(6), { ...DEFAULT_SETTINGS.reminders, workout: { enabled: true, time: '18:00' } }, { ...full, split: null })).toEqual([])
  })
})
