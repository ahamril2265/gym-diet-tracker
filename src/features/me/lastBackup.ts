import { isNativeApp } from '../../native/platform'

const WEB_KEY = 'gdt.lastBackup'
/** Before 24 December 2026 the Android app recorded backups that were never written, so it starts a new record. */
const ANDROID_KEY = 'gdt.lastBackupSaved'

const get = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** The date (`YYYY-MM-DD`) of the last backup made on this device, kept outside the database so a restore doesn't change it. */
export const readLastBackup = (): string | null => get(isNativeApp() ? ANDROID_KEY : WEB_KEY)

export function writeLastBackup(date: string): void {
  try {
    localStorage.setItem(isNativeApp() ? ANDROID_KEY : WEB_KEY, date)
  } catch {
    // Storage unavailable: the reminder just keeps showing.
  }
}

/** The Android app once said "Saved" without saving, and nothing has been saved since. */
export const hadFalseBackup = (): boolean => isNativeApp() && get(WEB_KEY) !== null && get(ANDROID_KEY) === null

/** No backup yet, or none in the last 14 days. */
export function backupStale(lastBackup: string | null, now = Date.now()): boolean {
  return !lastBackup || lastBackup < new Date(now - 14 * 86_400_000).toISOString().slice(0, 10)
}
