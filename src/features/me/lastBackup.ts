/** The date (`YYYY-MM-DD`) of the last backup made on this device, kept outside the database so a restore doesn't change it. */
export const LAST_BACKUP_KEY = 'gdt.lastBackup'

export function readLastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY)
  } catch {
    return null
  }
}

/** No backup yet, or none in the last 14 days. */
export function backupStale(lastBackup: string | null, now = Date.now()): boolean {
  return !lastBackup || lastBackup < new Date(now - 14 * 86_400_000).toISOString().slice(0, 10)
}
