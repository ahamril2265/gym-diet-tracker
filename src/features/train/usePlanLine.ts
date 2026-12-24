import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import type { Split } from '../../db/types'

export interface PlanLineView {
  /** Lined up after the current plan, next first. */
  queue: { split: Split; routines: number }[]
  repeat: boolean
  /** The last change of plan, until another workout is finished. */
  change: { workoutId: string | null; from: Split; to: Split } | null
}

/** The plans around the current one. `undefined` while loading. */
export function usePlanLine(): PlanLineView | undefined {
  return useLiveQuery(async () => {
    const plans = (await db.settings.get('app'))?.plans
    if (!plans) return { queue: [], repeat: false, change: null }
    const splits = (await db.splits.bulkGet(plans.queue)).flatMap((s) => (s ? [s] : []))
    const queue = await Promise.all(splits.map(async (split) => ({ split, routines: await db.splitDays.where('splitId').equals(split.id).count() })))
    const [from, to] = plans.change ? await db.splits.bulkGet([plans.change.from, plans.change.to]) : []
    return { queue, repeat: plans.repeat, change: plans.change && from && to ? { workoutId: plans.change.workoutId, from, to } : null }
  })
}
