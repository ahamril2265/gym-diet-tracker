import { byNewest, sessionFromLog, sessionsFromWorkouts, type CardioSession } from '../lib/calc/cardio'
import { cardioProblem, isTimedCardio, type CardioDraft } from '../lib/cardio'
import { toISODate } from '../lib/date'
import { uid } from '../lib/id'
import { db } from './db'
import type { CardioLog } from './types'

/** Adds cardio done outside a workout, or changes the entry with `id`. Returns why it wasn't saved, or `null`. */
export async function saveCardio(draft: CardioDraft, id?: string, now = new Date()): Promise<string | null> {
  const today = toISODate(now)
  const problem = cardioProblem(draft, today)
  if (problem) return problem
  await db.transaction('rw', db.cardio, async () => {
    const old = id ? await db.cardio.get(id) : undefined
    // The time is only known for entries made on the day itself.
    const at = old?.date === draft.date ? old.at : draft.date === today ? now.getTime() : null
    const note = draft.note?.trim()
    const row: CardioLog = { id: old?.id ?? uid(), at, date: draft.date, kind: draft.kind, minutes: draft.minutes, effort: draft.effort }
    if (draft.km) row.km = draft.km
    if (draft.incline) row.incline = draft.incline
    if (note) row.note = note
    await db.cardio.put(row)
  })
  return null
}

export async function deleteCardio(id: string): Promise<void> {
  await db.cardio.delete(id)
}

/** All cardio, newest first: logged on its own, and timed cardio exercises in finished workouts. */
export async function loadCardio(): Promise<CardioSession[]> {
  return db.transaction('r', [db.cardio, db.workouts, db.sets, db.exercises], async () => {
    const exercises = new Map((await db.exercises.where('muscle').equals('cardio').toArray()).filter(isTimedCardio).map((e) => [e.id, e]))
    const sets = await db.sets.where('exerciseId').anyOf([...exercises.keys()]).toArray()
    const workouts = (await db.workouts.bulkGet([...new Set(sets.map((s) => s.workoutId))])).flatMap((w) => (w ? [w] : []))
    return [...(await db.cardio.toArray()).map(sessionFromLog), ...sessionsFromWorkouts(workouts, sets, exercises)].sort(byNewest)
  })
}
