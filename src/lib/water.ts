import type { ISODate, Settings, WaterEntry, WaterLog } from '../db/types'
import { round } from './units'

/** What one glass counts as, for days and goals logged when the app only counted glasses. */
export const GLASS_ML = 250

export const QUICK_ML = [150, 250, 500, 750]

/** Catches slips like 5000 for 500. */
export const MAX_ENTRY_ML = 3000
export const MAX_DAY_ML = 10_000

export const GOAL_STEP_ML = 250
export const MAX_GOAL_ML = 6000

export const totalMl = (log: Pick<WaterLog, 'entries'> | undefined): number => (log?.entries ?? []).reduce((sum, e) => sum + e.ml, 0)

const litres = (ml: number) => String(round(ml / 1000, 2))

/** "330 ml", "1.25 L". */
export const formatWater = (ml: number): string => (ml < 1000 ? `${ml} ml` : `${litres(ml)} L`)

/** Both amounts in the goal's unit, so they compare at a glance: 1250 and 2000 → "1.25", "2 L". */
export const waterVsGoal = (ml: number, goal: number): [string, string] => (goal < 1000 ? [String(ml), `${goal} ml`] : [litres(ml), `${litres(goal)} L`])

/** Why an amount can't be saved, or `null` when it can. `others` = the rest of that day. */
export function waterProblem(ml: number, others: number): string | null {
  if (!Number.isInteger(ml) || ml < 1) return 'Enter the amount in ml, like 330'
  if (ml > MAX_ENTRY_ML) return `One drink can be up to ${formatWater(MAX_ENTRY_ML)}`
  if (others + ml > MAX_DAY_ML) return `A day can hold up to ${formatWater(MAX_DAY_ML)}`
  return null
}

/** The amount used last, offered first next time. */
export function lastAmount(logs: WaterLog[]): number | null {
  const timed = logs.flatMap((l) => l.entries).filter((e): e is WaterEntry & { at: number } => e.at !== null)
  return timed.length ? timed.reduce((a, b) => (b.at >= a.at ? b : a)).ml : null
}

/** A day from the database or a backup, whichever version wrote it: glasses become one amount without a time. */
export function upgradeWaterLog(row: WaterLog | { date: ISODate; glasses?: number }): WaterLog {
  if ('entries' in row) return row
  const glasses = row.glasses ?? 0
  return { date: row.date, entries: glasses > 0 ? [{ id: 'glasses', ml: glasses * GLASS_ML, at: null }] : [] }
}

/** The same for the daily goal. */
export function upgradeWaterGoal<T extends Partial<Settings>>(stored: T & { waterGoalGlasses?: number }): T {
  if (!('waterGoalGlasses' in stored)) return stored
  const { waterGoalGlasses, ...rest } = stored
  return { ...rest, waterGoalMl: rest.waterGoalMl ?? (waterGoalGlasses ?? 8) * GLASS_ML } as unknown as T
}
