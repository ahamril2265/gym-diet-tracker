import type { SoundChoice, SoundSettings } from '../db/types'
import { isNativeApp } from '../native/platform'
import { playTone, stopTone } from './feedback'
import { isToneId, TONES } from './tones'

/*
 * Which sound plays for what. With the app open, sounds play from here; with it closed, Android rings them through
 * the notification (src/native/sounds.ts passes the choices on).
 */

export const DEFAULT_SOUNDS: SoundSettings = {
  rest: { id: 'beeps' },
  restVolume: 0.5,
  restVibrate: true,
  // Reminders keep sounding like any other notification until changed.
  reminder: { id: 'default' },
}

/** Name shown for a choice. */
export function soundLabel(c: SoundChoice): string {
  if (c.id === 'silent') return 'Silent'
  if (c.id === 'default') return 'Phone’s default sound'
  if (c.id === 'phone') return c.name ?? 'Phone sound'
  return TONES.find((t) => t.id === c.id)?.label ?? 'Beeps'
}

/** Plays a choice once, stopping whatever is still playing. `volume` is 0–1. */
export async function playSound(c: SoundChoice, volume: number): Promise<void> {
  stopSound()
  if (c.id === 'silent') return
  if (isToneId(c.id)) return playTone(c.id, volume)
  if (!isNativeApp()) return playTone('beeps', volume) // phone sounds only exist in the Android app
  const { playPhoneSound } = await import('../native/sounds')
  await playPhoneSound(c, volume)
}

export function stopSound(): void {
  stopTone()
  if (isNativeApp()) void import('../native/sounds').then((m) => m.stopPhoneSound())
}
