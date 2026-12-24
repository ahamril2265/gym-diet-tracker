import type { WeightUnit } from '../../db/types'
import type { WeekRecap } from '../../lib/calc/recap'
import { round, weightFromKg } from '../../lib/units'

/** "−0.4 kg", "+0.2 kg" or "no change". */
export function signedWeight(kg: number, unit: WeightUnit): string {
  const v = round(weightFromKg(Math.abs(kg), unit), 1)
  return v === 0 ? 'no change' : `${kg > 0 ? '+' : '−'}${v} ${unit}`
}

/** "74.6 kg (−0.4 kg)", or just the weight with nothing to compare. */
export function formatWeightChange(w: NonNullable<WeekRecap['weight']>, unit: WeightUnit): string {
  const now = `${round(weightFromKg(w.kg, unit), 1)} ${unit}`
  return w.change === null ? now : `${now} (${signedWeight(w.change, unit)})`
}

/** One line for the card on Today: "4 workouts · 90 min cardio · 2 records · protein on 5 days". */
export function recapLine(r: WeekRecap): string {
  const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
  return [
    n(r.workouts.length, 'workout'),
    ...(r.cardioMinutes ? [`${r.cardioMinutes} min cardio`] : []),
    ...(r.prCount ? [n(r.prCount, 'record')] : []),
    ...(r.proteinDays ? [`protein on ${n(r.proteinDays, 'day')}`] : []),
  ].join(' · ')
}
