import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Badge } from '../../lib/calc/achievements'
import { byFamily, formatAmount, progressLabel } from './meta'
import { takeNewlyUnlocked } from './seen'

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  }
}

const badge = (id: string, over: Partial<Badge> = {}): Badge => ({
  id,
  family: id.replace(/-\d+$/, ''),
  group: 'training',
  title: 'T',
  description: 'D',
  tier: 1,
  goal: 10,
  current: 0,
  unit: 'count',
  unlockedOn: null,
  ...over,
})

beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()))

describe('takeNewlyUnlocked', () => {
  it('marks what is already earned as seen the first time, without announcing it', () => {
    expect(takeNewlyUnlocked([badge('workouts-10', { unlockedOn: '2026-11-01' })])).toEqual([])
    const next = [badge('workouts-10', { unlockedOn: '2026-11-01' }), badge('workouts-50', { unlockedOn: '2026-11-13' })]
    expect(takeNewlyUnlocked(next).map((b) => b.id)).toEqual(['workouts-50'])
    // Announced once only.
    expect(takeNewlyUnlocked(next)).toEqual([])
  })
})

describe('meta', () => {
  it('formats amounts per unit', () => {
    expect(formatAmount('kg', 12_400)).toBe('12 t')
    expect(formatAmount('kg', 1_500)).toBe('1.5 t')
    expect(formatAmount('ratio', 0.8)).toBe('0.80×')
    expect(formatAmount('days', 1)).toBe('1 day')
    expect(progressLabel(badge('workouts-10', { current: 34, goal: 10 }))).toBe('10 / 10')
    expect(progressLabel(badge('streak-7', { current: 3, goal: 7, unit: 'days' }))).toBe('3 / 7 days')
  })

  it('groups tiers into families with the top earned and next tier', () => {
    const [f] = byFamily([
      badge('workouts-10', { unlockedOn: '2026-11-01' }),
      badge('workouts-50', { tier: 2, goal: 50 }),
      badge('workouts-100', { tier: 3, goal: 100 }),
    ])
    expect(f!.top?.id).toBe('workouts-10')
    expect(f!.next?.id).toBe('workouts-50')
  })
})
