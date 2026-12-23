import { Check, Music, Play, Volume2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button, IconButton } from '../../../components/Button'
import { cx } from '../../../components/cx'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { Switch } from '../../../components/Switch'
import { updateSettings } from '../../../db/actions'
import { db } from '../../../db/db'
import type { SoundChoice, SoundSettings } from '../../../db/types'
import { useSettings } from '../../../hooks/useAppData'
import { unlockAudio, vibrate } from '../../../lib/feedback'
import { playSound, soundLabel, stopSound } from '../../../lib/sounds'
import { REST_VIBRATION } from '../../../lib/restAlarm'
import { TONES } from '../../../lib/tones'
import { isNativeApp } from '../../../native/platform'
import { MePage } from '../MePage'

/** Reminders ring at the phone's notification volume; this is only for listening here. */
const PREVIEW_VOLUME = 0.5

export default function SoundsPage() {
  const settings = useSettings()
  useEffect(() => stopSound, [])
  if (!settings) return <ScreenSkeleton />

  const sounds = settings.sounds
  // From the stored value, so a volume saved a moment later can't undo another change.
  const save = async (patch: Partial<SoundSettings>) => {
    const latest = (await db.settings.get('app'))?.sounds ?? sounds
    await updateSettings({ sounds: { ...latest, ...patch } })
  }

  return (
    <MePage title="Sounds">
      <section className="card flex flex-col gap-4 p-5" aria-labelledby="rest-h">
        <div>
          <h2 id="rest-h" className="h-display text-[24px]">
            Rest timer
          </h2>
          <p className="mt-1 text-[13px] text-muted">Plays when your rest between sets is over.</p>
        </div>
        <SoundPicker labelledBy="rest-h" value={sounds.rest} volume={sounds.restVolume} onChange={(rest) => void save({ rest })} />
        {sounds.rest.id !== 'silent' && <VolumeSlider value={sounds.restVolume} sound={sounds.rest} onChange={(restVolume) => void save({ restVolume })} />}
        <div className="flex items-center justify-between gap-3 border-t border-divider pt-3">
          <span className="text-[15px] font-bold">Vibrate</span>
          <Switch
            checked={sounds.restVibrate}
            label="Vibrate when rest is over"
            onChange={(restVibrate) => {
              if (restVibrate) vibrate(REST_VIBRATION)
              void save({ restVibrate })
            }}
          />
        </div>
      </section>

      {isNativeApp() && (
        <section className="card flex flex-col gap-4 p-5" aria-labelledby="remind-h">
          <div>
            <h2 id="remind-h" className="h-display text-[24px]">
              Reminders
            </h2>
            <p className="mt-1 text-[13px] text-muted">Workout, weigh-in and water reminders.</p>
          </div>
          <SoundPicker labelledBy="remind-h" value={sounds.reminder} volume={PREVIEW_VOLUME} onChange={(reminder) => void save({ reminder })} />
        </section>
      )}
    </MePage>
  )
}

function SoundPicker({
  labelledBy,
  value,
  volume,
  onChange,
}: {
  labelledBy: string
  value: SoundChoice
  volume: number
  onChange: (c: SoundChoice) => void
}) {
  const native = isNativeApp()
  const [error, setError] = useState<string | null>(null)

  const play = (c: SoundChoice) => {
    unlockAudio()
    void playSound(c, volume).catch(() => setError('Couldn’t play that sound.'))
  }
  const choose = (c: SoundChoice) => {
    setError(null)
    onChange(c)
    play(c)
  }
  const pick = async (kind: 'notification' | 'ringtone') => {
    setError(null)
    stopSound()
    try {
      const { pickPhoneSound } = await import('../../../native/sounds')
      const c = await pickPhoneSound(kind, value)
      if (c) choose(c)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const rows: { choice: SoundChoice; desc?: string }[] = [
    ...TONES.map((t) => ({ choice: { id: t.id }, desc: t.desc })),
    ...(native ? [{ choice: { id: 'default' as const }, desc: 'Same as other notifications' }] : []),
    ...(value.id === 'phone' ? [{ choice: value, desc: 'From your phone' }] : []),
    { choice: { id: 'silent' } },
  ]

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-col divide-y divide-divider">
        {rows.map(({ choice, desc }) => {
          const on = choice.id === value.id
          const label = soundLabel(choice)
          return (
            <div key={choice.id} className="flex items-center gap-2 py-1">
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose(choice)}
                className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-btn-sm px-1 text-left active:bg-surface-2"
              >
                <span
                  className={cx('flex size-6 shrink-0 items-center justify-center rounded-full border', on ? 'border-accent bg-accent text-on-accent' : 'border-border')}
                  aria-hidden="true"
                >
                  {on && <Check size={14} strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-bold">{label}</span>
                  {desc && <span className="block text-[12px] font-semibold text-faint">{desc}</span>}
                </span>
              </button>
              {choice.id !== 'silent' && (
                <IconButton label={`Play ${label}`} onClick={() => play(choice)}>
                  <Play size={18} aria-hidden="true" />
                </IconButton>
              )}
            </div>
          )
        })}
      </div>
      {native && (
        <div className="flex flex-col gap-2">
          <Button block variant="surface" icon={<Music size={18} aria-hidden="true" />} onClick={() => void pick('notification')}>
            Pick a phone notification sound
          </Button>
          <Button block variant="surface" icon={<Music size={18} aria-hidden="true" />} onClick={() => void pick('ringtone')}>
            Pick a phone ringtone
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-[13px] font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function VolumeSlider({ value, sound, onChange }: { value: number; sound: SoundChoice; onChange: (v: number) => void }) {
  const id = useId()
  const [percent, setPercent] = useState(Math.round(value * 100))
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const pending = useRef<(() => void) | null>(null)

  // Leaving the page right after a drag still saves it.
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      pending.current?.()
    },
    [],
  )

  const change = (p: number) => {
    setPercent(p)
    clearTimeout(timer.current)
    pending.current = () => onChange(p / 100)
    // Save and play once the slider rests, not on every step.
    timer.current = setTimeout(() => {
      pending.current?.()
      pending.current = null
      unlockAudio()
      void playSound(sound, p / 100).catch(() => {})
    }, 250)
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex items-center justify-between text-[15px] font-bold">
        <span className="flex items-center gap-2">
          <Volume2 size={18} className="text-muted" aria-hidden="true" /> Volume in the app
        </span>
        <span className="num text-[14px] text-muted">{percent}%</span>
      </label>
      <input
        id={id}
        type="range"
        min={10}
        max={100}
        step={5}
        value={percent}
        onChange={(e) => change(Number(e.target.value))}
        className="h-11 w-full accent-accent"
      />
      {isNativeApp() && <p className="text-[12px] text-faint">With the app closed, your phone’s notification volume applies.</p>}
    </div>
  )
}
