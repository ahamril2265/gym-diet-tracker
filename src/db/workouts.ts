import Dexie from 'dexie'
import { bestsOf, extrasOf, planSets, type Bests } from '../lib/calc/strength'
import { loggedSets, suggestNext, type LoggedSet, type RepTarget, type Suggestion } from '../lib/calc/suggest'
import { DEFAULT_PLATES } from '../lib/calc/plates'
import { moveInSession, pairsOf } from '../lib/calc/superset'
import { loadRuleOf, sameRule, totalKg, typedKg, withTotals } from '../lib/calc/load'
import { countUnit } from '../lib/cardio'
import { toISODate } from '../lib/date'
import { uid } from '../lib/id'
import { IMPORT_ID } from '../lib/workoutImport'
import { db } from './db'
import { countRotation, PLAN_TABLES, uncountRotation } from './plan'
import type { Exercise, ISODate, LoadRule, Workout, WorkoutSet } from './types'

export const DEFAULT_TARGET = { sets: 3, repMin: 8, repMax: 12 } as const

/** Sets and reps for a newly added exercise; timed ones get a sensible time instead. */
export function startingTarget(ex: Pick<Exercise, 'name'> | undefined): { sets: number; repMin: number; repMax: number } {
  const counts = countUnit(ex)
  if (counts === 'minutes') return { sets: 1, repMin: 20, repMax: 30 }
  return counts === 'seconds' ? { sets: 3, repMin: 30, repMax: 45 } : { ...DEFAULT_TARGET }
}

function omit<V>(rec: Record<string, V>, key: string): Record<string, V> {
  const copy = { ...rec }
  delete copy[key]
  return copy
}

/** The unfinished workout, if one is in progress (there is at most one). */
export async function getActiveWorkout(): Promise<Workout | undefined> {
  return db.workouts
    .orderBy('startedAt')
    .reverse()
    .filter((w) => w.endedAt === null)
    .first()
}

/** All ticked sets ever logged for an exercise, newest first. */
async function doneSetsFor(exerciseId: string): Promise<WorkoutSet[]> {
  const sets = await db.sets
    .where('[exerciseId+date]')
    .between([exerciseId, Dexie.minKey], [exerciseId, Dexie.maxKey])
    .reverse()
    .toArray()
  return sets.filter((s) => s.done)
}

/** Did `s` happen before `workout` started? (Earlier day, or earlier the same day.) */
function isBefore(s: WorkoutSet, workout: Pick<Workout, 'id' | 'date' | 'startedAt'>): boolean {
  if (s.workoutId === workout.id) return false
  if (s.date !== workout.date) return s.date < workout.date
  return (s.completedAt ?? 0) < workout.startedAt
}

/**
 * Sets from the most recent earlier session that included this exercise ("PREVIOUS").
 * With no `workout`, looks at every past session. Weights typed under an older rule are converted to the current one.
 */
export async function previousSetsFor(
  exerciseId: string,
  workout?: Pick<Workout, 'id' | 'date' | 'startedAt'>,
): Promise<WorkoutSet[]> {
  return (await lastSessionsFor(exerciseId, workout, 1))[0] ?? []
}

/** Like previousSetsFor, for the `count` most recent sessions, newest first. */
async function lastSessionsFor(
  exerciseId: string,
  workout: Pick<Workout, 'id' | 'date' | 'startedAt'> | undefined,
  count: number,
): Promise<WorkoutSet[][]> {
  const byWorkout = new Map<string, { key: string; sets: WorkoutSet[] }>()
  for (const s of await doneSetsFor(exerciseId)) {
    if (workout && !isBefore(s, workout)) continue
    // Sessions are ordered by their latest ticked set.
    const key = `${s.date}|${String(s.completedAt ?? 0).padStart(15, '0')}`
    const session = byWorkout.get(s.workoutId) ?? { key, sets: [] }
    session.sets.push(s)
    if (key > session.key) session.key = key
    byWorkout.set(s.workoutId, session)
  }
  const rule = loadRuleOf(await db.exercises.get(exerciseId))
  return [...byWorkout.values()]
    .sort((a, b) => (a.key < b.key ? 1 : -1))
    .slice(0, count)
    .map(({ sets }) =>
      sets
        .sort((a, b) => a.order - b.order)
        .map(({ load, ...s }) => (load && s.kg !== null ? { ...s, kg: typedKg(totalKg(s.kg, load), rule) } : s)),
    )
}

