import 'fake-indexeddb/auto'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

/** What the notification knows. Answers carry the state from when they were asked, a moment earlier. */
const native = vi.hoisted(() => ({ active: false, restEndAt: null as number | null, asked: 0 }))

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }) },
}))
vi.mock('./workoutClockPlugin', () => ({
  WorkoutClock: {
    addListener: async () => ({ remove: async () => {} }),
    hide: async () => void (native.active = false),
    show: async (o: { restEndAt: number | null }) => {
      native.active = true
      native.restEndAt = o.restEndAt
    },
    getState: async () => {
      native.asked++
      const answer = { active: native.active, restEndAt: native.restEndAt }
      await new Promise((r) => setTimeout(r, 30))
      return answer
    },
  },
}))

const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
vi.stubGlobal('document', page)

const { db } = await import('../db/db')
const { restTimer } = await import('../lib/restTimer')
const { startWorkoutClock } = await import('./workoutClock')

const set = (id: string, done: boolean) => ({
  id, workoutId: 'w1', exerciseId: 'bench-press', date: '2026-12-23', order: 0, kg: 20, reps: 8, isWarmup: false, done,
})

beforeAll(async () => {
  await db.workouts.put({
    id: 'w1', date: '2026-12-23', splitDayId: null, name: 'Push', startedAt: 1, endedAt: null, notes: '', exerciseOrder: ['bench-press'], exerciseNotes: {}, targets: {},
  })
  await db.sets.put(set('s1', false))
  startWorkoutClock()
  await vi.waitFor(() => expect(native.active).toBe(true))
})
afterAll(() => {
  restTimer.stop()
  vi.unstubAllGlobals()
})

it('keeps a rest that starts while the notification is being asked about the last one', async () => {
  const before = native.asked
  await db.sets.put(set('s1', true)) // the ticked set makes the app ask…
  await vi.waitFor(() => expect(native.asked).toBeGreaterThan(before), { interval: 1 })
  restTimer.start('w1', 90) // …and the rest starts before the answer is back
  await new Promise((r) => setTimeout(r, 80))
  expect(restTimer.get()).not.toBeNull()
  expect(native.restEndAt).toBe(restTimer.get()!.endAt)
})

it('still follows a rest changed in the notification while the app was away', async () => {
  native.restEndAt! += 15_000
  page.dispatchEvent(new Event('visibilitychange'))
  await vi.waitFor(() => expect(restTimer.get()!.endAt).toBe(native.restEndAt))
  await new Promise((r) => setTimeout(r, 40))
  native.restEndAt = null // Skip
  page.dispatchEvent(new Event('visibilitychange'))
  await vi.waitFor(() => expect(restTimer.get()).toBeNull())
})
