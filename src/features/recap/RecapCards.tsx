import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarCheck, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { loadRecapData } from '../../db/recap'
import type { ISODate } from '../../db/types'
import { weekRecap } from '../../lib/calc/recap'
import { addDays, toISODate } from '../../lib/date'
import { formatWeekRange } from '../../lib/format'
import { recapLine } from './text'

/** Today, on Mondays only: last week in one line, opening its recap. */
export function MondayRecapCard({ now }: { now: Date }) {
  return now.getDay() === 1 ? <LastWeek monday={addDays(toISODate(now), -7)} /> : null
}

function LastWeek({ monday }: { monday: ISODate }) {
  const recap = useLiveQuery(async () => {
    const data = await loadRecapData()
    return data && weekRecap(data, monday)
  }, [monday])
  if (!recap?.hasActivity) return null
  return (
    <Link to={`/progress/recap?week=${monday}`} className="flex items-center gap-3 rounded-card border border-accent/40 bg-accent/10 p-4 active:bg-accent/15">
      <CalendarCheck size={24} className="shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="eyebrow">Your week · {formatWeekRange(monday)}</p>
        <p className="num mt-0.5 text-[15px] font-bold">{recapLine(recap)}</p>
      </div>
      <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
    </Link>
  )
}

/** Progress tab: opens the weekly recap. */
export function RecapLinkCard() {
  return (
    <Link to="/progress/recap" className="card flex items-center gap-3 p-4 active:bg-surface-2">
      <div className="min-w-0 flex-1">
        <p className="h-display text-[22px]">Weekly recap</p>
        <p className="text-[13px] font-semibold text-muted">Your week, Monday to Sunday</p>
      </div>
      <CalendarCheck size={24} className="shrink-0 text-accent" aria-hidden="true" />
      <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
    </Link>
  )
}
