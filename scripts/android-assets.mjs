// Generates the Android launcher icons and splash images from public/logo.svg.
// Run with `npm run android:assets` after changing the logo.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import sharp from 'sharp'

const res = 'android/app/src/main/res'
const BG = '#0F0B09'
const logo = readFileSync('public/logo.svg', 'utf8')
// The flame alone (no rounded square), for the adaptive icon foreground and the splash.
const flame = logo.replace(/<rect[^>]*\/>/, '')

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }

async function png(svg, size, out, { pad = 0, background } = {}) {
  const inner = Math.round(size * (1 - 2 * pad))
  const img = await sharp(Buffer.from(svg)).resize(inner, inner).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: img, gravity: 'center' }])
    .png()
    .toFile(out)
}

for (const [d, k] of Object.entries(DENSITIES)) {
  const dir = `${res}/mipmap-${d}`
  // Legacy square and round icons (Android 7).
  await png(logo, Math.round(48 * k), `${dir}/ic_launcher.png`)
  const r = Math.round(48 * k)
  const circle = Buffer.from(`<svg width="${r}" height="${r}"><circle cx="${r / 2}" cy="${r / 2}" r="${r / 2}"/></svg>`)
  await sharp(Buffer.from(logo.replace('rx="112"', 'rx="256"'))).resize(r, r).composite([{ input: circle, blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher_round.png`)
  // Adaptive icon foreground: 108 dp canvas, flame inside the 66 dp safe zone.
  await png(flame, Math.round(108 * k), `${dir}/ic_launcher_foreground.png`, { pad: 0.24 })
}

// Splash images used before Android 12 (12+ uses the theme's icon + background colour).
for (const dir of readdirSync(res).filter((n) => n.startsWith('drawable'))) {
  const file = `${res}/${dir}/splash.png`
  if (!existsSync(file)) continue
  const { width, height } = await sharp(file).metadata()
  const size = Math.round(Math.min(width, height) * 0.28)
  const icon = await sharp(Buffer.from(flame)).resize(size, size).png().toBuffer()
  await sharp({ create: { width, height, channels: 4, background: BG } }).composite([{ input: icon, gravity: 'center' }]).png().toFile(`${file}.tmp`)
  const { renameSync } = await import('node:fs')
  renameSync(`${file}.tmp`, file)
}
console.log('Android icons and splash generated.')
