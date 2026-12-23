import { beforeEach, describe, expect, it } from 'vitest'
import { formatWater, lastAmount, totalMl, waterProblem, waterVsGoal } from '../lib/water'
import { createBackup, parseBackup, restoreBackup } from './backup'
import { db } from './db'
import { DEFAULT_SETTINGS } from './defaults'
import { initDb } from './init'
import type { Settings, WaterLog } from './types'
import { deleteWater, saveWater } from './water'

const DAY = '2026-12-23'
const total = async (d = DAY) => totalMl(await db.water.get(d))

/** The settings and days as the app stored them when it counted glasses. */
const { waterGoalMl: _ml, ...rest } = DEFAULT_SETTINGS
const oldSettings = { ...rest, onboarded: true, waterGoalGlasses: 10 } as unknown as Settings
const oldDays = [{ date: '2026-12-21', glasses: 6 }, { date: '2026-12-22', glasses: 0 }] as unknown as WaterLog[]

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('drinks', () => {
  beforeEach(async () => void (await initDb(db)))

  it('adds, changes and deletes single drinks', async () => {
    expect(await saveWater(DAY, 500, undefined, 1000)).toBeNull()
    expect(await saveWater(DAY, 330, undefined, 2000)).toBeNull()
    const [a, b] = (await db.water.get(DAY))!.entries
    expect([a!.ml, a!.at, b!.ml, b!.at]).toEqual([500, 1000, 330, 2000])
    await saveWater(DAY, 750, a!.id, 9000)
    expect((await db.water.get(DAY))!.entries).toEqual([{ ...a, ml: 750 }, b])
    await deleteWater(DAY, b!.id)
    expect(await total()).toBe(750)
  })

  it('refuses slips without changing the day', async () => {
    await saveWater(DAY, 500)
    for (const bad of [5000, 0, -250, 1.5, NaN]) expect(await saveWater(DAY, bad)).toEqual(expect.any(String))
    expect(await total()).toBe(500)
    expect(waterProblem(1000, 9001)).toMatch('10 L')
    expect(waterProblem(1000, 9000)).toBeNull()
  })
})

describe('days counted in glasses', () => {
  it('converts days and the goal once, at 250 ml a glass', async () => {
    await db.settings.put(oldSettings)
    await db.water.bulkPut(oldDays)
    const s = await initDb(db)
    expect(s.waterGoalMl).toBe(2500)
    expect(s).not.toHaveProperty('waterGoalGlasses')
    expect(await db.settings.get('app')).toEqual(s)
    expect([await total('2026-12-21'), await total('2026-12-22')]).toEqual([1500, 0])
    expect((await db.water.get('2026-12-21'))!.entries[0]!.at).toBeNull()
    await saveWater('2026-12-21', 200)
    await initDb(db)
    expect(await total('2026-12-21')).toBe(1700)
  })

  it('restores an old backup, and a new one unchanged', async () => {
    await initDb(db)
    const old = { app: 'gym-diet-tracker', version: 1, exportedAt: '2026-12-22T10:00:00Z', includesPhotos: false, tables: { profile: [{ id: 'me' }], settings: [oldSettings], water: oldDays } }
    const parsed = parseBackup(JSON.stringify(old))
    if (!parsed.ok) throw new Error(parsed.error)
    await restoreBackup(db, parsed.backup, 'replace')
    expect(await total('2026-12-21')).toBe(1500)
    expect((await db.settings.get('app'))!.waterGoalMl).toBe(2500)
    expect(await db.settings.get('app')).not.toHaveProperty('waterGoalGlasses')

    await saveWater(DAY, 330)
    const before = await db.water.toArray()
    const again = parseBackup(JSON.stringify(await createBackup(db, { includePhotos: false })))
    if (!again.ok) throw new Error(again.error)
    await restoreBackup(db, again.backup, 'replace')
    expect(await db.water.toArray()).toEqual(before)
  })
})

describe('wording', () => {
  it('uses ml below a litre', () => {
    expect([330, 1000, 1250, 1333].map(formatWater)).toEqual(['330 ml', '1 L', '1.25 L', '1.33 L'])
    expect(waterVsGoal(1250, 2000)).toEqual(['1.25', '2 L'])
    expect(waterVsGoal(0, 750)).toEqual(['0', '750 ml'])
  })

  it('remembers the last amount, not converted glasses', () => {
    expect(lastAmount([{ date: 'b', entries: [{ id: '1', ml: 330, at: 5 }, { id: '2', ml: 1500, at: null }] }, { date: 'a', entries: [{ id: '3', ml: 500, at: 2 }] }])).toBe(330)
    expect(lastAmount([{ date: 'a', entries: [{ id: '2', ml: 1500, at: null }] }])).toBeNull()
  })
})
