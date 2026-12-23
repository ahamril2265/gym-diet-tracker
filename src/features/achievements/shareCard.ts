import type { Badge } from '../../lib/calc/achievements'
import { fromISODate } from '../../lib/date'
import { CARD_W as W, DISPLAY, finishCard, hexA, SANS, spaced, startCard, wrap } from '../../lib/cardCanvas'
import { activePalette } from '../../theme/theme'
import { tierName } from './meta'

/** Ring colour per tier (index 0 = one-off badges), matching the in-app medals. */
const TIER_COLOR = ['flame', 'bronze', 'silver', 'accent', 'platinum'] as const

/**
 * The picture shared for an earned badge (4:5, as social apps crop): medal, badge name and level, what it took,
 * the date and, if given, your name. `iconSvg` is the badge's icon as SVG markup.
 */
export async function renderShareCard(badge: Badge, iconSvg: string, name: string): Promise<Blob> {
  const colors = activePalette()
  const tone = colors[TIER_COLOR[badge.tier] ?? 'flame']
  const card = await startCard(tone, 470)
  const { ctx } = card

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

  return finishCard(card)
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
