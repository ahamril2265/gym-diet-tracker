import { useLiveQuery } from 'dexie-react-hooks'
import { readRotation } from '../../db/plan'
import type { ActiveSplit } from '../../hooks/useAppData'
import type { RotationPlan } from '../../lib/calc/rotation'

/** What's up next in a rotation plan. `null` for weekday plans (or no split), `undefined` while loading. */
export function useRotationPlan(active: ActiveSplit | null | undefined): RotationPlan | null | undefined {
  return useLiveQuery(
    async () => {
      if (active === undefined) return undefined
      if (!active || active.split.mode !== 'rotation') return null
      return readRotation(active.split, active.days)
    },
    [active],
    undefined,
  )
}
