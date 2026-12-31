import { inRotationOrder, MAX_ROTATIONS, planRotation, roundComplete, roundFromHistory, type RotationPlan } from '../lib/calc/rotation'
import { toISODate } from '../lib/date'
import { db, type AppDB } from './db'
import type { ISODate, PlanLine, RoundEntry, Settings, Split, SplitDay, Workout } from './types'

/*
 * Where a rotation plan stands: the routines done or skipped in this rotation, how many rotations are done, and
 * the plans lined up after it.
 * A lined-up plan is an ordinary split that isn't active yet. Functions marked "in a transaction" expect one
 * over PLAN_TABLES (and workouts).
 */

export const PLAN_TABLES = [db.splits, db.splitDays, db.settings]

/** Weeks of old plans kept for badges; far more than anyone gets through. */
const MAX_PAST = 100

const finishedFrom = (split: Split, ids: Set<string>) => (w: Workout) =>
  w.endedAt !== null && w.splitDayId !== null && ids.has(w.splitDayId) && w.startedAt >= (split.since ?? 0)

/** Which of these routines are done or skipped in the current rotation. `before` leaves out later workouts. */
async function roundOf(split: Split, ids: string[], before = Infinity): Promise<RoundEntry[]> {
  if (split.round) return split.round.filter((e) => ids.includes(e.dayId))
  const recent = await db.workouts
    .where('startedAt')
    .below(before)
    .reverse()
    .filter(finishedFrom(split, new Set(ids)))
    .limit(ids.length * 2)
    .toArray()
  return roundFromHistory(ids, recent)
}

/** What's up next in a rotation plan, and what's done. Only the latest workouts are read. */
export async function readRotation(split: Split, days: SplitDay[], today: ISODate = toISODate()): Promise<RotationPlan> {
  const last = await db.workouts
    .orderBy('startedAt')
    .reverse()
    .filter(finishedFrom(split, new Set(days.map((d) => d.id))))
    .first()
  const plan = planRotation(days, await roundOf(split, inRotationOrder(days).map((d) => d.id)), last, today)
  // This plan took over today, after the last workout of the one before it.
  if (!plan.doneToday && split.since && toISODate(new Date(split.since)) === today) {
    const before = await db.workouts.where('date').equals(today).filter((w) => w.endedAt !== null && w.splitDayId !== null).last()
    if (before) return { ...plan, doneToday: { name: before.name } }
  }
  return plan
}

const daysOf = (splitId: string) => db.splitDays.where('splitId').equals(splitId).sortBy('order')

async function deletePlan(id: string) {
  await db.splitDays.where('splitId').equals(id).delete()
  await db.splits.delete(id)
}

const saveLine = (plans: PlanLine) => db.settings.update('app', { plans })

/** Forgets the last change of plan, deleting the plan it put away unless it's still in line. In a transaction. */
async function forgetChange(settings: Settings): Promise<PlanLine> {
  const { change, ...rest } = settings.plans
  if (!change) return settings.plans
  if (change.from !== settings.activeSplitId && !rest.queue.includes(change.from)) await deletePlan(change.from)
  const plans = { ...rest, change: null }
  await saveLine(plans)
  return plans
}

/** The list of past rotations with this plan's routines added, so its full weeks still count for badges. */
async function withPast(past: string[][], split: Split | undefined): Promise<string[][]> {
  if (split?.mode !== 'rotation') return past
  const ids = (await daysOf(split.id)).map((d) => d.id)
  const key = ids.join()
  return ids.length ? [...past.filter((p) => p.join() !== key), ids].slice(-MAX_PAST) : past
}

/** Tidies up before the active plan is replaced by hand. In a transaction. */
export async function beforeReplacing(settings: Settings, old: Split | undefined): Promise<void> {
  const plans = await forgetChange(settings)
  await saveLine({ ...plans, past: await withPast(plans.past, old) })
}

