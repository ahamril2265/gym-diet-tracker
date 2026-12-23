import { registerPlugin } from '@capacitor/core'
import { liveQuery } from 'dexie'
import { db } from '../db/db'
import { getActiveWorkout } from '../db/workouts'
import { sumMacros } from '../lib/calc/nutrition'
import { planRotation } from '../lib/calc/rotation'
import { calcTargets } from '../lib/calc/targets'
import { toISODate } from '../lib/date'
import { buildWidgetData, type WidgetData } from '../lib/widget'

/** android/app/src/main/java/com/gymdiettracker/app/HomeWidgetPlugin.java */
const HomeWidget = registerPlugin<{
  update(o: { data: string | null }): Promise<void>
  pin(): Promise<{ asked: boolean }>
}>('HomeWidget')

/** `null` before the app is set up (and after deleting everything): the widget then asks to open the app. */
async function readWidgetData(): Promise<WidgetData | null> {
  const today = toISODate()
  const [profile, settings, active, logs, doneToday] = await Promise.all([
    db.profile.get('me'),
    db.settings.get('app'),
    getActiveWorkout(),
    db.foodLogs.where('date').equals(today).toArray(),
    db.workouts.where('date').equals(today).filter((w) => w.endedAt !== null).toArray(),
  ])
  if (!profile || !settings?.onboarded) return null
  const split = settings.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
  const days = split ? await db.splitDays.where('splitId').equals(split.id).sortBy('order') : []
  let rotation = null
  if (split?.mode === 'rotation') {
    const ids = new Set(days.map((d) => d.id))
    const last = await db.workouts
      .orderBy('startedAt')
      .reverse()
      .filter((w) => w.endedAt !== null && w.splitDayId !== null && ids.has(w.splitDayId))
      .limit(1)
      .toArray()
    rotation = planRotation(days, last, today)
  }
  return buildWidgetData({
    today,
    targets: settings.targetsOverride ?? calcTargets(profile),
    eaten: sumMacros(logs.map((l) => l.macros)),
    split: split ? { split, days } : null,
    rotation,
    trained: new Set(doneToday.flatMap((w) => (w.splitDayId ? [w.splitDayId] : []))),
    active: active ?? null,
    theme: settings.theme,
  })
}

/** Hands the widget new numbers whenever something it shows changes. */
export function syncHomeWidget() {
  let sent = ''
  liveQuery(readWidgetData).subscribe({
    next: (d) => {
      const data = d && JSON.stringify(d)
      if (data === sent) return
      sent = data ?? ''
      void HomeWidget.update({ data }).catch((e) => {
        sent = ''
        console.warn('Updating the widget failed', e)
      })
    },
    error: () => {},
  })
}

/** Opens Android's "Add to home screen" question. `false` if this home screen can't do that. */
export const pinHomeWidget = () =>
  HomeWidget.pin().then(
    (r) => r.asked,
    () => false,
  )
