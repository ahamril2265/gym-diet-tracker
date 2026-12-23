import { activePalette } from '../theme/theme'
import { APP_NAME } from './appInfo'

/* Drawing helpers shared by the pictures you can share (badges, weekly recap): 4:5, as social apps crop. */

export const CARD_W = 1080
export const CARD_H = 1350
export const DISPLAY = '"Big Shoulders Display", Impact, sans-serif'
export const SANS = '"Manrope Variable", Manrope, system-ui, sans-serif'

/** An empty card in the current theme, with a glow in `tone` around `glowY`. */
export async function startCard(tone: string, glowY: number): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  await Promise.all([document.fonts.load(`800 100px ${DISPLAY}`), document.fonts.load(`700 40px ${SANS}`)]).catch(() => undefined)
  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not available')
  ctx.fillStyle = activePalette().bg
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  const glow = ctx.createRadialGradient(CARD_W / 2, glowY, 40, CARD_W / 2, glowY, 560)
  glow.addColorStop(0, hexA(tone, 0.28))
  glow.addColorStop(1, hexA(tone, 0))
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  return { canvas, ctx }
}

/** Adds the app name over a flame band, and gives the finished picture. */
export function finishCard({ canvas, ctx }: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }): Promise<Blob> {
  const colors = activePalette()
  const band = ctx.createLinearGradient(0, CARD_H - 90, CARD_W, CARD_H)
  band.addColorStop(0, colors['flame-deep'])
  band.addColorStop(0.5, colors.ember)
  band.addColorStop(1, colors.accent)
  ctx.fillStyle = band
  ctx.fillRect(0, CARD_H - 18, CARD_W, 18)
  spaced(ctx, 0.06)
  ctx.textAlign = 'center'
  ctx.fillStyle = colors.accent
  ctx.font = `800 52px ${DISPLAY}`
  ctx.fillText(APP_NAME.toUpperCase(), CARD_W / 2, CARD_H - 60)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image'))), 'image/png'))
}

/** `#RRGGBB` → `rgba()` with alpha. */
export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** Letter spacing in em, where the canvas supports it (Chrome / Android WebView 99+). */
export function spaced(ctx: CanvasRenderingContext2D, em: number) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${em}em`
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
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
