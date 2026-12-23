import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, TrendingUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Button } from '../../components/Button'
import { Switch } from '../../components/Switch'
import { updateSettings } from '../../db/actions'
import { acceptSuggestion, declineSuggestion, loadTargetCheck } from '../../db/adaptive'
import type { Settings, WeightUnit } from '../../db/types'
import { NEED, type TargetCheck } from '../../lib/calc/adaptive'
import { fromISODate } from '../../lib/date'
import { round, weightFromKg } from '../../lib/units'
import { CompareRow } from './CompareRow'

const n = (v: number) => Math.round(v).toLocaleString('en-IN')
const signed = (v: number) => `${v > 0 ? '+' : '−'}${n(Math.abs(v))}`

/** Today: shown only when there's a suggestion to look at. */
export function TargetSuggestionLink() {
  const check = useLiveQuery(() => loadTargetCheck())
  if (check?.status !== 'suggest' || !check.next) return null
  return (
    <Link to="/me/targets#check" className="flex items-center gap-3 rounded-card border border-accent/40 bg-accent/10 p-4 active:bg-accent/15">
      <TrendingUp size={24} className="shrink-0 text-accent" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="eyebrow">New targets suggested</p>
        <p className="num mt-0.5 text-[15px] font-bold">
          {n(check.next.kcal)} kcal ({signed(check.next.kcal - check.current.kcal)}), from your food and weight
        </p>
      </div>
      <ChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
    </Link>
  )
}

/** Me → Targets: what the last weeks say you burn, and the weekly suggestion. */
export function TargetCheckCard({ settings }: { settings: Settings }) {
  const check = useLiveQuery(() => loadTargetCheck())
  const { enabled } = settings.targetCheck
  const ref = useRef<HTMLElement>(null)
  const { hash } = useLocation()
  const ready = check !== undefined
  // Opened from the card on Today: straight to the suggestion.
  useEffect(() => {
    if (ready && hash === '#check') ref.current?.scrollIntoView({ block: 'start' })
  }, [ready, hash])

  return (
    <section ref={ref} id="check" className="card flex scroll-mt-4 flex-col gap-3 p-5" aria-labelledby="check-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="check-h" className="h-display text-[24px]">
          What you really burn
        </h2>
        <Switch checked={enabled} label="Suggest new targets" onChange={(on) => void updateSettings({ targetCheck: { ...settings.targetCheck, enabled: on } })} />
      </div>
      {!enabled && <p className="text-[14px] text-muted">Off. Switch it on to get target suggestions from your own food log and weight trend.</p>}
      {enabled && check && <Result check={check} unit={settings.weightUnit} />}
    </section>
  )
}

