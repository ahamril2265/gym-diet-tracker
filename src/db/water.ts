import { uid } from '../lib/id'
import { totalMl, waterProblem } from '../lib/water'
import { db } from './db'
import type { ISODate } from './types'

/** Adds a drink, or changes the one with `id` (its time stays). Returns why it wasn't saved, or `null`. */
export async function saveWater(date: ISODate, ml: number, id?: string, now = Date.now()): Promise<string | null> {
  return db.transaction('rw', db.water, async () => {
    const entries = (await db.water.get(date))?.entries ?? []
    const problem = waterProblem(ml, totalMl({ entries: entries.filter((e) => e.id !== id) }))
    if (problem) return problem
    const next = id ? entries.map((e) => (e.id === id ? { ...e, ml } : e)) : [...entries, { id: uid(), ml, at: now }]
    await db.water.put({ date, entries: next })
    return null
  })
}

export async function deleteWater(date: ISODate, id: string): Promise<void> {
  await db.transaction('rw', db.water, async () => {
    const entries = (await db.water.get(date))?.entries ?? []
    await db.water.put({ date, entries: entries.filter((e) => e.id !== id) })
  })
}
