import { restTimer } from '../lib/restTimer'
import { isNativeApp } from '../native/platform'
import type { AppDB } from './db'
import { initDb } from './init'

/**
 * "Delete all my data": empties every table (profile, logs, photos, key, consents), the app's
 * localStorage keys, the cached Open Food Facts images and (Android) leftover camera originals, then
 * re-creates the default settings so the app starts fresh at onboarding. The offline app files stay so
 * the app still opens offline.
 */
export async function wipeAllData(db: AppDB): Promise<void> {
  restTimer.stop()
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear()
  })
  try {
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    for (const key of keys) if (key?.startsWith('gdt.')) localStorage.removeItem(key)
    sessionStorage.clear()
  } catch {
    // Storage unavailable: nothing was kept there either.
  }
  try {
    if ('caches' in globalThis) await caches.delete('off-images')
  } catch {
    // Cache API unavailable.
  }
  // Android app: full-size camera originals left in the app's Pictures folder, and the last file shared.
  if (isNativeApp()) {
    await (await import('../native/cameraTemp')).clearCameraTemp()
    await (await import('../native/fileExport')).discardExport()
  }
  await initDb(db)
}
