import { beforeEach, describe, expect, it } from 'vitest'
import { updateSettings } from '../db/actions'
import { createBackup, parseBackup, restoreBackup } from '../db/backup'
import { db } from '../db/db'
import { initDb } from '../db/init'
import { DEFAULT_SOUNDS, soundLabel } from './sounds'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('sound settings', () => {
  it('gives existing installs the defaults on the next launch', async () => {
    await initDb(db)
    const { sounds: _, ...old } = (await db.settings.get('app'))!
    await db.settings.put(old as never)
    await initDb(db)
    expect((await db.settings.get('app'))!.sounds).toEqual(DEFAULT_SOUNDS)
  })

  it('travels in a backup', async () => {
    await initDb(db)
    const sounds = { ...DEFAULT_SOUNDS, rest: { id: 'gong' as const }, restVolume: 0.8, restVibrate: false }
    await updateSettings({ sounds })
    await db.profile.put({ id: 'me', name: 'Test' } as never) // a backup needs a profile
    const json = JSON.stringify(await createBackup(db, { includePhotos: false }))
    await updateSettings({ sounds: DEFAULT_SOUNDS })
    const parsed = parseBackup(json)
    if (!parsed.ok) throw new Error('backup not readable')
    await restoreBackup(db, parsed.backup, 'replace')
    expect((await db.settings.get('app'))!.sounds).toEqual(sounds)
  })

  it('names every kind of choice', () => {
    expect(soundLabel({ id: 'bell' })).toBe('Boxing bell')
    expect(soundLabel({ id: 'silent' })).toBe('Silent')
    expect(soundLabel({ id: 'phone', uri: 'content://x', name: 'Over the Horizon' })).toBe('Over the Horizon')
  })
})
