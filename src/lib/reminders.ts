import type { Settings, Split, SplitDay } from '../db/types'
import { planForDate } from './calc/schedule'
import { formatWater, waterVsGoal } from './water'

export type ReminderKind = 'workout' | 'weighIn' | 'water'

export const REMINDER_INFO: Record<ReminderKind, { label: string; desc: string }> = {
  workout: { label: 'Workout', desc: 'On training days (every day with a rotation), if you haven’t trained yet' },
  weighIn: { label: 'Weigh-in', desc: 'If you haven’t logged your weight today' },
  water: { label: 'Water', desc: 'If you’re below your daily water goal' },
}

/** What today looks like, for deciding which reminders still matter. */
export interface ReminderContext {
  /** Name of today's scheduled split day (rotation plans: the routine up next), or null on a rest day / no split. */
  trainingDay: string | null
  trainedToday: boolean
  weighedToday: boolean
  /** In ml. */
  water: number
  waterGoal: number
}

export interface DueReminder {
  kind: ReminderKind
  title: string
  body: string
  /** Where tapping the notification (or the banner action) goes. */
  url: string
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/**
 * Reminders whose time has passed today, whose condition is still unmet, and that haven't been handled
 * (notified/dismissed) today. Pure, so it's easy to test.
 */
export function dueReminders(
  now: Date,
  reminders: Settings['reminders'],
  ctx: ReminderContext,
  handled: ReadonlySet<ReminderKind> = new Set(),
): DueReminder[] {
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const out: DueReminder[] = []
  const ready = (kind: ReminderKind) => reminders[kind].enabled && nowMin >= minutesOf(reminders[kind].time) && !handled.has(kind)

  if (ready('workout') && ctx.trainingDay && !ctx.trainedToday) {
    out.push({ kind: 'workout', title: 'Time to train', body: `${ctx.trainingDay} day is on the plan today.`, url: '/' })
  }
  if (ready('weighIn') && !ctx.weighedToday) {
    out.push({ kind: 'weighIn', title: 'Weigh-in', body: 'Log your weight — mornings before breakfast give the steadiest trend.', url: '/progress/body' })
  }
  if (ready('water') && ctx.water < ctx.waterGoal) {
    out.push({ kind: 'water', title: 'Drink some water', body: `${waterVsGoal(ctx.water, ctx.waterGoal).join(' of ')} so far today.`, url: '/' })
  }
  return out
}

/**
 * When the reminder engine next needs to wake up: the earliest enabled reminder time still ahead
 * today, else the next midnight (a new day resets which reminders were handled). `null` when every
 * reminder is off, so nothing runs at all. Pure, so it's easy to test.
 */
export function nextReminderCheck(now: Date, reminders: Settings['reminders']): Date | null {
  const kinds = (Object.keys(reminders) as ReminderKind[]).filter((k) => reminders[k].enabled)
  if (kinds.length === 0) return null
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const ahead = kinds.map((k) => minutesOf(reminders[k].time)).filter((m) => m > nowMin)
  const at = new Date(now)
  if (ahead.length > 0) {
    const m = Math.min(...ahead)
    at.setHours(Math.floor(m / 60), m % 60, 0, 0)
  } else {
    at.setHours(24, 0, 0, 0)
  }
  return at
}

/** A reminder to hand to the phone's own scheduler (Android app), so it fires with the app closed. */
export interface PlannedReminder {
  /** Stable per kind + day, so re-planning replaces rather than duplicates. */
  id: number
  kind: ReminderKind
  at: Date
  title: string
  body: string
  url: string
}

const KIND_NUM: Record<ReminderKind, number> = { workout: 1, weighIn: 2, water: 3 }

/** Local calendar day number, for ids that are stable across re-plans. */
const dayNumber = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5)

/**
 * The next `days` days of reminders. Today's are left out once their condition is met (trained,
 * weighed in, water goal reached) or the user dismissed/was already shown them; future days assume
 * nothing is done yet. Workout reminders only fall on training days of the active split. Re-planned
 * whenever the app opens or the data changes, so a phone that's never opened just runs out after
 * `days` days rather than nagging forever. Pure, so it's easy to test.
 */
export function planReminders(
  now: Date,
  reminders: Settings['reminders'],
  ctx: ReminderContext & { split: Split | null; splitDays: SplitDay[] },
  handled: ReadonlySet<ReminderKind> = new Set(),
  days = 14,
): PlannedReminder[] {
  const out: PlannedReminder[] = []
  for (let i = 0; i < days; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    const today = i === 0
    for (const kind of Object.keys(KIND_NUM) as ReminderKind[]) {
      const r = reminders[kind]
      if (!r.enabled) continue
      const m = minutesOf(r.time)
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(m / 60), m % 60)
      if (at <= now) continue
      if (today && handled.has(kind)) continue
      const id = KIND_NUM[kind] * 100_000 + (dayNumber(day) % 100_000)
      if (kind === 'workout') {
        // Rotation plans train any day: remind daily with whatever is up next.
        const name =
          ctx.split?.mode === 'rotation' ? ctx.trainingDay : ctx.split ? planForDate(ctx.split, ctx.splitDays, day).day?.name : undefined
        if (!name || (today && ctx.trainedToday)) continue
        out.push({ id, kind, at, title: 'Time to train', body: `${name} day is on the plan today.`, url: '/' })
      } else if (kind === 'weighIn') {
        if (today && ctx.weighedToday) continue
        out.push({ id, kind, at, title: 'Weigh-in', body: 'Log your weight — mornings before breakfast give the steadiest trend.', url: '/progress/body' })
      } else {
        if (today && ctx.water >= ctx.waterGoal) continue
        out.push({ id, kind, at, title: 'Drink some water', body: `Aim for ${formatWater(ctx.waterGoal)} today. Tap to log a drink.`, url: '/' })
      }
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime())
}

/** Ids `planReminders` can produce, so the native scheduler only touches its own notifications. */
export const isPlannedReminderId = (id: number) => id >= 100_000 && id < 400_000

export type NotifySupport ='granted' | 'default' | 'denied' | 'unsupported'

export function notificationSupport(): NotifySupport {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission as NotifySupport
}

/** Shows a system notification via the service worker (so tapping it opens the app), or directly in dev. */
export async function showReminderNotification(r: Pick<DueReminder, 'kind' | 'title' | 'body' | 'url'>): Promise<boolean> {
  if (notificationSupport() !== 'granted') return false
  const options: NotificationOptions = {
    body: r.body,
    tag: `gdt-${r.kind}`,
    icon: '/pwa-192x192.png',
    badge: '/pwa-64x64.png',
    data: { url: r.url },
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.()
    if (reg) await reg.showNotification(r.title, options)
    else new Notification(r.title, options)
    return true
  } catch {
    return false
  }
}
