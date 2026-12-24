import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, Share2, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { ScreenSkeleton } from '../../components/Skeleton'
import { StatTile } from '../../components/StatTile'
import { Switch } from '../../components/Switch'
import { loadRecapData } from '../../db/recap'
import type { WeightUnit } from '../../db/types'
import { useProfile, useSettings } from '../../hooks/useAppData'
import { weekStart } from '../../lib/calc/progress'
import { defaultRecapWeek, recapWeeks, weekRecap, type RecapData, type WeekRecap } from '../../lib/calc/recap'
import { addDays, fromISODate } from '../../lib/date'
import { formatSet, formatShortDate, formatVolume, formatWeekRange } from '../../lib/format'
import { round, weightFromKg } from '../../lib/units'
import { MePage } from '../me/MePage'
import { signedWeight } from './text'

/** One week, Monday to Sunday, with arrows to earlier ones and a picture to share. */
export default function RecapScreen() {
  const [params, setParams] = useSearchParams()
  const data = useLiveQuery(() => loadRecapData())
  const settings = useSettings()
  const asked = params.get('week')

  const view = useMemo(() => {
    if (!data) return null
    const { first, current } = recapWeeks(data)
    const wanted = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? weekStart(asked) : defaultRecapWeek(data)
    const week = wanted < first ? first : wanted > current ? current : wanted
    return { first, current, recap: weekRecap(data, week) }
  }, [data, asked])

  if (!data || !view || !settings) return <ScreenSkeleton />
  const { recap: r, first, current } = view
  const unit = settings.weightUnit
  const go = (days: number) => setParams({ week: addDays(r.from, days) }, { replace: true })

  return (
    <MePage title="Weekly recap" eyebrow="Progress" home="/progress">
      <div className="flex items-center justify-between gap-2">
        <IconButton label="Week before" disabled={r.from <= first} onClick={() => go(-7)}>
          <ChevronLeft size={20} aria-hidden="true" />
        </IconButton>
        <div className="min-w-0 text-center" aria-live="polite">
          <h2 className="h-display num text-[26px]">{formatWeekRange(r.from)}</h2>
          <p className="text-[13px] font-semibold text-muted">
            {r.from === current ? 'This week so far' : r.from === addDays(current, -7) ? 'Last week' : r.from.slice(0, 4)}
          </p>
        </div>
        <IconButton label="Week after" disabled={r.from >= current} onClick={() => go(7)}>
          <ChevronRight size={20} aria-hidden="true" />
        </IconButton>
      </div>

      {r.hasActivity ? (
        <>
          <Days r={r} />
          <Tiles r={r} data={data} unit={unit} />
          <Records r={r} data={data} unit={unit} />
          <ShareWeek key={r.from} r={r} data={data} unit={unit} />
        </>
      ) : (
        <p className="card p-5 text-[15px] text-muted">
          Nothing logged {r.from === current ? 'yet this week' : 'this week'}. Workouts, cardio, food and weigh-ins show up here.
        </p>
      )}
    </MePage>
  )
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function Days({ r }: { r: WeekRecap }) {
  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Workouts">
      <ul className="grid grid-cols-7 gap-1">
        {r.trained.map((on, i) => (
          <li key={i} className="flex justify-center">
            <span
              className={cx(
                'flex h-10 w-10 items-center justify-center rounded-full text-[14px] font-extrabold',
                on ? 'bg-accent text-on-accent' : 'bg-surface-2 text-faint',
              )}
            >
              <span aria-hidden="true">{DAY_NAMES[i]![0]}</span>
              <span className="sr-only">
                {DAY_NAMES[i]}: {on ? 'trained' : 'no workout'}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {r.workouts.length > 0 && (
        <ul className="divide-y divide-divider">
          {r.workouts.map((w) => (
            <li key={w.id}>
              <Link to={`/workout/${w.id}`} className="flex min-h-[44px] items-center gap-3 active:bg-surface-2">
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{w.name}</span>
                <span className="num shrink-0 text-[13px] font-semibold text-muted">{formatShortDate(fromISODate(w.date))}</span>
                <ChevronRight size={16} className="shrink-0 text-faint" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Tiles({ r, data, unit }: { r: WeekRecap; data: RecapData; unit: WeightUnit }) {
  const more = r.workoutsBefore === null ? 0 : r.workouts.length - r.workoutsBefore
  const pct = r.volumeChange === null ? null : Math.round(r.volumeChange)
  return (
    <div className="grid grid-cols-2 gap-2">
      <StatTile
        label="Workouts"
        value={r.workouts.length}
        delta={more ? { value: more, text: `${Math.abs(more)} ${more > 0 ? 'more' : 'fewer'} than the week before` } : null}
        hint={r.inProgress ? 'so far' : r.workoutsBefore === null ? 'your first week' : 'same as the week before'}
      />
      <StatTile
        label="Volume"
        value={formatVolume(r.volumeKg, unit)}
        delta={pct ? { value: pct, text: `${Math.abs(pct)}% ${pct > 0 ? 'more' : 'less'} than the week before` } : null}
        hint={r.inProgress ? 'so far' : pct === 0 ? 'same as the week before' : 'nothing to compare yet'}
      />
      <StatTile
        label="Records"
        value={r.prCount}
        hint={r.prCount ? `in ${r.records.length} ${r.records.length === 1 ? 'exercise' : 'exercises'}` : 'none this week'}
      />
      <StatTile label="Streak" value={`${r.streak} ${r.streak === 1 ? 'day' : 'days'}`} hint={r.inProgress ? 'today' : 'at the end of the week'} />
      <StatTile
        label="Protein days"
        value={r.foodDays ? `${r.proteinDays} / 7` : '—'}
        hint={r.foodDays ? `${data.proteinTarget} g or more · food logged on ${r.foodDays}` : 'no food logged'}
      />
      <StatTile
        label="Weight trend"
        value={r.weight ? `${round(weightFromKg(r.weight.kg, unit), 1)} ${unit}` : '—'}
        hint={!r.weight ? 'no weigh-ins' : r.weight.change === null ? '7-day average' : `${signedWeight(r.weight.change, unit)} since the week before`}
      />
      <Link to="/progress/cardio" className="col-span-2 block active:opacity-80">
        <StatTile label="Cardio" value={`${r.cardioMinutes} / ${data.cardioGoal} min`} hint="hard minutes count double" />
      </Link>
    </div>
  )
}

function Records({ r, data, unit }: { r: WeekRecap; data: RecapData; unit: WeightUnit }) {
  if (!r.records.length) return null
  return (
    <section className="card p-4" aria-labelledby="recap-records">
      <h2 id="recap-records" className="h-display flex items-center gap-2 text-[22px]">
        <Trophy size={18} className="text-flame" aria-hidden="true" /> Best records
      </h2>
      <ul className="mt-2 divide-y divide-divider">
        {r.records.map((p) => (
          <li key={p.exerciseId} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 truncate text-[15px] font-bold">{data.exercises.get(p.exerciseId)?.name ?? 'Exercise'}</span>
            <span className="num shrink-0 text-[15px] font-extrabold">{formatSet(p.kg, p.reps, unit)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ShareWeek({ r, data, unit }: { r: WeekRecap; data: RecapData; unit: WeightUnit }) {
  const profile = useProfile()
  // Off every time the screen opens, so body weight never goes out by accident.
  const [includeWeight, setIncludeWeight] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const share = async () => {
    setBusy(true)
    setNote(null)
    try {
      const [{ renderRecapCard }, { shareImage }] = await Promise.all([import('./recapCard'), import('../../native/shareImage')])
      const png = await renderRecapCard(r, data.exercises, { name: profile?.name ?? '', unit, includeWeight })
      const result = await shareImage(png, `week-${r.from}.png`, `My training week, ${formatWeekRange(r.from)} 💪`, 'Share your week')
      if (result === 'downloaded') setNote('Saved the picture to your downloads.')
    } catch (e) {
      setNote(`Couldn’t share: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-2" aria-label="Share">
      {r.weight && (
        <div className="card flex items-center justify-between gap-3 py-2 pl-4 pr-2">
          <span className="min-w-0">
            <span className="block text-[15px] font-bold">Body weight in the picture</span>
            <span className="block text-[13px] text-muted">{includeWeight ? 'Anyone you share it with sees it.' : 'Left out.'}</span>
          </span>
          <Switch label="Body weight in the picture" checked={includeWeight} onChange={setIncludeWeight} />
        </div>
      )}
      <Button block disabled={busy} icon={<Share2 size={18} aria-hidden="true" />} onClick={() => void share()}>
        {busy ? 'Making picture…' : 'Share as a picture'}
      </Button>
      {note && (
        <p role="status" className="text-[13px] text-muted">
          {note}
        </p>
      )}
    </section>
  )
}
