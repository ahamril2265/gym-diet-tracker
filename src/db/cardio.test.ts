import Dexie from 'dexie'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { recapCardItems } from '../features/recap/recapCard'
import { recapLine } from '../features/recap/text'
import { computeAchievements } from '../lib/calc/achievements'
import { weekRecap } from '../lib/calc/recap'
import { loadAchievementInput } from './achievements'
import { createBackup, exportCsv, parseBackup, restoreBackup } from './backup'
import { deleteCardio, loadCardio, saveCardio } from './cardio'
import { createDb, db } from './db'
import { initDb } from './init'
import { loadRecapData } from './recap'
import { addExercise, addSet, finishWorkout, startWorkout, updateSet } from './workouts'

// The build fills this in; the share picture prints the app's name from the same file.
vi.hoisted(() => vi.stubGlobal('__APP_VERSION__', 'test'))

const NOW = new Date(2026, 11, 25, 18, 0) // Friday
const walk = { date: '2026-12-25', kind: 'walk', minutes: 30, effort: 'easy' } as const

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await initDb(db)
  await db.profile.put({ id: 'me', name: 'Asha', sex: 'female', age: 29, heightCm: 162, weightKg: 58, activity: 'light', goal: 'cut', createdAt: 0, updatedAt: 0 })
})

describe('saving cardio', () => {
  it('keeps the time only for today, and drops empty extras', async () => {
    expect(await saveCardio({ ...walk, note: '  ' }, undefined, NOW)).toBeNull()
    expect(await saveCardio({ ...walk, date: '2026-12-24', km: 2.5, incline: 4, note: ' hills ' }, undefined, NOW)).toBeNull()
    const [older, today] = await db.cardio.orderBy('date').toArray()
    expect(today).toEqual({ id: today!.id, at: NOW.getTime(), ...walk })
    expect(older).toMatchObject({ at: null, km: 2.5, incline: 4, note: 'hills' })
  })

  it('refuses mistakes, changes an entry in place and deletes it', async () => {
    expect(await saveCardio({ ...walk, minutes: 0 }, undefined, NOW)).toMatch(/whole minutes/)
    expect(await db.cardio.count()).toBe(0)
    await saveCardio({ ...walk, km: 3 }, undefined, NOW)
    const [entry] = await db.cardio.toArray()
    await saveCardio({ ...walk, kind: 'run', effort: 'hard' }, entry!.id, new Date(2026, 11, 25, 20))
    expect(await db.cardio.toArray()).toEqual([{ id: entry!.id, at: NOW.getTime(), ...walk, kind: 'run', effort: 'hard' }])
    await deleteCardio(entry!.id)
    expect(await db.cardio.count()).toBe(0)
  })
})

/** A finished workout with one steady row. */
async function rowWorkout(start: Date) {
  await db.splitDays.put({ id: 'd', splitId: 's', name: 'Easy Cardio', order: 0, exercises: [{ exerciseId: 'rower-steady', sets: 1, repMin: 20, repMax: 25 }] })
  const id = await startWorkout('d', start)
  const [s] = await db.sets.where('workoutId').equals(id).toArray()
  await updateSet(s!.id, { kg: 0, reps: 20, km: 4, done: true, completedAt: start.getTime() + 1 })
  await finishWorkout(id, start.getTime() + 2)
  return id
}

