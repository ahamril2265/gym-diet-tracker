import { useLiveQuery } from 'dexie-react-hooks'
import { loadAchievements } from '../../db/achievements'
import type { Badge } from '../../lib/calc/achievements'

/** All badges, kept up to date as you log. `undefined` while loading. */
export function useAchievements(): Badge[] | undefined {
  return useLiveQuery(() => loadAchievements())
}
