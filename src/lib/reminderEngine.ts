import { liveQuery } from 'dexie'
import { db } from '../db/db'
import type { Settings, Split, SplitDay } from '../db/types'
import { isNativeApp } from '../native/platform'
import { planRotation } from './calc/rotation'
import { planForDate } from './calc/schedule'
import { toISODate } from './date'
import { dueReminders, nextReminderCheck, planReminders, showReminderNotification, type DueReminder, type ReminderContext, type ReminderKind } from './reminders'
import { totalMl } from './water'

/*
 * Runs while the app is open (or recently backgrounded): at the next reminder time (one timer, no
 * polling, nothing at all while every reminder is off), when the app becomes visible, and whenever the
 * relevant data changes. Web apps can't schedule alarms that fire while fully closed
 * without a push server, so missed reminders show as banners on Today the next time the app opens.
 */

const KEY = 'gdt.reminders.handled'

interface Handled {
  date: string
  notified: ReminderKind[]
  dismissed: ReminderKind[]
}

function loadHandled(today: string): Handled {
  try {
    const h = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Handled | null
    if (h?.date === today) return h
  } catch {
    // ignore
  }
  return { date: today, notified: [], dismissed: [] }
}

function saveHandled(h: Handled) {
  try {
    localStorage.setItem(KEY, JSON.stringify(h))
  } catch {
    // Storage unavailable: reminders may repeat, nothing worse.
  }
}

let due: DueReminder[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const reminderStore = {
  get: () => due,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
}

async function readContext(): Promise<{ ctx: ReminderContext; reminders: Settings['reminders']; split: Split | null; splitDays: SplitDay[] } | null> {
  const today = toISODate()
  const settings = await db.settings.get('app')
  if (!settings?.onboarded) return null
  const split = settings.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
  const days = split ? await db.splitDays.where('splitId').equals(split.id).toArray() : []
  const [workoutsToday, weight, water] = await Promise.all([
    db.workouts.where('date').equals(today).count(),
    db.bodyWeights.get(today),
    db.water.get(today),
  ])
  let trainingDay: string | null = null
  if (split?.mode === 'rotation') {
    const recent = await db.workouts.orderBy('startedAt').reverse().filter((w) => w.endedAt !== null && w.splitDayId !== null).limit(50).toArray()
    trainingDay = planRotation(days, recent, today).next?.name ?? null
  } else if (split) {
    trainingDay = planForDate(split, days, new Date()).day?.name ?? null
  }
  return {
    reminders: settings.reminders,
    split: split ?? null,
    splitDays: days,
    ctx: {
      trainingDay,
      trainedToday: workoutsToday > 0,
      weighedToday: Boolean(weight),
      water: totalMl(water),
      waterGoal: settings.waterGoalMl,
    },
  }
}

let wake: ReturnType<typeof setTimeout> | undefined

/** One timer for the next moment a reminder can become due (or midnight), replacing any earlier one. */
function scheduleWake(reminders: Settings['reminders'] | null) {
  clearTimeout(wake)
  const at = reminders && nextReminderCheck(new Date(), reminders)
  if (!at) return
  // Capped so a sleeping laptop or a clock change can't leave a stale far-off timer.
  wake = setTimeout(() => void check(), Math.min(at.getTime() - Date.now() + 1000, 6 * 3600_000))
}

async function check() {
  const today = toISODate()
  const data = await readContext()
  scheduleWake(data?.reminders ?? null)
  if (!data) {
    due = []
    return emit()
  }
  const handled = loadHandled(today)
  const native = isNativeApp()
  const list = dueReminders(new Date(), data.reminders, data.ctx, new Set(handled.dismissed))
  for (const r of list) {
    if (handled.notified.includes(r.kind)) continue
    handled.notified.push(r.kind)
    saveHandled(handled)
    // In the Android app, Android already showed it at the right time.
    if (!native) void showReminderNotification(r)
  }
  due = list
  emit()
  if (native) {
    const plan = planReminders(new Date(), data.reminders, { ...data.ctx, split: data.split, splitDays: data.splitDays }, new Set([...handled.dismissed, ...handled.notified]))
    void import('../native/reminders').then((m) => m.syncNativeReminders(plan))
  }
}

export function dismissReminder(kind: ReminderKind) {
  const h = loadHandled(toISODate())
  if (!h.dismissed.includes(kind)) h.dismissed.push(kind)
  saveHandled(h)
  due = due.filter((r) => r.kind !== kind)
  emit()
}

let started = false

export function startReminderEngine() {
  if (started) return
  started = true
  // Re-check whenever the data behind the reminders changes (a weigh-in, a workout, water…).
  liveQuery(readContext).subscribe({ next: () => void check(), error: () => {} })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check()
  })
}

/** For the "Send test notification" button. */
export async function testReminderNotification() {
  if (isNativeApp()) return (await import('../native/reminders')).testNativeNotification().then(() => true)
  return showReminderNotification({ kind: 'water', title: 'Reminders are on', body: 'This is how reminders will look.', url: '/' })
}
