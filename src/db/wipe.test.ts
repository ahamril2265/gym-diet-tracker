import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from './defaults'
import { addPhoto } from './body'
import { db } from './db'
import { initDb } from './init'
import { wipeAllData } from './wipe'

/** Minimal in-memory Web Storage for the Node test environment. */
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

beforeEach(async () => {
  vi.stubGlobal('localStorage', memoryStorage())
  vi.stubGlobal('sessionStorage', memoryStorage())
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
})

describe('wipeAllData', () => {
  it('removes every personal record and starts fresh', async () => {
    await db.profile.put({ id: 'me', name: 'Asha', sex: 'female', age: 29, heightCm: 162, weightKg: 58, activity: 'light', goal: 'cut', createdAt: 0, updatedAt: 0 })
    await db.settings.update('app', { onboarded: true, geminiApiKey: 'AIza-secret', aiConsentAt: 1, adultConfirmedAt: 1 })
    await db.bodyWeights.put({ date: '2026-09-20', kg: 58 })
    await addPhoto('front', new Blob(['x'], { type: 'image/jpeg' }), '2026-09-20')
    localStorage.setItem('gdt.reminders.handled', '{}')
    localStorage.setItem('other.app', 'keep')

    await wipeAllData(db)

    expect(await db.profile.count()).toBe(0)
    expect(await db.bodyWeights.count()).toBe(0)
    expect(await db.photos.count()).toBe(0)
    expect(await db.settings.get('app')).toMatchObject({ ...DEFAULT_SETTINGS, seedVersions: expect.any(Object) })
    expect(await db.exercises.count()).toBeGreaterThan(0) // built-in library is re-seeded
    expect(localStorage.getItem('gdt.reminders.handled')).toBeNull()
    expect(localStorage.getItem('other.app')).toBe('keep')
  })
})
