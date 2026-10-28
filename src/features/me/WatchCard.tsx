import { HeartPulse, Settings2, Watch } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { updateSettings } from '../../db/actions'
import type { TodayPreview, TypeCheck, WatchStatus } from '../../native/health'

const loadHealth = () => import('../../native/health')

const time = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
const when = (d: Date) => d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

/**
 * Android app: link Health Connect so data from your watch's app (e.g. K-WATCH) can be used. Read-only, on the
 * phone; nothing is uploaded. Shows today's numbers once linked, to confirm the watch's data comes through.
 */
export function WatchCard({ linked }: { linked: boolean }) {
  const [status, setStatus] = useState<WatchStatus | null>(null)
  const [preview, setPreview] = useState<TodayPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checks, setChecks] = useState<TypeCheck[] | 'busy' | null>(null)

  const refresh = useCallback(async () => {
    const h = await loadHealth()
    const s = await h.watchStatus()
    setStatus(s)
    setPreview(linked && s.granted.length ? await h.todayPreview() : null)
  }, [linked])

  // Re-check when coming back from Health Connect's own screens (access can change there).
  useEffect(() => {
    void refresh()
    const onVis = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [refresh])

  const link = async () => {
    setBusy(true)
    setError(null)
    try {
      const s = await (await loadHealth()).linkWatch()
      setStatus(s)
      if (s.granted.length) await updateSettings({ watchLinked: true })
      else setError('No access was allowed. Tap Link again and turn on the data types you want.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const granted = status?.granted ?? []

  return (
    <section id="watch" className="card flex flex-col gap-4 p-5" aria-labelledby="watch-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="watch-h" className="h-display text-[24px]">
          Watch &amp; health data
        </h2>
        {linked && granted.length > 0 ? <Chip tone="accent">Linked</Chip> : <Chip>Not linked</Chip>}
      </div>

      <p className="text-[14px] text-muted">
        Use data from your watch (K-WATCH, Samsung Health and others) through Android’s Health Connect: heart rate on your
        workouts, steps and calories burned, sleep and trends. Read only, and it never leaves your phone.
      </p>

      {status && !status.available && (
        <p className="text-[13px] font-semibold text-danger">
          Health Connect isn’t available on this phone{status.reason ? ` (${status.reason})` : ''}. It’s built into Android 14
          and later; on older versions install “Health Connect” from the Play Store.
        </p>
      )}

      {status?.available && (!linked || granted.length === 0) && (
        <Button className="self-start" icon={<Watch size={18} aria-hidden="true" />} disabled={busy} onClick={() => void link()}>
          {busy ? 'Opening Health Connect…' : 'Link Health Connect'}
        </Button>
      )}

      {linked && granted.length > 0 && (
        <>
          <div className="flex flex-wrap gap-1.5" aria-label="Data the app can read">
            {granted.map((t) => (
              <Chip key={t} className="h-7 px-2.5 text-[11px]">
                {WATCH_LABELS[t] ?? t}
              </Chip>
            ))}
            {status?.history && <Chip className="h-7 px-2.5 text-[11px]">Older history</Chip>}
          </div>

          <div className="rounded-btn-sm border border-border bg-surface-2 p-3 text-[14px]">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">Today from Health Connect</p>
            {preview ? (
              <ul className="mt-1.5 flex flex-col gap-1">
                <li>
                  Steps: <strong className="num">{preview.steps?.toLocaleString('en-IN') ?? 'no data'}</strong>
                </li>
                <li>
                  Active calories: <strong className="num">{preview.activeKcal != null ? `${preview.activeKcal.toLocaleString('en-IN')} kcal` : 'no data'}</strong>
                </li>
                <li>
                  <HeartPulse size={15} className="mr-1 inline align-[-2px] text-flame" aria-hidden="true" />
                  Last heart rate:{' '}
                  <strong className="num">
                    {preview.lastHeartRate ? `${preview.lastHeartRate.bpm} bpm at ${time(preview.lastHeartRate.at)}` : 'none in the last 24 h'}
                  </strong>
                  {preview.lastHeartRate?.source && <span className="text-muted"> · from {sourceLabel(preview.lastHeartRate.source)}</span>}
                </li>
              </ul>
            ) : (
              <p className="mt-1 text-muted">Reading…</p>
            )}
            <p className="mt-2 text-[12px] text-faint">If something says “no data”, open K-WATCH and sync your watch first.</p>
          </div>

          <div className="flex flex-col gap-2">
            <Button
              size="sm"
              variant="surface"
              className="self-start"
              disabled={checks === 'busy'}
              onClick={() => {
                setChecks('busy')
                void loadHealth()
                  .then((h) => h.checkSources())
                  .then(setChecks)
              }}
            >
              {checks === 'busy' ? 'Checking…' : 'Check what your watch shares'}
            </Button>
            {Array.isArray(checks) && (
              <ul className="flex min-w-0 flex-col gap-1.5 text-[13px] [overflow-wrap:anywhere]" aria-label="Health Connect data in the last 7 days">
                <li className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-muted">In Health Connect, last 7 days</li>
                {checks.map((c) => (
                  <li key={c.dataType}>
                    <strong>{WATCH_LABELS[c.dataType] ?? c.dataType}:</strong>{' '}
                    {c.error ? (
                      <span className="text-danger">couldn’t read ({c.error})</span>
                    ) : c.count === 0 ? (
                      <span className="text-muted">nothing</span>
                    ) : (
                      <span className="text-muted">
                        <span className="num">{c.count.toLocaleString('en-IN')}</span> {c.count === 1 ? 'entry' : 'entries'}
                        {c.newest && <>, newest {when(c.newest)}</>} · {c.sources.map(sourceLabel).join(', ')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="surface" icon={<Settings2 size={16} aria-hidden="true" />} onClick={() => void loadHealth().then((h) => h.openHealthConnect())}>
              Manage in Health Connect
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void updateSettings({ watchLinked: false })}>
              Unlink
            </Button>
          </div>
          <p className="text-[12px] text-faint">Unlink stops the app reading watch data. To remove its access completely, use Manage in Health Connect.</p>
        </>
      )}

      {error && (
        <p role="alert" className="text-[13px] font-semibold text-danger">
          {error}
        </p>
      )}
    </section>
  )
}

/** Readable names for apps that commonly write to Health Connect (it reports package ids). */
const SOURCES: Record<string, string> = {
  'com.yc.kospetfit': 'K-WATCH',
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.google.android.apps.healthdata': 'Health Connect',
}
/** Android 14+ counts steps with the phone's own sensors and reports it as com.android.healthconnect.phone.<hash>. */
const sourceLabel = (id: string) => SOURCES[id] ?? (id.startsWith('com.android.healthconnect.phone') ? 'this phone' : id)

/** Kept here (not imported from native/health) so the web build never loads the plugin. */
const WATCH_LABELS: Record<string, string> = {
  steps: 'Steps',
  calories: 'Active calories',
  totalCalories: 'Total calories',
  heartRate: 'Heart rate',
  restingHeartRate: 'Resting heart rate',
  sleep: 'Sleep',
}
