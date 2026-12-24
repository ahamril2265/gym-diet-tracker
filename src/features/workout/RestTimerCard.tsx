import { X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { useNow } from '../../hooks/useNow'
import { formatClock } from '../../lib/format'
import { remainingMs, restTimer } from '../../lib/restTimer'
import { isNativeApp } from '../../native/platform'

const subscribe = (fn: () => void) => restTimer.subscribe(fn)

/** Big countdown with −15 / +15, shown while resting between sets of this workout. */
export function RestTimerCard({ workoutId }: { workoutId: string }) {
  const state = useSyncExternalStore(subscribe, restTimer.get)
  const visible = state !== null && state.workoutId === workoutId
  const now = useNow(1000, visible && !state?.done, (state?.endAt ?? 0) + 500)
  if (!visible) return null

  const left = remainingMs(state, now)
  const gone = state.done ? 1 : Math.max(0, 1 - left / state.totalMs)

  return (
    <section
      aria-label="Rest timer"
      className="enter sticky top-[calc(var(--safe-area-inset-top,env(safe-area-inset-top))+60px)] z-20 rounded-card border-2 border-accent bg-surface p-4 shadow-lg shadow-black/40"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className={cx('text-[12px] font-extrabold uppercase tracking-[0.12em]', state.done ? 'text-flame' : 'text-muted')}>
            {state.done ? 'Rest over — go!' : 'Rest'}
          </p>
          <p className="h-display num text-[56px] leading-none" role="timer" aria-live="off">
            {formatClock(left)}
          </p>
        </div>
        {!state.done && (
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="15 seconds less rest"
              onClick={() => restTimer.adjust(-15)}
              className="num h-12 min-w-[56px] rounded-btn border border-border bg-surface-2 px-3 text-[16px] font-extrabold active:bg-border"
            >
              −15
            </button>
            <button
              type="button"
              aria-label="15 seconds more rest"
              onClick={() => restTimer.adjust(15)}
              className="num h-12 min-w-[56px] rounded-btn border border-border bg-surface-2 px-3 text-[16px] font-extrabold active:bg-border"
            >
              +15
            </button>
          </div>
        )}
        <IconButton label={state.done ? 'Dismiss' : 'Skip rest'} variant="ghost" onClick={() => restTimer.stop()}>
          <X size={20} aria-hidden="true" />
        </IconButton>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
        {/* Moves all the time while resting: transform only, to go easy on the battery. */}
        <div className="h-full rounded-full bg-accent transition-transform duration-1000 ease-linear" style={{ transform: `translateX(-${gone * 100}%)` }} />
      </div>
      {/* Announce only the end, not every second. */}
      <p className="sr-only" aria-live="assertive">
        {state.done ? 'Rest over' : ''}
      </p>
      {!state.done && isNativeApp() && <ExactAlarmHint />}
    </section>
  )
}

/**
 * Android app: without the "Alarms & reminders" permission (off by default since Android 14) the rest-over
 * alert can arrive a minute late when the phone is locked. Offer the one-tap fix right where it matters.
 */
function ExactAlarmHint() {
  const [granted, setGranted] = useState(true)
  useEffect(() => {
    const check = () =>
      void import('../../native/workoutClockPlugin').then(async ({ WorkoutClock }) => setGranted((await WorkoutClock.exactAlarmStatus()).granted))
    check()
    const onVis = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  if (granted) return null
  return (
    <div className="mt-3 flex items-center justify-between gap-3 border-t border-divider pt-3">
      <p className="text-[12px] font-semibold text-muted">With the phone locked, the rest-over alert may be up to a minute late.</p>
      <button
        type="button"
        onClick={() => void import('../../native/workoutClockPlugin').then(({ WorkoutClock }) => WorkoutClock.openExactAlarmSettings())}
        className="h-11 shrink-0 rounded-btn border border-border bg-surface-2 px-3 text-[13px] font-bold active:bg-border"
      >
        Allow on-time alerts
      </button>
    </div>
  )
}
