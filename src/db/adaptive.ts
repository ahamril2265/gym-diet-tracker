import { checkTargets, WINDOW_DAYS, type TargetCheck } from '../lib/calc/adaptive'
import { addDays, toISODate } from '../lib/date'
import { db } from './db'
import type { ISODate } from './types'

/** Compares the last four weeks of food and weigh-ins with the targets. `null` when switched off or not set up. */
export async function loadTargetCheck(today: ISODate = toISODate()): Promise<TargetCheck | null> {
  const [profile, settings] = await Promise.all([db.profile.get('me'), db.settings.get('app')])
  if (!profile || !settings?.targetCheck.enabled) return null
  const from = addDays(today, -WINDOW_DAYS)
  const [logs, weights] = await Promise.all([
    db.foodLogs.where('date').between(from, today, true, false).toArray(),
    db.bodyWeights.where('date').between(from, today, true, true).toArray(),
  ])
  const eaten = new Map<ISODate, number>()
  for (const l of logs) eaten.set(l.date, (eaten.get(l.date) ?? 0) + l.macros.kcal)
  return checkTargets({ profile, settings, eaten, weights, today })
}

/** Uses a suggestion. Remembers where it came from, and how far it aims from maintenance, for the next one. */
export async function acceptSuggestion({ next, gap, burn }: TargetCheck, now = new Date()): Promise<void> {
  if (!next || burn === null) return
  await db.settings.update('app', {
    targetsOverride: next,
    targetsOrigin: { by: 'learned', at: now.getTime(), reason: `You burn about ${burn.toLocaleString('en-IN')} kcal a day.`, gap },
    'targetCheck.lastAt': toISODate(now),
  })
}

/** Keeps the targets; the next check is in a week. */
export async function declineSuggestion(today: ISODate = toISODate()): Promise<void> {
  await db.settings.update('app', { 'targetCheck.lastAt': today })
}