/** Last session's sets, and what to lift today going by the last two sessions. */
async function historyAndSuggestion(
  exerciseId: string,
  workout: Pick<Workout, 'id' | 'date' | 'startedAt'>,
  target: RepTarget,
): Promise<{ previous: WorkoutSet[]; suggestion: Suggestion | null }> {
  const [recent, exercise, settings] = await Promise.all([lastSessionsFor(exerciseId, workout, 2), db.exercises.get(exerciseId), db.settings.get('app')])
  const previous = recent[0] ?? []
  if (!exercise || !previous.length) return { previous, suggestion: null }
  const workouts = await db.workouts.bulkGet(recent.map((sets) => sets[0]!.workoutId))
  const suggestion = suggestNext({
    exercise,
    rule: loadRuleOf(exercise),
    target,
    unit: settings?.weightUnit ?? 'kg',
    plates: (settings?.plates ?? DEFAULT_PLATES)[settings?.weightUnit ?? 'kg'],
    today: workout.date,
    sessions: recent.map((sets, i) => ({
      date: sets[0]!.date,
      target: workouts[i]?.targets[exerciseId] ?? target,
      sets: loggedSets(sets),
    })),
  })
  return { previous, suggestion }
}

/** Personal bests (total weight lifted) from everything logged before `workout`. */
export async function historyBestsFor(exerciseId: string, workout: Pick<Workout, 'id' | 'date' | 'startedAt'>): Promise<Bests> {
  const sets = (await doneSetsFor(exerciseId)).filter((s) => isBefore(s, workout))
  const ex = await db.exercises.get(exerciseId)
  return bestsOf(withTotals(sets, new Map(ex ? [[ex.id, ex]] : [])))
}

/** The finished workout before this one of the same routine (same name for workouts without one), with its sets. */
export async function previousSession(workout: Pick<Workout, 'startedAt' | 'splitDayId' | 'name'>): Promise<{ workout: Workout; sets: WorkoutSet[] } | null> {
  const before = await db.workouts
    .where('startedAt')
    .below(workout.startedAt)
    .reverse()
    .filter((w) => w.endedAt !== null && (workout.splitDayId ? w.splitDayId === workout.splitDayId : w.name === workout.name))
    .first()
  return before ? { workout: before, sets: await db.sets.where('workoutId').equals(before.id).toArray() } : null
}

/** PREVIOUS sets, today's suggestion and personal bests for one exercise, relative to `workout`. */
export async function exerciseHistory(
  exerciseId: string,
  workout: Pick<Workout, 'id' | 'date' | 'startedAt' | 'targets'>,
): Promise<{ previous: WorkoutSet[]; bests: Bests; suggestion: Suggestion | null }> {
  const [history, bests] = await Promise.all([
    historyAndSuggestion(exerciseId, workout, workout.targets[exerciseId] ?? DEFAULT_TARGET),
    historyBestsFor(exerciseId, workout),
  ])
  return { ...history, bests }
}

async function plannedSetRows(
  workout: Pick<Workout, 'id' | 'date' | 'startedAt'>,
  exerciseId: string,
  target: RepTarget,
): Promise<WorkoutSet[]> {
  const { previous, suggestion } = await historyAndSuggestion(exerciseId, workout, target)
  // Warm-ups as last time, working sets as suggested.
  const source = suggestion
    ? [
        ...previous.filter((s) => s.isWarmup),
        ...suggestion.sets.map((s, i) => ({ ...s, isWarmup: false, done: true, order: previous.length + i })),
      ]
    : previous
  return planSets(source, target.sets).map((p, order) => ({
    id: uid(),
    workoutId: workout.id,
    exerciseId,
    date: workout.date,
    order,
    kg: p.kg,
    reps: p.reps,
    isWarmup: p.isWarmup,
    done: false,
    ...extrasOf(p),
  }))
}

