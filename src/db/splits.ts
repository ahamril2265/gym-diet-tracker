import { uid } from '../lib/id'
import { db } from './db'
import { beforeReplacing, lineUp } from './plan'
import { instantiateTemplate, type SplitTemplate } from './seed/splitTemplates'
import type { PlanMode, Split, SplitDay, SplitExercise } from './types'

/** Writes a split and exactly this list of days (days removed from the list are deleted). */
export async function saveSplit(split: Split, days: SplitDay[]): Promise<void> {
  await db.transaction('rw', db.splits, db.splitDays, async () => {
    // A late autosave must not resurrect a split that was just replaced by a template.
    const stored = await db.splits.get(split.id)
    if (!stored) return
    // The rotation count is kept by db/plan.ts; an open editor may hold an old one.
    const { rotations, rotationsDone, lastCounted, since, round, lastRound } = stored
    const keep = new Set(days.map((d) => d.id))
    const existing = await db.splitDays.where('splitId').equals(split.id).primaryKeys()
    await db.splitDays.bulkDelete(existing.filter((id) => !keep.has(id)))
    await db.splitDays.bulkPut(days.map((d, order) => ({ ...d, splitId: split.id, order })))
    // Schedule entries can only point at days that still exist.
    await db.splits.put({ ...split, rotations, rotationsDone, lastCounted, since, round, lastRound, schedule: split.schedule.map((id) => (id && keep.has(id) ? id : null)) })
  })
}

/** Makes `split` (with `days`) the active split, deleting the old one. Plans lined up stay. Past workouts keep their own names. */
export async function replaceActive(split: Split, days: SplitDay[]): Promise<string> {
  await db.transaction('rw', db.splits, db.splitDays, db.settings, async () => {
    const settings = await db.settings.get('app')
    const oldId = settings?.activeSplitId
    let mode: PlanMode | undefined
    if (oldId) {
      // A new template or blank split keeps how you chose to plan (weekdays or rotation), unless it sets its own.
      const old = await db.splits.get(oldId)
      mode = split.mode ?? old?.mode
      await beforeReplacing(settings, old)
      await db.splitDays.where('splitId').equals(oldId).delete()
      await db.splits.delete(oldId)
    }
    await db.splits.add(mode ? { ...split, mode } : split)
    await db.splitDays.bulkAdd(days)
    await db.settings.update('app', { activeSplitId: split.id })
  })
  return split.id
}

export interface PlanOptions {
  /** Missing = the same as the plan it replaces. */
  mode?: PlanMode
  /** Rotation plans: how many rotations; `null` = no limit. */
  rotations?: number | null
}

/** Replaces the active split with a fresh copy of a template. Past workouts keep their own names. */
export async function applyTemplate(template: SplitTemplate, options: PlanOptions = {}): Promise<string> {
  const { split, days } = instantiateTemplate(template)
  return replaceActive({ ...split, ...options }, days)
}

/** Takes a built-in plan off the list. A plan already started or lined up from it is a copy, so that one stays. */
export async function hideTemplate(id: string): Promise<void> {
  await db.settings.where('id').equals('app').modify((s) => {
    s.hiddenTemplates = [...new Set([...s.hiddenTemplates, id])]
  })
}

/** Puts every deleted built-in plan back on the list. */
export async function restoreTemplates(): Promise<void> {
  await db.settings.update('app', { hiddenTemplates: [] })
}

/** An empty plan: a single day and no schedule. */
function blankPlan(): { split: Split; days: SplitDay[] } {
  const id = uid()
  return {
    split: { id, name: 'My split', schedule: Array(7).fill(null), createdAt: Date.now() },
    days: [{ id: uid(), splitId: id, name: 'Day A', order: 0, exercises: [] }],
  }
}

/** Replaces the active split with an empty one. */
export async function createBlankSplit(options: PlanOptions = {}): Promise<string> {
  const { split, days } = blankPlan()
  return replaceActive({ ...split, ...options }, days)
}

/** Lines up a template (`null` = an empty plan) after the current rotation plan. */
export async function lineUpTemplate(template: SplitTemplate | null, rotations: number | null, currentRotations?: number) {
  const { split, days } = template ? instantiateTemplate(template) : blankPlan()
  return lineUp({ ...split, rotations }, days, currentRotations)
}

export interface RoutineInput {
  /** Existing routine (split day) to update; omit to create a new one. */
  id?: string
  name: string
  exercises: SplitExercise[]
  /** `Date#getDay()` indexes this routine should be scheduled on. Other routines on those days are unscheduled. */
  weekdays: number[]
}

/**
 * Creates or updates a routine. Routines are the days of your weekly split, so a new routine is added to
 * the active split (a "My routines" split is created if you don't have one). Returns the routine id.
 */
export async function saveRoutine(input: RoutineInput): Promise<string> {
  return db.transaction('rw', db.splits, db.splitDays, db.settings, async () => {
    const settings = await db.settings.get('app')
    let split = settings?.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    if (!split) {
      split = { id: uid(), name: 'My routines', schedule: Array(7).fill(null), createdAt: Date.now() }
      await db.splits.add(split)
      await db.settings.update('app', { activeSplitId: split.id })
    }
    const existing = input.id ? await db.splitDays.get(input.id) : undefined
    const days = await db.splitDays.where('splitId').equals(split.id).toArray()
    const day: SplitDay = {
      id: existing?.id ?? uid(),
      splitId: split.id,
      name: input.name.trim(),
      order: existing?.order ?? days.reduce((max, d) => Math.max(max, d.order + 1), 0),
      exercises: input.exercises,
    }
    await db.splitDays.put(day)
    const schedule = split.schedule.map((current, dow) =>
      input.weekdays.includes(dow) ? day.id : current === day.id ? null : current,
    )
    await db.splits.update(split.id, { schedule })
    return day.id
  })
}

/** Plans the active split by weekday or as a rotation. The weekday schedule is kept, so switching back restores it. */
export async function setPlanMode(mode: PlanMode): Promise<void> {
  const settings = await db.settings.get('app')
  if (settings?.activeSplitId) await db.splits.update(settings.activeSplitId, { mode })
}

/** Moves a routine one place earlier (-1) or later (+1) in its split's order (the rotation order). */
export async function moveRoutine(id: string, by: -1 | 1): Promise<void> {
  await db.transaction('rw', db.splitDays, async () => {
    const day = await db.splitDays.get(id)
    if (!day) return
    const days = await db.splitDays.where('splitId').equals(day.splitId).sortBy('order')
    const from = days.findIndex((d) => d.id === id)
    const to = from + by
    if (to < 0 || to >= days.length) return
    ;[days[from], days[to]] = [days[to]!, days[from]!]
    await db.splitDays.bulkPut(days.map((d, order) => ({ ...d, order })))
  })
}

/** Deletes a routine and clears it from the weekly schedule. Past workouts keep their own copy of the name. */
export async function deleteRoutine(id: string): Promise<void> {
  await db.transaction('rw', db.splits, db.splitDays, async () => {
    const day = await db.splitDays.get(id)
    if (!day) return
    await db.splitDays.delete(id)
    const split = await db.splits.get(day.splitId)
    if (split) await db.splits.update(split.id, { schedule: split.schedule.map((d) => (d === id ? null : d)) })
  })
}