function Result({ check, unit }: { check: TargetCheck; unit: WeightUnit }) {
  const [saving, setSaving] = useState(false)
  if (check.status === 'collecting') return <Progress check={check} />
  if (check.burn === null) return <p className="text-[14px] text-muted">{PROBLEM[check.status as keyof typeof PROBLEM]}</p>

  const run = (action: () => Promise<void>) => {
    setSaving(true)
    void action().finally(() => setSaving(false))
  }
  const { next, current } = check
  return (
    <>
      <p className="flex items-baseline gap-2">
        <span className="h-display num text-[40px] leading-none">{n(check.burn)}</span>
        <span className="text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted">kcal / day</span>
      </p>
      <p className="num text-[14px] text-muted">
        Over the last 4 weeks you ate about {n(check.avgEaten!)} kcal a day and your weight {weightText(check.kgPerWeek!, unit)}. The formula’s guess
        was {n(check.formula)}.
      </p>
      {check.skipped > 0 && (
        <p className="text-[13px] text-faint">
          Left out {check.skipped} {check.skipped === 1 ? 'day that looks' : 'days that look'} half-logged.
        </p>
      )}

      {next ? (
        <div className="flex flex-col gap-3 rounded-btn border border-accent/40 bg-accent/10 p-3">
          <p className="text-[14px] font-bold">
            {check.gap === 0 ? 'Eating what you burn' : `Staying ${n(Math.abs(check.gap))} kcal ${check.gap < 0 ? 'under' : 'over'} what you burn`} means about {n(check.burn + check.gap)} kcal.
            {Math.abs(check.burn + check.gap - next.kcal) >= 20 && ' This is one step towards it:'}
          </p>
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-[0.08em] text-muted">
                <th scope="col" className="py-1 text-left font-extrabold">
                  Daily
                </th>
                <th scope="col" className="py-1 text-right font-extrabold">
                  Now
                </th>
                <th scope="col" className="py-1 text-right font-extrabold">
                  New
                </th>
              </tr>
            </thead>
            <tbody className="num">
              <CompareRow label="Calories" now={`${n(current.kcal)} kcal`} next={`${n(next.kcal)} kcal`} diff={next.kcal - current.kcal} unit="kcal" />
              {(['protein', 'carbs', 'fat'] as const).map((k) => (
                <CompareRow key={k} label={LABEL[k]} now={`${current[k]} g`} next={`${next[k]} g`} diff={next[k] - current[k]} unit="g" />
              ))}
            </tbody>
          </table>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="surface" disabled={saving} onClick={() => run(() => declineSuggestion())}>
              Not now
            </Button>
            <Button disabled={saving} onClick={() => run(() => acceptSuggestion(check))}>
              Use these
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-[14px] font-bold">
          {check.status === 'on-track' && 'Your targets fit. Nothing to change this week.'}
          {check.status === 'at-minimum' && 'The app won’t suggest eating less than you do now. If you want to, talk to a doctor or dietitian first.'}
          {check.status === 'waiting' &&
            `Next check: ${fromISODate(check.nextOn!).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, a week after your last change or answer.`}
        </p>
      )}
      <p className="text-[12px] text-faint">
        An estimate, not medical advice. The jumpier your weight readings, the more it leans on the formula. Calories move by 150 a week at most, and only
        when you say so.
      </p>
    </>
  )
}

const LABEL = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' } as const

const PROBLEM = {
  stale: 'Your last weigh-in is more than 10 days old. Log your weight to get a new check.',
  unclear: 'Your weight readings are too few or too far apart to tell yet. Weighing in 3 or more mornings a week helps most.',
  'too-low': 'Your food log looks too low for how your weight is moving, so some meals are probably missing. Log everything for a week or two and this will sort itself out.',
  'too-high': 'Your food log looks too high for how your weight is moving. Check for meals logged twice or portions that are too big.',
} as const

function weightText(kgPerWeek: number, unit: WeightUnit) {
  const v = round(weightFromKg(Math.abs(kgPerWeek), unit), 1)
  return v === 0 ? 'held steady' : `went ${kgPerWeek > 0 ? 'up' : 'down'} ${v} ${unit} a week`
}

function Progress({ check: { have, skipped } }: { check: TargetCheck }) {
  const rows = [
    { label: 'Days covered', have: have.days, need: NEED.days },
    { label: 'Days with all food logged', have: have.foodDays, need: NEED.foodDays },
    { label: 'Weigh-ins', have: have.weighIns, need: NEED.weighIns },
  ]
  return (
    <>
      <p className="text-[14px] text-muted">
        After about three weeks of logging food and weight, the app works out how many calories you really burn and suggests new targets once a week. You decide
        whether to use them.
      </p>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.label}>
            <p className="flex justify-between text-[13px] font-bold">
              {r.label}
              <span className="num text-muted">
                {Math.min(r.have, r.need)} / {r.need}
              </span>
            </p>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (r.have / r.need) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-faint">
        Counts the last 4 weeks, up to yesterday.{skipped > 0 && ` ${skipped} half-logged ${skipped === 1 ? 'day isn’t' : 'days aren’t'} counted.`} Weighing in 3
        or more mornings a week gives better results.
      </p>
    </>
  )
}
