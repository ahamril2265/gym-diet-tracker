import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router'
import { Button } from '../../components/Button'
import { ScreenSkeleton } from '../../components/Skeleton'
import { db } from '../../db/db'
import { useSettings } from '../../hooks/useAppData'
import { fromISODate } from '../../lib/date'
import { MePage } from '../me/MePage'
import { HistoryList, historyRows, type HistoryRow } from './WorkoutHistory'

const PAGE = 40

/** Every finished workout, by month, newest first. The filter and length sit in the URL, so Back returns to the same list. */
export default function HistoryScreen() {
  const [params, setParams] = useSearchParams()
  const settings = useSettings()
  const routine = params.get('routine') ?? ''
  const limit = Math.max(PAGE, Number(params.get('show')) || 0)

  const data = useLiveQuery(async () => {
    const all = (await db.workouts.orderBy('startedAt').reverse().toArray()).filter((w) => w.endedAt !== null)
    const names = new Map<string, number>()
    for (const w of all) names.set(w.name, (names.get(w.name) ?? 0) + 1)
    const matching = names.has(routine) ? all.filter((w) => w.name === routine) : all
    const perMonth = new Map<string, number>()
    for (const w of matching) perMonth.set(w.date.slice(0, 7), (perMonth.get(w.date.slice(0, 7)) ?? 0) + 1)
    const months = new Map<string, HistoryRow[]>()
    for (const row of await historyRows(matching.slice(0, limit))) {
      const key = row.workout.date.slice(0, 7)
      months.set(key, [...(months.get(key) ?? []), row])
    }
    return { total: all.length, names: [...names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), left: matching.length - limit, perMonth, months: [...months] }
  }, [routine, limit])

  if (!data || !settings) return <ScreenSkeleton />
  const set = (next: { routine: string; show?: number }) =>
    setParams({ ...(next.routine && { routine: next.routine }), ...(next.show && { show: String(next.show) }) }, { replace: true, preventScrollReset: true })

  return (
    <MePage title="History" eyebrow="Train" home="/train">
      {data.names.length > 1 && (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-bold text-muted">Routine</span>
          <select className="input h-12" value={routine} onChange={(e) => set({ routine: e.target.value })}>
            <option value="">All routines ({data.total})</option>
            {data.names.map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
          </select>
        </label>
      )}
      {data.total === 0 && <p className="card p-5 text-[14px] text-muted">Finished workouts show up here.</p>}
      {data.months.map(([month, rows]) => {
        const n = data.perMonth.get(month) ?? rows.length
        return (
          <section key={month} aria-labelledby={`m-${month}`} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id={`m-${month}`} className="h-display text-[24px]">
                {fromISODate(`${month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </h2>
              <p className="num text-[13px] font-bold text-muted">
                {n} {n === 1 ? 'workout' : 'workouts'}
              </p>
            </div>
            <HistoryList rows={rows} unit={settings.weightUnit} />
          </section>
        )
      })}
      {data.left > 0 && (
        <Button variant="surface" block onClick={() => set({ routine, show: limit + PAGE })}>
          Show older ({data.left} more)
        </Button>
      )}
    </MePage>
  )
}
