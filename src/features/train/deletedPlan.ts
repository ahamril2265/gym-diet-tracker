import { deleteActivePlan, restorePlan, type DeletedPlan } from '../../db/plan'

/*
 * The plan deleted a moment ago, so it can be put back. In memory only: after a few seconds, or once the app is
 * closed, it's gone for good.
 */
export const UNDO_MS = 8000

let last: DeletedPlan | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(plan: DeletedPlan | null) {
  clearTimeout(timer)
  last = plan
  if (plan) timer = setTimeout(() => set(null), UNDO_MS)
  listeners.forEach((fn) => fn())
}

export const deletedPlan = {
  get: () => last,
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => void listeners.delete(fn)
  },
  forget: () => set(null),
}

/** Deletes the current plan and remembers it for Undo. `false` if a workout is still running. */
export async function deletePlanWithUndo(): Promise<boolean> {
  const plan = await deleteActivePlan()
  if (plan) set(plan)
  return plan !== null
}

export async function undoDeletePlan(): Promise<void> {
  const plan = last
  set(null)
  if (plan) await restorePlan(plan)
}
