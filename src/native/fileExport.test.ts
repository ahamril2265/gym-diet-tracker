import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const plugin = vi.hoisted(() => ({ begin: vi.fn(), append: vi.fn(), save: vi.fn(), share: vi.fn(), discardCopy: vi.fn() }))
vi.mock('@capacitor/core', () => ({ registerPlugin: () => plugin }))
vi.mock('../lib/download', () => ({ downloadBlob: vi.fn(), toBase64: (b: Blob) => Promise.resolve(String(b.size)) }))
import { hadFalseBackup, readLastBackup, writeLastBackup } from '../features/me/lastBackup'
import { saveFile, shareFile } from './fileExport'

const MB = 1024 * 1024
const file = new File([new Uint8Array(2 * MB + 5)], 'backup.json', { type: 'application/json;charset=utf-8' })

beforeEach(() => {
  vi.stubGlobal('Capacitor', { isNativePlatform: () => true })
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe('saving in the Android app', () => {
  it('hands the file over in order, in pieces, with its full size', async () => {
    plugin.save.mockResolvedValue({ saved: true, name: 'backup (1).json' })
    expect(await saveFile(file)).toBe('backup (1).json')
    expect(plugin.begin).toHaveBeenCalledWith({ name: 'backup.json' })
    expect(plugin.append.mock.calls.map(([o]) => Number((o as { base64: string }).base64))).toEqual([MB, MB, 5])
    expect(plugin.save).toHaveBeenCalledWith({ name: 'backup.json', mime: 'application/json', size: 2 * MB + 5 })
  })

  it('never claims a save that didn’t happen', async () => {
    plugin.save.mockResolvedValue({ saved: false })
    expect(await saveFile(file)).toBeNull()
    plugin.save.mockRejectedValue(new Error('no space'))
    await expect(saveFile(file)).rejects.toThrow('no space')
    plugin.append.mockRejectedValueOnce(new Error('full'))
    await expect(shareFile(file, 'x')).rejects.toThrow('full')
    expect(plugin.share).not.toHaveBeenCalled()
  })
})

describe('the last backup date', () => {
  it('ignores dates from before Android backups were really saved', () => {
    localStorage.setItem('gdt.lastBackup', '2026-12-20')
    expect([readLastBackup(), hadFalseBackup()]).toEqual([null, true])
    writeLastBackup('2026-12-24')
    expect([readLastBackup(), hadFalseBackup()]).toEqual(['2026-12-24', false])
  })

  it('keeps the web app’s record', () => {
    vi.stubGlobal('Capacitor', undefined)
    localStorage.setItem('gdt.lastBackup', '2026-12-20')
    expect([readLastBackup(), hadFalseBackup()]).toEqual(['2026-12-20', false])
  })
})
