import { Health, type HealthDataType } from '@capgo/capacitor-health'

/*
 * Watch data through Android's Health Connect (Android app only; imported lazily). Read-only: the app never
 * writes health data. Your watch's app (e.g. K-WATCH) writes to Health Connect; we read from it on the phone.
 * The permissions here must match the <uses-permission> list in android/app/src/main/AndroidManifest.xml.
 */

export const WATCH_TYPES: HealthDataType[] = ['steps', 'calories', 'totalCalories', 'heartRate', 'restingHeartRate', 'sleep']

export interface WatchStatus {
  available: boolean
  /** Why Health Connect can't be used, when it isn't available. */
  reason?: string
  granted: HealthDataType[]
  history: boolean
}

export async function watchStatus(): Promise<WatchStatus> {
  try {
    const a = await Health.isAvailable()
    if (!a.available) return { available: false, reason: a.reason, granted: [], history: false }
    const s = await Health.checkAuthorization({ read: WATCH_TYPES })
    return { available: true, granted: s.readAuthorized, history: Boolean(s.historyAccessAuthorized) }
  } catch (e) {
    return { available: false, reason: (e as Error).message, granted: [], history: false }
  }
}

/** Shows Android's Health Connect permission screen for our read types (plus older history). */
export async function linkWatch(): Promise<WatchStatus> {
  await Health.requestAuthorization({ read: WATCH_TYPES, requestHistoryAccess: true })
  return watchStatus()
}

export async function openHealthConnect(): Promise<void> {
  await Health.openHealthConnectSettings()
}

export interface TodayPreview {
  steps: number | null
  activeKcal: number | null
  lastHeartRate: { bpm: number; at: Date; source?: string } | null
}

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

/**
 * Today's total for a cumulative type. Health Connect's own aggregate is preferred: it merges overlapping
 * sources (e.g. K-WATCH and Samsung Health both counting steps) by the user's priority list. If it returns
 * nothing while raw records exist (it can, until Health Connect has built that list), fall back to the single
 * source with the most data, so steps are never double-counted.
 */
async function todaySum(dataType: HealthDataType): Promise<number | null> {
  const start = startOfToday().toISOString()
  const end = new Date().toISOString()
  try {
    const r = await Health.queryAggregated({ dataType, startDate: start, endDate: end, bucket: 'day', aggregation: 'sum' })
    const total = r.samples.reduce((t, x) => t + (x.values.sum ?? x.value ?? 0), 0)
    if (r.samples.length && total > 0) return Math.round(total)
  } catch {
    // Fall through to raw records.
  }
  try {
    const { samples } = await Health.readSamples({ dataType, startDate: start, endDate: end, limit: 1000 })
    if (!samples.length) return null
    return Math.round(Math.max(...Object.values(sumBySource(samples))))
  } catch {
    return null
  }
}

/** Steps so far today; `null` when the app may not read steps. */
export async function todaySteps(): Promise<number | null> {
  const { granted } = await watchStatus()
  return granted.includes('steps') ? ((await todaySum('steps')) ?? 0) : null
}

/** Totals per source app, for the no-double-counting fallback. Exported for tests. */
export function sumBySource(samples: { value: number; sourceId?: string; sourceName?: string }[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const x of samples) {
    const k = x.sourceId ?? x.sourceName ?? 'unknown'
    out[k] = (out[k] ?? 0) + x.value
  }
  return out
}

/** The newest of a set of samples (the plugin's own newest-first ordering isn't reliable with small limits). */
export function newest<T extends { endDate: string }>(samples: T[]): T | undefined {
  let best: T | undefined
  for (const x of samples) if (!best || Date.parse(x.endDate) > Date.parse(best.endDate)) best = x
  return best
}

/** A quick look at today's watch data, to confirm the link works. */
export async function todayPreview(): Promise<TodayPreview> {
  const [steps, activeKcal, hr] = await Promise.all([
    todaySum('steps'),
    todaySum('calories'),
    Health.readSamples({ dataType: 'heartRate', startDate: new Date(Date.now() - 24 * 3600_000).toISOString(), endDate: new Date().toISOString(), limit: 2000 }).catch(() => ({ samples: [] })),
  ])
  const s = newest(hr.samples)
  return { steps, activeKcal, lastHeartRate: s ? { bpm: Math.round(s.value), at: new Date(s.endDate), source: s.sourceId ?? s.sourceName } : null }
}

export interface TypeCheck {
  dataType: HealthDataType
  /** Readings in the last 7 days (heart rate counts each beat-per-minute reading). */
  count: number
  newest?: Date
  /** App package ids that wrote them. */
  sources: string[]
  error?: string
}

/**
 * What each data type holds over the last 7 days and which apps wrote it, to see what the watch's app actually
 * shares with Health Connect. Only runs when asked (it reads a week of records).
 */
export async function checkSources(): Promise<TypeCheck[]> {
  const startDate = new Date(Date.now() - 7 * 24 * 3600_000).toISOString()
  const endDate = new Date().toISOString()
  const out: TypeCheck[] = []
  for (const dataType of WATCH_TYPES) {
    try {
      const { samples } = await Health.readSamples({ dataType, startDate, endDate, limit: 5000 })
      const n = newest(samples)
      out.push({ dataType, count: samples.length, newest: n && new Date(n.endDate), sources: [...new Set(samples.map((x) => x.sourceId ?? x.sourceName ?? 'unknown'))] })
    } catch (e) {
      out.push({ dataType, count: 0, sources: [], error: (e as Error).message })
    }
  }
  return out
}
