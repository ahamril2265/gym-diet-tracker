import type { Badge } from '../../lib/calc/achievements'

/*
 * Which unlocked badges you've already been told about, so each one is announced once. Kept on this device only
 * (like the last-backup date). The first time it runs, everything already earned is marked as seen without
 * announcing it, so updating the app doesn't greet you with a pile of old badges.
 */
const KEY = 'gdt.achievementsSeen'

function read(): Set<string> | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return null
  }
}

function write(ids: Iterable<string>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...ids]))
  } catch {
    // Storage blocked: badges just won't be announced.
  }
}

let quiet = false

/**
 * Runs something that can earn many badges at once (importing old workouts) without announcing them: whatever is
 * unlocked afterwards counts as already seen.
 */
export async function quietly<T>(fn: () => Promise<T>, load: () => Promise<Badge[]>): Promise<T> {
  quiet = true
  try {
    const result = await fn()
    write([...(read() ?? []), ...(await load()).filter((b) => b.unlockedOn).map((b) => b.id)])
    return result
  } finally {
    quiet = false
  }
}

/** Unlocked badges not announced yet; marks them as announced. */
export function takeNewlyUnlocked(badges: Badge[]): Badge[] {
  if (quiet) return []
  const unlocked = badges.filter((b) => b.unlockedOn)
  const seen = read()
  if (!seen) {
    write(unlocked.map((b) => b.id))
    return []
  }
  const fresh = unlocked.filter((b) => !seen.has(b.id))
  if (fresh.length) write([...seen, ...fresh.map((b) => b.id)])
  return fresh
}