/** What decides which days are rest: the active plan or, while there is none, the one deleted last. */
export async function restPlan(settings: Settings | undefined, database: Pick<AppDB, 'splits'> = db): Promise<Pick<Split, 'mode' | 'schedule'> | undefined> {
  const split = settings?.activeSplitId ? await database.splits.get(settings.activeSplitId) : undefined
  return split ?? settings?.plans.rest
}

/** A deleted plan and how things stood, to be able to put it back. */
export interface DeletedPlan {
  split: Split
  days: SplitDay[]
  plans: PlanLine
  /** The plan that took over, if one was lined up. */
  next: Split | null
}

/**
 * Deletes the active plan. The first one in line starts in its place; without one there is no plan. Past workouts
 * stay, and so do streaks and badges. `null` (nothing deleted) while a workout is running.
 */
export async function deleteActivePlan(now = Date.now()): Promise<DeletedPlan | null> {
  return db.transaction('rw', [db.workouts, ...PLAN_TABLES], async () => {
    const settings = await db.settings.get('app')
    const split = settings?.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    if (!settings || !split || (await db.workouts.filter((w) => w.endedAt === null).count())) return null
    const plans = await forgetChange(settings)
    const days = await daysOf(split.id)
    const after = { ...plans, past: await withPast(plans.past, split), rest: { mode: split.mode, schedule: split.schedule } }
    const started = await advance({ ...settings, plans: after }, undefined, null, now)
    if (!started) await db.settings.update('app', { activeSplitId: null, plans: after })
    await deletePlan(split.id)
    const nextId = started ? (await db.settings.get('app'))!.activeSplitId : null
    return { split, days, plans, next: (nextId && (await db.splits.get(nextId))) || null }
  })
}

/** Puts a deleted plan back, and the one that took over first in line again. `false` if another was chosen since. */
export async function restorePlan({ split, days, plans, next }: DeletedPlan): Promise<boolean> {
  return db.transaction('rw', PLAN_TABLES, async () => {
    const settings = await db.settings.get('app')
    if (!settings || settings.activeSplitId !== (next?.id ?? null)) return false
    await db.splits.put(split)
    await db.splitDays.bulkPut(days)
    if (next) await db.splits.update(next.id, { since: undefined })
    await db.settings.update('app', { activeSplitId: split.id, plans })
    return true
  })
}

/** Starts the first plan in line. `false` if there is none. In a transaction. */
async function advance(settings: Settings, from: Split | undefined, workoutId: string | null, now: number): Promise<boolean> {
  const plans = await forgetChange(settings)
  const line = (await db.splits.bulkGet(plans.queue)).flatMap((s) => (s ? [s.id] : []))
  const next = line.shift()
  if (!next) return false
  await db.splits.update(next, { rotationsDone: 0, since: now, lastCounted: undefined, round: [], lastRound: undefined })
  await db.settings.update('app', {
    activeSplitId: next,
    plans: {
      ...plans,
      queue: plans.repeat && from ? [...line, from.id] : line,
      change: from ? { workoutId, from: from.id, to: next } : null,
      past: await withPast(plans.past, from),
    },
  })
  return true
}

/** After a workout is finished: ticks its routine off, counts a completed rotation, and starts the next plan after the last one. In a transaction. */
export async function countRotation(w: Workout, now: number): Promise<void> {
  const settings = await db.settings.get('app')
  if (!settings) return
  const plans = await forgetChange(settings)
  if (!settings.activeSplitId || !w.splitDayId) return
  const split = await db.splits.get(settings.activeSplitId)
  if (!split) return
  const ids = (await daysOf(split.id)).map((d) => d.id)
  if (!ids.includes(w.splitDayId)) return
  if (split.mode !== 'rotation') {
    // Trained by weekday meanwhile: back in a rotation, it goes on from the last workout.
    if (split.round) await db.splits.update(split.id, { round: undefined })
    return
  }
  await handleRoutine({ ...settings, plans }, split, ids, { dayId: w.splitDayId, workoutId: w.id }, now, w.startedAt)
}

