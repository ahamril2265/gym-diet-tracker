// Writes the app's tones (src/lib/tones.ts) as WAV files for Android notifications. Run: npm run tones
import { mkdirSync, writeFileSync } from 'node:fs'
import { encodeWav, renderTone, TONE_RATE, TONES } from '../src/lib/tones.ts'

const dir = new URL('../android/app/src/main/res/raw/', import.meta.url)
mkdirSync(dir, { recursive: true })
for (const { id } of TONES) {
  const wav = encodeWav(renderTone(id, TONE_RATE), TONE_RATE)
  writeFileSync(new URL(`tone_${id}.wav`, dir), wav)
  console.log(`tone_${id}.wav  ${Math.round(wav.length / 1024)} KB`)
}
