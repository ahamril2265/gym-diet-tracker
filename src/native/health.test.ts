import { describe, expect, it, vi } from 'vitest'

// The plugin only exists in the Android app; these helpers are pure.
vi.mock('@capgo/capacitor-health', () => ({ Health: {} }))
const { newest, sumBySource } = await import('./health')

describe('health helpers', () => {
  it('totals per source, so the fallback never adds two apps counting the same steps', () => {
    const totals = sumBySource([
      { value: 4000, sourceId: 'com.yc.kospetfit' },
      { value: 2000, sourceId: 'com.yc.kospetfit' },
      { value: 5800, sourceId: 'com.sec.android.app.shealth' },
    ])
    expect(totals).toEqual({ 'com.yc.kospetfit': 6000, 'com.sec.android.app.shealth': 5800 })
    expect(Math.max(...Object.values(totals))).toBe(6000)
  })

  it('picks the newest sample whatever order they arrive in', () => {
    const s = [{ endDate: '2026-10-27T07:35:00Z', v: 1 }, { endDate: '2026-10-27T07:37:00Z', v: 2 }, { endDate: '2026-10-27T07:05:00Z', v: 3 }]
    expect(newest(s)?.v).toBe(2)
    expect(newest([])).toBeUndefined()
  })
})
