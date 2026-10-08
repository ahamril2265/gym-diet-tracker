import { LocalNotifications } from '@capacitor/local-notifications'
import { router } from '../app/router'
import { isPlannedReminderId, type NotifySupport, type PlannedReminder } from '../lib/reminders'
import { safeRoute } from './routes'

/*
 * Android app: reminders are handed to Android's own alarm scheduler, so they fire on time with the app
 * closed (and survive a reboot). The plan is rebuilt whenever the data behind it changes — e.g. logging a
 * weigh-in cancels today's weigh-in reminder — but only re-sent to Android when it actually differs.
 */

const CHANNEL = 'reminders'
let channelReady: Promise<void> | null = null
let lastPlan = ''

function ensureChannel() {
  channelReady ??= LocalNotifications.createChannel({
    id: CHANNEL,
    name: 'Reminders',
    description: 'Workout, weigh-in and water reminders',
    importance: 3,
    visibility: 1,
  }).catch(() => {})
  return channelReady
}

/**
 * The notifications plugin opens Android's "Alarms & reminders" settings page by itself if asked for an
 * exact alarm without that permission, and only schedules once the user comes back. So ask for exact
 * timing only when it's already allowed; otherwise use normal alarms (Android may deliver them a little
 * late) without any surprise settings page.
 */
async function exactAllowed(): Promise<boolean> {
  try {
    const { WorkoutClock } = await import('./workoutClockPlugin')
    return (await WorkoutClock.exactAlarmStatus()).granted
  } catch {
    return false
  }
}

// Calls can overlap (e.g. a toggle and a time change in quick succession); run them one after another so
// one sync's cancel can't wipe out another's schedule.
let queue: Promise<void> = Promise.resolve()

export function syncNativeReminders(plan: PlannedReminder[]): Promise<void> {
  queue = queue.then(() => doSync(plan))
  return queue
}

async function doSync(plan: PlannedReminder[]): Promise<void> {
  const exact = await exactAllowed()
  const key = JSON.stringify([exact, plan.map((p) => [p.id, p.at.getTime(), p.body])])
  if (key === lastPlan) return
  lastPlan = key
  try {
    await ensureChannel()
    const pending = await LocalNotifications.getPending()
    const ours = pending.notifications.filter((n) => isPlannedReminderId(n.id))
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
    if (!plan.length) return
    await LocalNotifications.schedule({
      notifications: plan.map((p) => ({
        id: p.id,
        title: p.title,
        body: p.body,
        channelId: CHANNEL,
        smallIcon: 'ic_stat_flame',
        iconColor: '#FFB627',
        schedule: { at: p.at, allowWhileIdle: true },
        isExactNotification: exact,
        extra: { url: p.url },
      })),
    })
  } catch (e) {
    lastPlan = ''
    console.warn('Scheduling reminders failed', e)
  }
}

export async function nativeNotifySupport(): Promise<NotifySupport> {
  try {
    const p = await LocalNotifications.checkPermissions()
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'default'
  } catch {
    return 'unsupported'
  }
}

export async function requestNativeNotify(): Promise<NotifySupport> {
  try {
    const p = await LocalNotifications.requestPermissions()
    return p.display === 'granted' ? 'granted' : p.display === 'denied' ? 'denied' : 'default'
  } catch {
    return 'unsupported'
  }
}

export async function testNativeNotification(): Promise<void> {
  await ensureChannel()
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 99,
        title: 'Reminders are on',
        body: 'This is how reminders will look.',
        channelId: CHANNEL,
        smallIcon: 'ic_stat_flame',
        iconColor: '#FFB627',
        schedule: { at: new Date(Date.now() + 1000) },
        isExactNotification: false,
        extra: { url: '/' },
      },
    ],
  })
}

let listening = false

/** Tapping a reminder opens the matching screen. */
export function listenForReminderTaps() {
  if (listening) return
  listening = true
  void LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const url = safeRoute((a.notification.extra as { url?: unknown } | undefined)?.url)
    if (url) void router.navigate(url)
  })
}
