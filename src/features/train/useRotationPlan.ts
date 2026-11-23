import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { ActiveSplit } from '../../hooks/useAppData'
import { planRotation, type RotationPlan } from '../../lib/calc/rotation'
import { toISODate } from '../../lib/date'

/**
 * What's up next in a rotation plan. `null` for weekday plans (or no split), `undefined` while loading.
 * Only recent workouts are read: the last routine you finished is always among them.
 */
export function useRotationPlan(active: ActiveSplit | null | undefined): RotationPlan | null | undefined {
  return useLiveQuery(
    async () => {
      if (active === undefined) return undefined
      if (!active || active.split.mode !== 'rotation') return null
      const ids = new Set(active.days.map((d) => d.id))
      const recent = await db.workouts
        .orderBy('startedAt')
        .reverse()
        .filter((w) => w.endedAt !== null && w.splitDayId !== null && ids.has(w.splitDayId))
        .limit(1)
        .toArray()
      return planRotation(active.days, recent, toISODate())
    },
    [active],
    undefined,
  )
}