/**
 * Starts a workout for a split day (or an empty one) with sets prefilled with today's suggestion (see suggestNext).
 * If a workout is already in progress, returns that one instead of starting a second.
 */
export async function startWorkout(splitDayId: string | null, now = new Date()): Promise<string> {
  return db.transaction('rw', [db.workouts, db.sets, db.splitDays, db.exercises, db.settings], async () => {
    const active = await getActiveWorkout()
    if (active) return active.id

    const day = splitDayId ? await db.splitDays.get(splitDayId) : undefined
    const plan = (day?.exercises ?? []).filter(
      (e, i, all) => all.findIndex((x) => x.exerciseId === e.exerciseId) === i,
    )
    const pairs = pairsOf(day?.exercises ?? [])
    const workout: Workout = {
      id: uid(),
      date: toISODate(now),
      splitDayId: day?.id ?? null,
      name: day?.name ?? 'Workout',
      startedAt: now.getTime(),
      endedAt: null,
      notes: '',
      exerciseOrder: plan.map((e) => e.exerciseId),
      exerciseNotes: {},
      targets: Object.fromEntries(plan.map((e) => [e.exerciseId, { sets: e.sets, repMin: e.repMin, repMax: e.repMax }])),
      ...(pairs.length ? { pairs } : {}),
    }
    const sets: WorkoutSet[] = []
    for (const e of plan) sets.push(...(await plannedSetRows(workout, e.exerciseId, e)))
    await db.workouts.add(workout)
    await db.sets.bulkAdd(sets)
    return workout.id
  })
}

export async function addExercise(workoutId: string, exerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, db.exercises, db.settings, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w || w.exerciseOrder.includes(exerciseId)) return
    const target = startingTarget(await db.exercises.get(exerciseId))
    const rows = await plannedSetRows(w, exerciseId, target)
    await db.workouts.update(workoutId, {
      exerciseOrder: [...w.exerciseOrder, exerciseId],
      targets: { ...w.targets, [exerciseId]: target },
    })
    await db.sets.bulkAdd(rows)
  })
}

/**
 * Swaps an exercise in place: same spot in the session, same planned sets and reps. Its sets are replaced with
 * the new exercise's prefilled sets. Refused (`false`) when the new exercise is already in the session.
 */
export async function replaceExercise(workoutId: string, oldId: string, newId: string): Promise<boolean> {
  return db.transaction('rw', db.workouts, db.sets, db.exercises, db.settings, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w || !w.exerciseOrder.includes(oldId) || oldId === newId) return false
    if (w.exerciseOrder.includes(newId)) return false
    const target = w.targets[oldId] ?? { ...DEFAULT_TARGET }
    await db.sets.where('workoutId').equals(workoutId).and((s) => s.exerciseId === oldId).delete()
    await db.sets.bulkAdd(await plannedSetRows(w, newId, target))
    await db.workouts.update(workoutId, {
      exerciseOrder: w.exerciseOrder.map((id) => (id === oldId ? newId : id)),
      targets: { ...omit(w.targets, oldId), [newId]: target },
      exerciseNotes: omit(w.exerciseNotes, oldId),
      ...(w.pairs ? { pairs: w.pairs.map(([a, b]): [string, string] => [a === oldId ? newId : a, b === oldId ? newId : b]) } : {}),
    })
    return true
  })
}

/**
 * Switches to another version of the same lift (e.g. dumbbell instead of machine) when that's what you're really
 * doing: ticked sets move to it as typed, the rest are prefilled from its own history. Same spot, planned sets and
 * reps; today's note moves along. Refused (`false`) when that version is already in the session.
 */