/** Marks a routine done or skipped. If none are left, the rotation is complete and may end the plan. In a transaction. */
async function handleRoutine(settings: Settings, split: Split, ids: string[], entry: RoundEntry, now: number, before?: number): Promise<void> {
  const counted = split.rotationsDone ?? 0
  let done = counted
  let round = await roundOf(split, ids, before)
  if (roundComplete(ids, round)) {
    // What was left to do has been deleted from the plan since, which completed it as well.
    round = []
    done++
  }
  const old = round.find((e) => e.dayId === entry.dayId)
  // Doing one again is a bonus; doing one that was skipped counts after all.
  if (!old) round = [...round, entry]
  else if (old.workoutId === null) round = round.map((e) => (e === old ? entry : e))

  if (roundComplete(ids, round)) {
    done++
    const lastRound = round.filter((e) => e !== entry)
    await db.splits.update(split.id, { rotationsDone: done, round: [], lastRound, lastCounted: entry.workoutId ?? undefined })
  } else {
    await db.splits.update(split.id, { rotationsDone: done, round })
  }
  if (split.rotations && done > counted && done >= split.rotations) await advance(settings, split, entry.workoutId, now)
}

/** The rotation being done, if this routine is in it. In a transaction. */
async function rotationWith(dayId: string) {
  const settings = await db.settings.get('app')
  const split = settings?.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
  if (!settings || split?.mode !== 'rotation') return null
  const ids = (await daysOf(split.id)).map((d) => d.id)
  return ids.includes(dayId) ? { settings, split, ids } : null
}

/** Leaves a routine out of this rotation. Skipping the last one left completes it. */
export async function skipRoutine(dayId: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', [db.workouts, ...PLAN_TABLES], async () => {
    const at = await rotationWith(dayId)
    if (at) await handleRoutine(at.settings, at.split, at.ids, { dayId, workoutId: null }, now)
  })
}

/** Puts a skipped routine back in this rotation. */
export async function unskipRoutine(dayId: string): Promise<void> {
  await db.transaction('rw', [db.workouts, ...PLAN_TABLES], async () => {
    const at = await rotationWith(dayId)
    if (!at) return
    const round = await roundOf(at.split, at.ids)
    await db.splits.update(at.split.id, { round: round.filter((e) => e.dayId !== dayId || e.workoutId !== null) })
  })
}

/** Puts the plan before the last change back, and the one that took over first in line. In a transaction. */
async function changeBack(settings: Settings): Promise<Split | null> {
  const { change, queue } = settings.plans
  const from = change && (await db.splits.get(change.from))
  if (!from) return null
  await db.splits.update(change.to, { since: undefined })
  await db.settings.update('app', {
    activeSplitId: from.id,
    plans: { ...settings.plans, queue: [change.to, ...queue.filter((id) => id !== from.id)], change: null },
  })
  return from
}

/** When a workout is deleted: its routine is to do again, and a rotation it completed no longer counts. In a transaction. */
export async function uncountRotation(workoutId: string): Promise<void> {
  const settings = await db.settings.get('app')
  if (!settings?.activeSplitId) return
  const split = settings.plans.change?.workoutId === workoutId ? await changeBack(settings) : await db.splits.get(settings.activeSplitId)
  if (!split) return
  if (split.lastCounted === workoutId) {
    await db.splits.update(split.id, {
      rotationsDone: Math.max(0, (split.rotationsDone ?? 0) - 1),
      lastCounted: undefined,
      lastRound: undefined,
      // Once the next rotation is under way, it goes on as it is.
      round: split.round?.length ? split.round : split.lastRound,
    })
  } else if (split.round?.some((e) => e.workoutId === workoutId)) {
    await db.splits.update(split.id, { round: split.round.filter((e) => e.workoutId !== workoutId) })
  }
}

/**
 * Adds a plan after the current one and any already in line. `currentRotations` sets how long the current plan
 * goes on first. If the current plan has already done all its rotations, the new one starts right away.
 */
