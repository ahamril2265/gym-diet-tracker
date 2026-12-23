import { registerPlugin } from '@capacitor/core'
import { liveQuery } from 'dexie'
import { db } from '../db/db'
import type { SoundChoice, SoundSettings } from '../db/types'
import { DEFAULT_SOUNDS } from '../lib/sounds'

/** android/app/src/main/java/com/gymdiettracker/app/SoundsPlugin.java */
const Sounds = registerPlugin<{
  apply(o: { rest: string; restUri?: string; restVibrate: boolean; reminder: string; reminderUri?: string }): Promise<{ reminderChannel: string }>
  play(o: { id: string; uri?: string; volume: number }): Promise<void>
  stop(): Promise<void>
  pick(o: { kind: 'notification' | 'ringtone'; current?: string }): Promise<{ uri?: string; name?: string }>
}>('Sounds')

let applied: { key: string; channel: Promise<string> } | null = null

/** Hands the choices to Android (notification sounds). Returns the notification channel reminders should use. */
function apply(s: SoundSettings): Promise<string> {
  const o = { rest: s.rest.id, restUri: s.rest.uri, restVibrate: s.restVibrate, reminder: s.reminder.id, reminderUri: s.reminder.uri }
  const key = JSON.stringify(o)
  if (applied?.key === key) return applied.channel
  const channel = Sounds.apply(o).then((r) => r.reminderChannel)
  applied = { key, channel }
  channel.catch(() => (applied = null)) // retry next time
  return channel
}

const current = async () => (await db.settings.get('app'))?.sounds ?? DEFAULT_SOUNDS

export const reminderChannel = async () => apply(await current())

/** Keeps Android's copy in step with the settings (also after a restore or "Delete all my data"). */
export function syncSounds() {
  liveQuery(current).subscribe({
    next: (s) => void apply(s).catch((e) => console.warn('Applying sounds failed', e)),
    error: () => {},
  })
}

export const playPhoneSound = (c: SoundChoice, volume: number) => Sounds.play({ id: c.id, uri: c.uri, volume })
export const stopPhoneSound = () => Sounds.stop().catch(() => {})

/** Opens Android's own sound picker. `null` when cancelled; throws when that sound can't be used. */
export async function pickPhoneSound(kind: 'notification' | 'ringtone', selected: SoundChoice): Promise<SoundChoice | null> {
  const r = await Sounds.pick({ kind, current: selected.uri })
  return r.uri ? { id: 'phone', uri: r.uri, name: r.name || 'Phone sound' } : null
}