describe('cardio everywhere else', () => {
  it('lists entries and workout cardio together, newest first', async () => {
    await rowWorkout(new Date(2026, 11, 24, 7))
    await saveCardio(walk, undefined, NOW)
    expect((await loadCardio()).map((s) => [s.label, s.minutes, s.workout?.name ?? null])).toEqual([
      ['Walk', 30, null],
      ['Rower Steady', 20, 'Easy Cardio'],
    ])
  })

  it('starts an added timed exercise with a time, not 8–12', async () => {
    const id = await startWorkout(null, NOW)
    for (const ex of ['bike-steady', 'plank', 'bench-press']) await addExercise(id, ex)
    expect((await db.workouts.get(id))!.targets).toEqual({
      'bike-steady': { sets: 1, repMin: 20, repMax: 30 },
      plank: { sets: 3, repMin: 30, repMax: 45 },
      'bench-press': { sets: 3, repMin: 8, repMax: 12 },
    })
  })

  it('fills in last time’s distance, and copies it to an added set', async () => {
    await rowWorkout(new Date(2026, 11, 24, 7))
    const id = await startWorkout('d', NOW)
    await addSet(id, 'rower-steady')
    const sets = await db.sets.where('workoutId').equals(id).toArray()
    expect(sets.map((s) => [s.reps, s.km])).toEqual([[20, 4], [20, 4]])
    await updateSet(sets[0]!.id, { km: undefined })
    expect('km' in (await db.sets.get(sets[0]!.id))!).toBe(false)
  })

  it('counts toward the week and the streak, not the workouts', async () => {
    await rowWorkout(new Date(2026, 11, 22, 7))
    await saveCardio({ ...walk, date: '2026-12-23', effort: 'hard' }, undefined, NOW)
    await saveCardio({ ...walk, date: '2026-12-24' }, undefined, NOW)
    await saveCardio(walk, undefined, NOW)
    const data = (await loadRecapData('2026-12-25'))!
    const r = weekRecap(data, '2026-12-21')
    expect([r.workouts.length, r.cardioMinutes, r.streak]).toEqual([1, 20 + 60 + 30 + 30, 4])
    expect(recapLine(r)).toBe('1 workout · 140 min cardio')
    expect(recapCardItems(r, data.exercises, { name: '', unit: 'kg', includeWeight: false })).toEqual([
      { label: 'Streak', value: '4 days' },
      { label: 'Cardio', value: '140 min' },
    ])
    const badges = computeAchievements((await loadAchievementInput(db, '2026-12-25'))!)
    expect(badges.find((b) => b.id === 'streak-7')?.current).toBe(4)
    expect(badges.find((b) => b.id === 'workouts-10')?.current).toBe(1)
  })

  it('travels in backups and spreadsheets; older backups restore without it', async () => {
    await saveCardio({ ...walk, km: 2.5, note: 'park, lake' }, undefined, NOW)
    const backup = await createBackup(db, { includePhotos: false })
    expect(await exportCsv(db, 'cardio')).toBe('date,activity,minutes,effort,km,incline_pct,note\r\n2026-12-25,walk,30,easy,2.5,,"park, lake"\r\n')
    const before = await db.cardio.toArray()

    const old = { ...backup, version: 2, tables: { ...backup.tables, cardio: undefined, settings: [{ id: 'app', onboarded: true }] } }
    const parsedOld = parseBackup(JSON.stringify(old))
    if (!parsedOld.ok) throw new Error(parsedOld.error)
    await restoreBackup(db, parsedOld.backup, 'replace')
    expect(await db.cardio.count()).toBe(0)
    expect(await db.settings.get('app')).toMatchObject({ cardioGoalMin: 150, stepGoal: 8000 })

    const parsed = parseBackup(JSON.stringify(backup))
    if (!parsed.ok) throw new Error(parsed.error)
    expect(parsed.counts.cardio).toBe(1)
    await restoreBackup(db, parsed.backup, 'replace')
    expect(await db.cardio.toArray()).toEqual(before)
  })
})

describe('updating the app', () => {
  it('adds cardio to an existing database and keeps everything in it', async () => {
    const name = 'test-cardio-upgrade'
    await Dexie.delete(name)
    const old = new Dexie(name)
    old.version(1).stores({ profile: 'id', settings: 'id', workouts: 'id, date, splitDayId, startedAt', water: 'date' })
    await old.table('workouts').add({ id: 'w', date: '2026-12-01', startedAt: 1 })
    old.close()

    const updated = createDb(name)
    expect(await updated.workouts.count()).toBe(1)
    await updated.cardio.add({ id: 'c', at: null, ...walk })
    expect(await updated.cardio.where('date').equals('2026-12-25').count()).toBe(1)
    updated.close()
    await Dexie.delete(name)
  })
})