export async function lineUp(split: Split, days: SplitDay[], currentRotations?: number, now = Date.now()): Promise<'lined up' | 'started'> {
  return db.transaction('rw', PLAN_TABLES, async () => {
    const settings = (await db.settings.get('app'))!
    await db.splits.add({ ...split, mode: 'rotation' })
    await db.splitDays.bulkAdd(days)
    const plans = { ...settings.plans, queue: [...settings.plans.queue, split.id] }
    await saveLine(plans)
    const current = settings.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    const rotations = currentRotations ?? current?.rotations
    if (current && currentRotations) await db.splits.update(current.id, { rotations: currentRotations })
    const over = !current || (current.mode === 'rotation' && rotations && (current.rotationsDone ?? 0) >= rotations)
    return over && (await advance({ ...settings, plans }, current, null, now)) ? 'started' : 'lined up'
  })
}

/** Starts a plan from the line now, before the current one is done. */
export async function startPlan(id: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', PLAN_TABLES, async () => {
    const settings = (await db.settings.get('app'))!
    const { queue } = settings.plans
    if (!queue.includes(id)) return
    const plans = { ...settings.plans, queue: [id, ...queue.filter((x) => x !== id)] }
    const current = settings.activeSplitId ? await db.splits.get(settings.activeSplitId) : undefined
    await advance({ ...settings, plans }, current, null, now)
  })
}

/** Moves a plan in line one place earlier (-1) or later (+1). */
export async function movePlan(id: string, by: -1 | 1): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const { plans } = (await db.settings.get('app'))!
    const queue = [...plans.queue]
    const from = queue.indexOf(id)
    const to = from + by
    if (from === -1 || to < 0 || to >= queue.length) return
    ;[queue[from], queue[to]] = [queue[to]!, queue[from]!]
    await saveLine({ ...plans, queue })
  })
}

/** Takes a plan out of the line and deletes it. Past workouts keep their own names. */
export async function removePlan(id: string): Promise<void> {
  await db.transaction('rw', PLAN_TABLES, async () => {
    const settings = (await db.settings.get('app'))!
    const { plans } = settings
    if (!plans.queue.includes(id) || id === settings.activeSplitId) return
    await saveLine({ ...plans, queue: plans.queue.filter((x) => x !== id), change: plans.change?.from === id ? null : plans.change })
    await deletePlan(id)
  })
}

export async function setPlanRepeat(repeat: boolean): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const { plans } = (await db.settings.get('app'))!
    await saveLine({ ...plans, repeat })
  })
}

const clamp = (n: number, min: number) => Math.min(MAX_ROTATIONS, Math.max(min, Math.round(n)))

/** How many rotations a plan goes on for; `null` = no limit. */
export async function setRotations(splitId: string, rotations: number | null): Promise<void> {
  await db.splits.update(splitId, { rotations: rotations === null ? null : clamp(rotations, 1) })
}

/** Corrects which rotation you're on (1 = the first). */
export async function setCurrentRotation(splitId: string, current: number): Promise<void> {
  await db.splits.update(splitId, { rotationsDone: clamp(current, 1) - 1, lastCounted: undefined })
}

/** Goes back to the plan before the last change; if it had done all its rotations, it gets one more. */
export async function undoPlanChange(): Promise<void> {
  await db.transaction('rw', PLAN_TABLES, async () => {
    const settings = (await db.settings.get('app'))!
    const from = await changeBack(settings)
    const done = from?.rotationsDone ?? 0
    if (!from?.rotations || done < from.rotations) return
    // In a repeating list the plan keeps its length for the next time round.
    await db.splits.update(from.id, settings.plans.repeat ? { rotationsDone: from.rotations - 1 } : { rotations: clamp(done + 1, 1) })
  })
}

/** Hides the note about the last change of plan. */
export async function dismissPlanChange(): Promise<void> {
  await db.transaction('rw', PLAN_TABLES, async () => {
    const settings = await db.settings.get('app')
    if (settings) await forgetChange(settings)
  })
}