export async function switchVariant(workoutId: string, oldId: string, newId: string): Promise<boolean> {
  return db.transaction('rw', db.workouts, db.sets, db.exercises, db.settings, async () => {
    const note = (await db.workouts.get(workoutId))?.exerciseNotes[oldId]
    const done = (await db.sets.where('workoutId').equals(workoutId).toArray()).filter((s) => s.exerciseId === oldId && s.done)
    if (!(await replaceExercise(workoutId, oldId, newId))) return false
    if (note) await setExerciseNote(workoutId, newId, note)
    if (!done.length) return true
    const fresh = (await db.sets.where('workoutId').equals(workoutId).toArray()).filter((s) => s.exerciseId === newId).sort((a, b) => a.order - b.order)
    const moved = done.sort((a, b) => a.order - b.order)
    // Moved warm-ups and working sets take the place of as many fresh ones.
    const drop = new Set<string>()
    for (const isWarmup of [true, false]) {
      const n = moved.filter((s) => s.isWarmup === isWarmup).length
      for (const s of fresh.filter((x) => x.isWarmup === isWarmup).slice(0, n)) drop.add(s.id)
    }
    const all = [...moved.map((s) => ({ ...s, exerciseId: newId })), ...fresh.filter((s) => !drop.has(s.id))]
    await db.sets.bulkDelete([...drop])
    await db.sets.bulkPut([...all.filter((s) => s.isWarmup), ...all.filter((s) => !s.isWarmup)].map((s, order) => ({ ...s, order })))
    return true
  })
}

/**
 * Sets how an exercise's typed weight is counted. With `recountPast` every logged set is counted the new way (you
 * always typed it like this); otherwise earlier workouts keep the way they were counted, `workoutId` and later ones
 * use the new rule, and prefilled numbers are converted so they still mean the same weight.
 */
export async function setLoadRule(exerciseId: string, rule: LoadRule, recountPast: boolean, workoutId: string): Promise<void> {
  await db.transaction('rw', db.exercises, db.sets, db.workouts, db.settings, async () => {
    const ex = await db.exercises.get(exerciseId)
    if (!ex) return
    const before = loadRuleOf(ex)
    const workout = await db.workouts.get(workoutId)
    if (!workout || (sameRule(before, rule) && !recountPast)) return
    const { previous, suggestion } = await historyAndSuggestion(exerciseId, workout, workout.targets[exerciseId] ?? DEFAULT_TARGET)
    const prefilled = new Set([...previous, ...(suggestion?.sets ?? [])].map((s) => s.kg))
    await db.sets.where('exerciseId').equals(exerciseId).modify((s) => {
      // From another app: never typed here, so its own rule stays.
      if (s.workoutId.startsWith(IMPORT_ID)) return
      if (recountPast) delete s.load
      else if (s.workoutId !== workoutId) s.load ??= before
      else if (!s.done && s.kg !== null && prefilled.has(s.kg)) s.kg = typedKg(totalKg(s.kg, before), rule)
    })
    await db.exercises.update(exerciseId, { load: rule })
  })
}

async function removeExerciseInTx(w: Workout, exerciseId: string) {
  await db.sets.where('workoutId').equals(w.id).and((s) => s.exerciseId === exerciseId).delete()
  await db.workouts.update(w.id, {
    exerciseOrder: w.exerciseOrder.filter((id) => id !== exerciseId),
    targets: omit(w.targets, exerciseId),
    exerciseNotes: omit(w.exerciseNotes, exerciseId),
    ...(w.pairs ? { pairs: w.pairs.filter((p) => !p.includes(exerciseId)) } : {}),
  })
}

/** Changes the order of this workout only, e.g. when a machine is taken. See moveInSession. */
export async function moveExercise(workoutId: string, exerciseId: string, left: string[], to: -1 | 1 | 'end'): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId)
    if (w) await db.workouts.update(workoutId, { exerciseOrder: moveInSession(w.exerciseOrder, left, w.pairs, exerciseId, to) })
  })
}

export async function removeExercise(workoutId: string, exerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(workoutId)
    if (w) await removeExerciseInTx(w, exerciseId)
  })
}

