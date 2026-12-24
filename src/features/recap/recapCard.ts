import type { WeightUnit } from '../../db/types'
import type { RecapData, WeekRecap } from '../../lib/calc/recap'
import { CARD_W, DISPLAY, finishCard, hexA, SANS, spaced, startCard } from '../../lib/cardCanvas'
import { formatSet, formatVolume, formatWeekRange } from '../../lib/format'
import { activePalette } from '../../theme/theme'
import { formatWeightChange } from './text'

export interface RecapCardOptions {
  name: string
  unit: WeightUnit
  /** Body weight is only drawn when asked for. */
  includeWeight: boolean
}

/** The picture has room for this many. */
const MAX_ITEMS = 6

/** What the picture says besides the workouts, in order. Nothing empty is shown. */
export function recapCardItems(r: WeekRecap, exercises: RecapData['exercises'], o: RecapCardOptions): { label: string; value: string }[] {
  const top = r.records[0]
  return [
    ...(r.volumeKg > 0 ? [{ label: 'Volume', value: formatVolume(r.volumeKg, o.unit) }] : []),
    ...(r.streak > 0 ? [{ label: 'Streak', value: `${r.streak} ${r.streak === 1 ? 'day' : 'days'}` }] : []),
    ...(r.prCount > 0 ? [{ label: 'New records', value: String(r.prCount) }] : []),
    ...(r.proteinDays > 0 ? [{ label: 'Protein target', value: `${r.proteinDays} / 7 days` }] : []),
    ...(r.cardioMinutes > 0 ? [{ label: 'Cardio', value: `${r.cardioMinutes} min` }] : []),
    ...(o.includeWeight && r.weight ? [{ label: 'Body weight', value: formatWeightChange(r.weight, o.unit) }] : []),
    ...(top ? [{ label: exercises.get(top.exerciseId)?.name ?? 'Best record', value: formatSet(top.kg, top.reps, o.unit) }] : []),
  ].slice(0, MAX_ITEMS)
}

/** The picture shared for a week. */
export async function renderRecapCard(r: WeekRecap, exercises: RecapData['exercises'], o: RecapCardOptions): Promise<Blob> {
  const colors = activePalette()
  const card = await startCard(colors.flame, 420)
  const { ctx } = card
  const mid = CARD_W / 2

  spaced(ctx, 0.14)
  ctx.fillStyle = colors.muted
  ctx.font = `800 34px ${SANS}`
  ctx.fillText('MY WEEK', mid, 120)
  spaced(ctx, 0.02)
  ctx.fillStyle = colors.fg
  fit(ctx, [o.name.trim(), formatWeekRange(r.from)].filter(Boolean).join(' · ').toUpperCase(), mid, 205, 940, 72, DISPLAY)

  ctx.fillStyle = colors.accent
  ctx.font = `800 290px ${DISPLAY}`
  ctx.fillText(String(r.workouts.length), mid, 480)
  spaced(ctx, 0.18)
  ctx.fillStyle = colors.fg
  ctx.font = `800 44px ${SANS}`
  ctx.fillText(r.workouts.length === 1 ? 'WORKOUT' : 'WORKOUTS', mid, 550)

  // Monday to Sunday.
  spaced(ctx, 0)
  ctx.font = `800 32px ${SANS}`
  r.trained.forEach((on, i) => {
    const x = mid + (i - 3) * 116
    ctx.beginPath()
    ctx.arc(x, 645, 42, 0, Math.PI * 2)
    ctx.fillStyle = on ? colors.accent : hexA(colors.fg, 0.08)
    ctx.fill()
    ctx.fillStyle = on ? colors['on-accent'] : colors.faint
    ctx.fillText('MTWTFSS'[i]!, x, 656)
  })

  const items = recapCardItems(r, exercises, o)
  const gap = 20
  const h = 140
  const half = (940 - gap) / 2
  items.forEach((item, i) => {
    const wide = i === items.length - 1 && i % 2 === 0
    const w = wide ? 940 : half
    const x = 70 + (i % 2) * (half + gap)
    const y = 735 + Math.floor(i / 2) * (h + gap)
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 28)
    ctx.fillStyle = hexA(colors.fg, 0.06)
    ctx.fill()
    spaced(ctx, 0.06)
    ctx.fillStyle = colors.muted
    fit(ctx, item.label.toUpperCase(), x + w / 2, y + 46, w - 48, 27, SANS)
    spaced(ctx, 0.01)
    ctx.fillStyle = colors.fg
    fit(ctx, item.value, x + w / 2, y + 116, w - 48, 68, DISPLAY)
  })

  return finishCard(card)
}

/** Draws centred text, smaller if it wouldn't fit in `max`. */
function fit(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, size: number, family: string) {
  ctx.font = `800 ${size}px ${family}`
  const width = ctx.measureText(text).width
  if (width > max) ctx.font = `800 ${Math.floor((size * max) / width)}px ${family}`
  ctx.fillText(text, x, y)
}
