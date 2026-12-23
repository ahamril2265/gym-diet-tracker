import { defaultLoadRule } from '../lib/calc/load'
import { toISODate } from '../lib/date'
import { uid } from '../lib/id'
import { IMPORT_ID, toLogged, type WorkoutHistory } from '../lib/workoutImport'
import { db } from './db'
import type { Equipment, Exercise, LoadRule, Muscle, WeightUnit, Workout, WorkoutSet } from './types'

/** Where an exercise from the file goes: one from the library, a new custom one, or nowhere. */
export type ExerciseChoice = { exerciseId: string } | { create: { name: string; muscle: Muscle; equipment: Equipment } } | { skip: true }

export interface ImportOptions {
  /** By the name in the file. */
  choices: Map<string, ExerciseChoice>
  unit: WeightUnit
  /** Whether dumbbell weights in the file are for one dumbbell or for both together. */
  dumbbells: 'each' | 'both'
}

/** Lifts with a dumbbell in each hand, where the file can mean either weight. */
export const usesTwoDumbbells = (e: Pick<Exercise, 'id' | 'equipment'>) => e.equipment === 'dumbbell' && defaultLoadRule(e).mode === 'each'

const FULL: LoadRule = { mode: 'total', barKg: 0 }
const EACH: LoadRule = { mode: 'each', barKg: 0 }

/** Which of the file's workouts are here already. */
export async function alreadyImported(history: WorkoutHistory): Promise<number> {
  return (await db.workouts.bulkGet(history.workouts.map((w) => w.id))).filter(Boolean).length
}

/**
 * Adds the workouts that aren't here yet; everything already logged stays as it is. Every set keeps its own weight
 * rule (these apps write the full weight, bar included), so changing how you type a lift never recounts them.
 */
export async function importHistory(history: WorkoutHistory, { choices, unit, dumbbells }: ImportOptions): Promise<{ workouts: number; sets: number }> {
  return db.transaction('rw', db.exercises, db.workouts, db.sets, async () => {
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    const target = new Map<string, Exercise>()
    for (const { name } of history.exercises) {
      const choice = choices.get(name)
      if (!choice || 'skip' in choice) continue
      if ('exerciseId' in choice) {
        const e = exercises.get(choice.exerciseId)
        if (e) target.set(name, e)
        continue
      }
      const wanted = choice.create.name.trim()
      let e = [...exercises.values()].find((x) => x.name.trim().toLowerCase() === wanted.toLowerCase())
      if (!e) {
        e = { id: `custom-${uid()}`, name: wanted, muscle: choice.create.muscle, equipment: choice.create.equipment, isCompound: false, custom: true }
        await db.exercises.add(e)
        exercises.set(e.id, e)
      }
      target.set(name, e)
    }

    const have = new Set((await db.workouts.bulkGet(history.workouts.map((w) => w.id))).flatMap((w) => (w ? [w.id] : [])))
    const workouts: Workout[] = []
    const sets: WorkoutSet[] = []
    for (const w of history.workouts) {
      if (have.has(w.id)) continue
      const kept = w.sets.filter((s) => target.has(s.exercise))
      if (!kept.length) continue
      const date = toISODate(new Date(w.startedAt))
      const order: string[] = []
      const counts = new Map<string, number>()
      const step = (w.endedAt - w.startedAt) / kept.length
      kept.forEach((s, i) => {
        const e = target.get(s.exercise)!
        const n = counts.get(e.id) ?? 0
        if (!n) order.push(e.id)
        counts.set(e.id, n + 1)
        const { kg, reps } = toLogged(s, e.name, unit)
        sets.push({
          id: `${w.id}-${i}`,
          workoutId: w.id,
          exerciseId: e.id,
          date,
          order: n,
          kg,
          ...(kg === null ? {} : { load: dumbbells === 'each' && usesTwoDumbbells(e) ? EACH : FULL }),
          reps,
          isWarmup: s.warmup,
          done: true,
          ...(s.rpe ? { rpe: s.rpe } : {}),
          completedAt: Math.round(w.startedAt + step * (i + 1)),
        })
      })
      const notes: Record<string, string> = {}
      for (const [name, note] of Object.entries(w.exerciseNotes)) {
        const id = target.get(name)?.id
        if (id) notes[id] = notes[id] ? `${notes[id]}\n${note}` : note
      }
      workouts.push({
        id: w.id,
        date,
        splitDayId: null,
        name: w.name,
        startedAt: w.startedAt,
        endedAt: w.endedAt,
        notes: w.notes,
        exerciseOrder: order,
        exerciseNotes: notes,
        targets: {},
      })
    }
    await db.workouts.bulkAdd(workouts)
    await db.sets.bulkAdd(sets)
    return { workouts: workouts.length, sets: sets.length }
  })
}

const imported = () => db.workouts.where('id').startsWith(IMPORT_ID)

export const countImported = () => imported().count()

/** Takes every imported workout out again. Workouts logged here, and any exercises added, stay. */
export async function removeImported(): Promise<number> {
  return db.transaction('rw', db.workouts, db.sets, async () => {
    const ids = (await imported().primaryKeys()) as string[]
    await db.sets.where('workoutId').anyOf(ids).delete()
    await db.workouts.bulkDelete(ids)
    return ids.length
  })
}
