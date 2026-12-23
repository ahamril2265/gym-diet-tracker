import type { Exercise, LoadRule, WeightUnit } from '../../db/types'
import { defaultLoadRule } from './load'

/** Plates to choose from and the usual set, in each unit. */
export const PLATE_OPTIONS: Record<WeightUnit, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5],
  lb: [100, 45, 35, 25, 10, 5, 2.5, 1.25],
}
export const DEFAULT_PLATES: Record<WeightUnit, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
}

/** Weight of the bar (or empty machine) plates go on, in kg; `null` when it isn't loaded with plates on two sides. */
export function plateBarKg(ex: Pick<Exercise, 'id' | 'equipment'>, rule: LoadRule): number | null {
  if (rule.mode === 'side' || rule.mode === 'plates') return rule.barKg
  const usual = defaultLoadRule(ex)
  return rule.mode === 'total' && usual.mode === 'side' && ex.equipment !== 'machine' ? usual.barKg : null
}

export interface Loading {
  /** Weight on one side. */
  perSide: number
  /** Heaviest first. */
  plates: number[]
}

/**
 * The loadable weights around `perSide` with the plates a gym has (any number of each): the heaviest one that isn't
 * over it and the lightest one that isn't under it. They're the same when it can be loaded exactly.
 */
export function loadPlates(perSide: number, available: number[]): { below: Loading; above: Loading } {
  // Whole numbers from here on, in the largest unit all plates share (1.25 and 2.5 → 1.25).
  const cents = [...new Set(available.map((p) => Math.round(p * 100)))].filter((p) => p > 0).sort((a, b) => b - a)
  const none: Loading = { perSide: 0, plates: [] }
  if (!cents.length || !(perSide >= 0)) return { below: none, above: none }
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const unit = cents.reduce(gcd)
  const coins = cents.map((p) => p / unit)
  const target = Math.round(perSide * 100) / unit
  const limit = Math.ceil(target) + coins[coins.length - 1]!

  // Fewest plates for every amount up to the limit.
  const count = [0]
  for (let v = 1; v <= limit; v++) {
    count[v] = Infinity
    for (const c of coins) if (c <= v) count[v] = Math.min(count[v]!, count[v - c]! + 1)
  }
  const build = (v: number): Loading => {
    const plates: number[] = []
    for (let left = v; left > 0; ) {
      const c = coins.find((x) => x <= left && count[left - x] === count[left]! - 1)!
      plates.push((c * unit) / 100)
      left -= c
    }
    return { perSide: (v * unit) / 100, plates }
  }
  let low = Math.floor(target + 1e-9)
  while (count[low] === Infinity) low--
  let high = Math.max(0, Math.ceil(target - 1e-9))
  while (count[high] === Infinity) high++
  return { below: build(low), above: build(high) }
}
