import { describe, expect, it } from 'vitest'
import { encodeWav, renderTone, TONE_RATE, TONES } from './tones'

// The Android notification sounds, as data URLs.
const files = import.meta.glob<string>('../../android/app/src/main/res/raw/tone_*.wav', { query: '?inline', import: 'default', eager: true })

const samplesOf = (bytes: Uint8Array) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Array.from({ length: (bytes.length - 44) / 2 }, (_, i) => view.getInt16(44 + i * 2, true))
}

describe('tones', () => {
  it.each(TONES.map((t) => t.id))('%s is short, never clips and starts and ends quietly', (id) => {
    const s = renderTone(id, TONE_RATE)
    expect(s.length / TONE_RATE).toBeGreaterThan(0.3)
    expect(s.length / TONE_RATE).toBeLessThan(3)
    expect(Math.max(...s.map(Math.abs))).toBeCloseTo(0.9, 3)
    expect(Math.abs(s[0]!)).toBeLessThan(0.01)
    expect(Math.abs(s[s.length - 1]!)).toBeLessThan(0.05)
  })

  it('has an Android sound file for every tone, matching what the app plays (else run: npm run tones)', () => {
    expect(Object.keys(files).map((p) => /tone_(\w+)\.wav$/.exec(p)![1]).sort()).toEqual(TONES.map((t) => t.id).sort())
    for (const [path, url] of Object.entries(files)) {
      const id = TONES.find((t) => path.endsWith(`tone_${t.id}.wav`))!.id
      const file = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
      const fresh = encodeWav(renderTone(id, TONE_RATE), TONE_RATE)
      expect(file.length, id).toBe(fresh.length)
      const a = samplesOf(file)
      const worst = samplesOf(fresh).reduce((m, v, i) => Math.max(m, Math.abs(v - a[i]!)), 0)
      expect(worst, id).toBeLessThanOrEqual(2) // rounding only
    }
  })
})
