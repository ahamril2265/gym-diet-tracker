/*
 * The app's own alert tones, made from sine waves in code (no recordings, nothing to license). The app plays them
 * straight from here; `npm run tones` writes the same samples to android/app/src/main/res/raw/tone_<id>.wav for
 * notifications, which ring while the app is closed. Run it after changing anything below (a test checks).
 *
 * Keep this file free of imports: the script loads it directly in Node.
 */

export type ToneId = 'beeps' | 'bell' | 'whistle' | 'chime' | 'gong' | 'buzzer'

export const TONES: { id: ToneId; label: string; desc: string }[] = [
  { id: 'beeps', label: 'Beeps', desc: 'Three short rising beeps' },
  { id: 'bell', label: 'Boxing bell', desc: 'Three quick strikes' },
  { id: 'whistle', label: 'Whistle', desc: 'A coach’s double blast' },
  { id: 'chime', label: 'Chime', desc: 'Soft two-note ding-dong' },
  { id: 'gong', label: 'Gong', desc: 'One deep, long strike' },
  { id: 'buzzer', label: 'Buzzer', desc: 'Loud and hard to miss' },
]

export const isToneId = (id: string): id is ToneId => TONES.some((t) => t.id === id)

/** Sample rate of the WAV files. */
export const TONE_RATE = 22050

interface Voice {
  /** Start and length, in seconds. */
  at: number
  len: number
  /** Frequencies sounding together: [Hz, loudness, seconds to fade to about a third (0 = steady)]. */
  parts: [freq: number, gain: number, fade: number][]
  /** Fast pitch wobble: [Hz up and down, times a second]. */
  wobble?: [depth: number, rate: number]
}

// Metal rings at uneven multiples of its base note, and the high ones die away first.
const strike = (at: number, len: number, base: number, fade: number): Voice => ({
  at,
  len,
  parts: [
    [base, 1, fade],
    [base * 2.0, 0.6, fade * 0.7],
    [base * 2.76, 0.45, fade * 0.5],
    [base * 5.4, 0.25, fade * 0.25],
  ],
})

const beep = (at: number, freq: number): Voice => ({ at, len: 0.18, parts: [[freq, 1, 0.09]] })
const blast = (at: number, len: number): Voice => ({
  at,
  len,
  parts: [
    [2350, 1, 0],
    [2620, 0.6, 0],
  ],
  wobble: [70, 32],
})
// Odd multiples make the hollow, square sound of a gym buzzer.
const buzz = (at: number, len: number): Voice => ({
  at,
  len,
  parts: [
    [330, 1, 0],
    [990, 0.45, 0],
    [1650, 0.3, 0],
    [2310, 0.2, 0],
  ],
})

const VOICES: Record<ToneId, Voice[]> = {
  beeps: [beep(0, 880), beep(0.22, 880), beep(0.44, 1320)],
  bell: [strike(0, 0.4, 1050, 0.3), strike(0.26, 0.4, 1050, 0.3), strike(0.52, 1.1, 1050, 0.35)],
  whistle: [blast(0, 0.22), blast(0.32, 0.55)],
  chime: [strike(0, 0.9, 784, 0.35), strike(0.38, 1.1, 587, 0.4)],
  // Most of it sits above 400 Hz: phone speakers can hardly play a real gong's low note.
  gong: [
    {
      at: 0,
      len: 2.2,
      parts: [
        [233, 0.6, 0.9],
        [466, 1, 0.8],
        [643, 0.7, 0.6],
        [1258, 0.4, 0.3],
      ],
    },
  ],
  buzzer: [buzz(0, 0.28), buzz(0.38, 0.28), buzz(0.76, 0.5)],
}

/** Seconds for the start and end of every note, so nothing clicks. */
const EDGE = 0.008

/** The tone as mono samples between -1 and 1, evened out to the same peak level for every tone. */
export function renderTone(id: ToneId, rate: number): Float32Array<ArrayBuffer> {
  const voices = VOICES[id]
  const out = new Float32Array(Math.ceil(Math.max(...voices.map((v) => v.at + v.len)) * rate))
  for (const v of voices) {
    const from = Math.round(v.at * rate)
    const n = Math.min(Math.round(v.len * rate), out.length - from)
    const [depth, speed] = v.wobble ?? [0, 1]
    for (let i = 0; i < n; i++) {
      const t = i / rate
      const edge = Math.min(1, t / EDGE, (n - i) / rate / EDGE)
      const sway = (depth / speed) * (1 - Math.cos(2 * Math.PI * speed * t))
      let s = 0
      for (const [freq, gain, fade] of v.parts) s += gain * (fade ? Math.exp(-t / fade) : 1) * Math.sin(2 * Math.PI * freq * t + sway)
      out[from + i] = out[from + i]! + s * edge
    }
  }
  let peak = 0
  for (const s of out) peak = Math.max(peak, Math.abs(s))
  for (let i = 0; i < out.length; i++) out[i] = (out[i]! / peak) * 0.9
  return out
}

/** 16-bit mono WAV file. */
export function encodeWav(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const text = (at: number, s: string) => [...s].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  data.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  data.setUint32(16, 16, true)
  data.setUint16(20, 1, true) // PCM
  data.setUint16(22, 1, true) // mono
  data.setUint32(24, rate, true)
  data.setUint32(28, rate * 2, true)
  data.setUint16(32, 2, true)
  data.setUint16(34, 16, true)
  text(36, 'data')
  data.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => data.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true))
  return new Uint8Array(data.buffer)
}
