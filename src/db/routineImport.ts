import { uid } from '../lib/id'
import { db } from './db'
import { lineUp } from './plan'
import { replaceActive } from './splits'
import type { Equipment, Muscle, PlanMode, Split, SplitDay } from './types'

/** One exercise of an imported routine: a library exercise, or a new custom one to create. */
export type ResolvedExercise = { sets: number; repMin: number; repMax: number } & (
  | { exerciseId: string }
  | { create: { name: string; muscle: Muscle; equipment: Equipment; isCompound: boolean } }
)

export interface ResolvedPlan {
  name: string
  mode: PlanMode
  /** Rotation plans: how many rotations; `null` = no limit. */
  rotations?: number | null
  routines: { name: string; weekdays: number[]; exercises: ResolvedExercise[] }[]
}

/**
 * Saves an imported plan. `replace` makes it your whole plan (like a template; past workouts are kept).
 * `add` puts its routines after your current ones and keeps your plan type; weekdays are only used when your
 * plan is by weekday, and then replace whatever was on those days. `next` lines a rotation up after your current
 * one; `currentRotations` then sets how long the current one goes on.
 */
export async function importPlan(plan: ResolvedPlan, how: 'replace' | 'add' | 'next', currentRotations?: number): Promise<void> {
  // Custom exercises first: one per name, reusing a custom exercise you already have with that name.
  const created = new Map<string, string>()
  await db.transaction('rw', db.exercises, async () => {
    const existing = await db.exercises.toArray()
    for (const r of plan.routines) {
      for (const e of r.exercises) {
        if (!('create' in e)) continue
        const key = e.create.name.trim().toLowerCase()
        if (created.has(key)) continue
        const same = existing.find((x) => x.name.trim().toLowerCase() === key)
        if (same) {
          created.set(key, same.id)
          continue
        }
        const id = `custom-${uid()}`
        await db.exercises.add({ id, name: e.create.name.trim(), muscle: e.create.muscle, equipment: e.create.equipment, isCompound: e.create.isCompound, custom: true })
        created.set(key, id)
      }
    }
  })

  const toDays = (splitId: string, startOrder: number): SplitDay[] =>
    plan.routines.map((r, i) => ({
      id: uid(),
      splitId,
      name: r.name,
      order: startOrder + i,
      exercises: r.exercises.map((e) => ({
        exerciseId: 'create' in e ? created.get(e.create.name.trim().toLowerCase())! : e.exerciseId,
        sets: e.sets,
        repMin: e.repMin,
        repMax: e.repMax,
      })),
    }))

  const withWeekdays = (schedule: (string | null)[], days: SplitDay[]) => {
    const next = [...schedule]
    plan.routines.forEach((r, i) => r.weekdays.forEach((dow) => (next[dow] = days[i]!.id)))
    return next
  }

  if (how !== 'add') {
    const id = uid()
    const days = toDays(id, 0)
    const schedule = plan.mode === 'week' ? withWeekdays(Array(7).fill(null), days) : Array(7).fill(null)
    const split: Split = { id, name: plan.name, schedule, mode: plan.mode, rotations: plan.rotations ?? null, createdAt: Date.now() }
    if (how === 'next') await lineUp(split, days, currentRotations)
    else await replaceActive(split, days)
    return
  }

  await db.transaction('rw', db.splits, db.splitDays, db.settings, async () => {
    const settings = await db.settings.get('app')
    let split: Split | undefined = settings?.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    if (!split) {
      split = { id: uid(), name: plan.name, schedule: Array(7).fill(null), mode: plan.mode, createdAt: Date.now() }
      await db.splits.add(split)
      await db.settings.update('app', { activeSplitId: split.id })
    }
    const current = await db.splitDays.where('splitId').equals(split.id).toArray()
    const days = toDays(split.id, current.reduce((max, d) => Math.max(max, d.order + 1), 0))
    await db.splitDays.bulkAdd(days)
    if (split.mode !== 'rotation') await db.splits.update(split.id, { schedule: withWeekdays(split.schedule, days) })
  })
}