/** Adds a working set at the end, copying the last set's numbers. */
export async function addSet(workoutId: string, exerciseId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w) return
    const sets = (await db.sets.where('workoutId').equals(workoutId).toArray())
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.order - b.order)
    const last = sets[sets.length - 1]
    await db.sets.add({
      id: uid(),
      workoutId,
      exerciseId,
      date: w.date,
      order: (last?.order ?? -1) + 1,
      kg: last?.kg ?? null,
      reps: last?.reps ?? null,
      isWarmup: false,
      done: false,
      ...extrasOf(last),
    })
  })
}

export async function updateSet(id: string, patch: Partial<Pick<WorkoutSet, 'kg' | 'reps' | 'isWarmup' | 'done' | 'completedAt' | 'rpe' | 'km' | 'incline'>>) {
  await db.sets.update(id, patch)
}

/** Puts `numbers` into the working sets not ticked yet (the n-th set takes the n-th, extra sets the last). */
export async function fillSets(workoutId: string, exerciseId: string, numbers: LoggedSet[]): Promise<void> {
  if (!numbers.length) return
  await db.transaction('rw', db.sets, async () => {
    const working = (await db.sets.where('workoutId').equals(workoutId).toArray())
      .filter((s) => s.exerciseId === exerciseId && !s.isWarmup)
      .sort((a, b) => a.order - b.order)
    await db.sets.bulkPut(working.map((s, i) => ({ ...s, ...(numbers[i] ?? numbers[numbers.length - 1]!) })).filter((s) => !s.done))
  })
}

/** Sets the weight (as typed, kg) of the working sets not ticked yet; reps stay. */
export async function setRemainingWeight(workoutId: string, exerciseId: string, kg: number): Promise<void> {
  await db.sets
    .where('workoutId')
    .equals(workoutId)
    .and((s) => s.exerciseId === exerciseId && !s.isWarmup && !s.done)
    .modify({ kg })
}

export async function deleteSet(id: string) {
  await db.sets.delete(id)
}

export interface PreviousNote {
  note: string
  date: ISODate
  /** The workout it was written in (e.g. "Pull A"). */
  workoutName: string
}

/**
 * The latest note written for an exercise in any workout before this one (any routine), so it can be shown the
 * next time. Workouts without a note for it are skipped.
 */
export async function previousNoteFor(exerciseId: string, workout: Pick<Workout, 'id' | 'startedAt'>): Promise<PreviousNote | null> {
  const w = await db.workouts
    .where('startedAt')
    .below(workout.startedAt)
    .reverse()
    .filter((x) => x.id !== workout.id && Boolean(x.exerciseNotes[exerciseId]?.trim()))
    .first()
  return w ? { note: w.exerciseNotes[exerciseId]!.trim(), date: w.date, workoutName: w.name } : null
}

export async function setExerciseNote(workoutId: string, exerciseId: string, note: string) {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId)
    if (!w) return
    const exerciseNotes = { ...w.exerciseNotes }
    if (note.trim()) exerciseNotes[exerciseId] = note
    else delete exerciseNotes[exerciseId]
    await db.workouts.update(workoutId, { exerciseNotes })
  })
}

/** Saves the session: drops unticked sets and exercises with nothing logged, stamps the end time. */
export async function finishWorkout(workoutId: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', [db.workouts, db.sets, ...PLAN_TABLES], async () => {
    const w = await db.workouts.get(workoutId)
    if (!w || w.endedAt !== null) return
    const sets = await db.sets.where('workoutId').equals(workoutId).toArray()
    await db.sets.bulkDelete(sets.filter((s) => !s.done || s.reps === null).map((s) => s.id))
    const logged = new Set(sets.filter((s) => s.done && s.reps !== null).map((s) => s.exerciseId))
    await db.workouts.update(workoutId, {
      endedAt: now,
      exerciseOrder: w.exerciseOrder.filter((id) => logged.has(id)),
    })
    await countRotation(w, now)
  })
}

/** Removes a workout and all its sets (discarding an in-progress one, or deleting from history). */
export async function deleteWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', [db.workouts, db.sets, ...PLAN_TABLES], async () => {
    await db.sets.where('workoutId').equals(workoutId).delete()
    await db.workouts.delete(workoutId)
    await uncountRotation(workoutId)
  })
}
