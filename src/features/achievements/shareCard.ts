import type { Badge } from '../../lib/calc/achievements'
import { fromISODate } from '../../lib/date'
import { APP_NAME } from '../../lib/appInfo'
import { colors } from '../../theme/colors'
import { tierName } from './meta'

const W = 1080
const H = 1350
const DISPLAY = '"Big Shoulders Display", Impact, sans-serif'
const SANS = '"Manrope Variable", Manrope, system-ui, sans-serif'

/** Ring colour per tier (index 0 = one-off badges), matching the in-app medals. */
const TIER_HEX = [colors.flame, colors.bronze, colors.silver, colors.accent, colors.platinum]

/**
 * The picture shared for an earned badge (4:5, as social apps crop): medal, badge name and level, what it took,
 * the date and, if given, your name. `iconSvg` is the badge's icon as SVG markup.
 */
export async function renderShareCard(badge: Badge, iconSvg: string, name: string): Promise<Blob> {
  await Promise.all([document.fonts.load(`800 100px ${DISPLAY}`), document.fonts.load(`700 40px ${SANS}`)]).catch(() => undefined)

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not available')
  const tone = TIER_HEX[badge.tier] ?? colors.flame

  // Background with a glow behind the medal.
  ctx.fillStyle = colors.bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W / 2, 470, 40, W / 2, 470, 560)
  glow.addColorStop(0, hexA(tone, 0.28))
  glow.addColorStop(1, hexA(tone, 0))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  spaced(ctx, 0.14)
  ctx.fillStyle = colors.muted
  ctx.font = `800 34px ${SANS}`
  ctx.fillText('ACHIEVEMENT UNLOCKED', W / 2, 130)

  // Medal.
  const cx = W / 2
  const cy = 450
  const r = 210
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = hexA(tone, 0.12)
  ctx.fill()
  ctx.lineWidth = 14
  ctx.strokeStyle = tone
  ctx.stroke()
  const icon = await svgImage(iconSvg, tone, 220)
  ctx.drawImage(icon, cx - 110, cy - 110, 220, 220)

  // Name and level.
  spaced(ctx, 0.02)
  ctx.fillStyle = colors.fg
  ctx.font = `800 128px ${DISPLAY}`
  let y = 800
  for (const line of wrap(ctx, badge.title.toUpperCase(), 940).slice(0, 2)) {
    ctx.fillText(line, W / 2, y)
    y += 118
  }
  if (badge.tier) {
    spaced(ctx, 0.18)
    ctx.fillStyle = tone
    ctx.font = `800 44px ${SANS}`
    ctx.fillText(tierName(badge).toUpperCase(), W / 2, y - 30)
    y += 50
  }

  spaced(ctx, 0)
  ctx.fillStyle = colors.muted
  ctx.font = `600 40px ${SANS}`
  for (const line of wrap(ctx, badge.description, 900).slice(0, 2)) {
    ctx.fillText(line, W / 2, y)
    y += 54
  }

  const when = badge.unlockedOn ? fromISODate(badge.unlockedOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
  ctx.fillStyle = colors.faint
  ctx.font = `700 34px ${SANS}`
  ctx.fillText([name.trim(), when].filter(Boolean).join(' · '), W / 2, Math.max(y + 30, 1150))

  // Footer: app name over a flame band.
  const band = ctx.createLinearGradient(0, H - 90, W, H)
  band.addColorStop(0, colors['flame-deep'])
  band.addColorStop(0.5, colors.ember)
  band.addColorStop(1, colors.accent)
  ctx.fillStyle = band
  ctx.fillRect(0, H - 18, W, 18)
  spaced(ctx, 0.06)
  ctx.fillStyle = colors.accent
  ctx.font = `800 52px ${DISPLAY}`
  ctx.fillText(APP_NAME.toUpperCase(), W / 2, H - 60)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image'))), 'image/png'))
}

/** `#RRGGBB` → `rgba()` with alpha. */
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** Letter spacing in em, where the canvas supports it (Chrome / Android WebView 99+). */
function spaced(ctx: CanvasRenderingContext2D, em: number) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${em}em`
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && ctx.measureText(next).width > max) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** Loads an icon's SVG markup as an image, stroked in `color`. */
function svgImage(svg: string, color: string, size: number): Promise<HTMLImageElement> {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
  doc.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  doc.setAttribute('width', String(size))
  doc.setAttribute('height', String(size))
  doc.setAttribute('stroke', color)
  doc.removeAttribute('class')
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(doc))}`
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not draw the badge icon'))
    img.src = url
  })
}
