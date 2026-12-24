import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, Trash2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { BottomSheet } from '../../components/BottomSheet'
import { Button, IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { Field } from '../../components/Field'
import { Segmented } from '../../components/Segmented'
import { Toast } from '../../components/Toast'
import { deleteCardio, saveCardio } from '../../db/cardio'
import { db } from '../../db/db'
import type { CardioLog } from '../../db/types'
import { useProfile, useSettings } from '../../hooks/useAppData'
import {
  CARDIO,
  CARDIO_KINDS,
  cardioExtras,
  cardioKcal,
  distanceFromKm,
  distanceToKm,
  distanceUnit,
  EFFORT_HINT,
  EFFORT_LABEL,
  EFFORTS,
  QUICK_MINUTES,
} from '../../lib/cardio'
import { toISODate } from '../../lib/date'
import { haptic } from '../../lib/feedback'

export interface CardioSheetProps {
  open: boolean
  onClose: () => void
  /** Change this entry instead of adding one. */
  edit?: CardioLog | null
}

/** Log a walk, a ride or any other cardio done outside a workout. */
export function CardioSheet({ open, onClose, edit = null }: CardioSheetProps) {
  const [saved, setSaved] = useState<string | null>(null)
  const dismiss = useCallback(() => setSaved(null), [])
  return (
    <>
      <BottomSheet open={open} onClose={onClose} title={edit ? 'Change cardio' : 'Log cardio'}>
        <CardioBody
          edit={edit}
          onClose={onClose}
          onSaved={(text) => {
            setSaved(text)
            onClose()
          }}
        />
      </BottomSheet>
      <Toast message={saved} onDismiss={dismiss} durationMs={2500} />
    </>
  )
}

function CardioBody({ edit, onClose, onSaved }: { edit: CardioLog | null; onClose: () => void; onSaved: (text: string) => void }) {
  const today = toISODate()
  const [picked, setPicked] = useState<CardioLog | null>(edit)
  const data = useLiveQuery(async () => {
    const last = await db.cardio.orderBy('date').reverse().limit(10).toArray()
    return { last: last.sort((a, b) => b.date.localeCompare(a.date) || (b.at ?? 0) - (a.at ?? 0))[0] ?? null, today: await db.cardio.where('date').equals(today).toArray() }
  }, [today])

  if (!data) return <div className="h-[420px]" />
  const list = data.today.filter((c) => c.id !== picked?.id).sort((a, b) => (b.at ?? 0) - (a.at ?? 0))

  return (
    <div className="flex flex-col gap-5 p-4 pb-[calc(var(--safe-area-inset-bottom,env(safe-area-inset-bottom))+20px)]">
      <CardioForm key={picked?.id ?? 'new'} entry={picked} last={data.last} onSaved={onSaved} />
      {!edit && list.length > 0 && (
        <section aria-labelledby="cardio-today">
          <h3 id="cardio-today" className="text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted">
            Today
          </h3>
          <ul className="mt-1 divide-y divide-divider">
            {list.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 text-left"
                  aria-label={`Change ${CARDIO[c.kind].label}, ${c.minutes} minutes`}
                  onClick={() => setPicked(c)}
                >
                  <span className="text-[16px] font-extrabold">{CARDIO[c.kind].label}</span>
                  <span className="num text-[13px] font-semibold text-muted">
                    {c.minutes} min · {EFFORT_LABEL[c.effort]}
                  </span>
                  <span className="ml-auto text-[13px] font-bold text-accent">Edit</span>
                </button>
                <IconButton label={`Delete ${CARDIO[c.kind].label}, ${c.minutes} minutes`} variant="ghost" onClick={() => void deleteCardio(c.id)}>
                  <Trash2 size={18} aria-hidden="true" />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!edit && (
        <Link to="/progress/cardio" onClick={onClose} className="flex min-h-[44px] items-center self-center text-[14px] font-bold text-accent">
          All cardio and your goals
        </Link>
      )}
      {edit && (
        <Button
          variant="danger"
          block
          icon={<Trash2 size={18} aria-hidden="true" />}
          onClick={async () => {
            await deleteCardio(edit.id)
            onSaved('Cardio deleted')
          }}
        >
          Delete
        </Button>
      )}
    </div>
  )
}

/** "3,5" or "3.5" → 3.5, empty → `undefined`, anything else → NaN. */
const parse = (text: string): number | undefined => (text.trim() ? Number(text.trim().replace(',', '.')) : undefined)

function CardioForm({ entry, last, onSaved }: { entry: CardioLog | null; last: CardioLog | null; onSaved: (text: string) => void }) {
  const profile = useProfile()
  const unit = useSettings()?.lengthUnit ?? 'cm'
  const today = toISODate()
  // Starts from the last one: the same walk again is two taps.
  const start = entry ?? last
  const [kind, setKind] = useState(start?.kind ?? 'walk')
  const [effort, setEffort] = useState(start?.effort ?? 'moderate')
  const [minutes, setMinutes] = useState(start ? String(start.minutes) : '30')
  const [km, setKm] = useState(entry?.km ? String(distanceFromKm(entry.km, unit)) : '')
  const [incline, setIncline] = useState(start?.incline ? String(start.incline) : '')
  const [date, setDate] = useState(entry?.date ?? today)
  const [note, setNote] = useState(entry?.note ?? '')
  const [more, setMore] = useState(Boolean(start?.incline || (entry && (entry.km || entry.note || entry.date !== today))))
  const [error, setError] = useState<string | null>(null)

  const info = CARDIO[kind]
  const typedKm = info.distance ? parse(km) : undefined
  const typedIncline = info.incline ? parse(incline) : undefined
  const draft = {
    date,
    kind,
    effort,
    minutes: parse(minutes) ?? NaN,
    km: typedKm === undefined ? undefined : distanceToKm(typedKm, unit),
    incline: typedIncline === 0 ? undefined : typedIncline,
    note,
  }
  const kcal = profile && draft.minutes > 0 && !Number.isNaN(draft.km) && !Number.isNaN(draft.incline) ? cardioKcal(draft, profile.weightKg) : null
  const extras = [...(info.distance ? ['distance'] : []), ...(info.incline ? ['incline'] : []), 'day', 'note'].join(', ')

  return (
    <form
      className="flex flex-col gap-5"
      onChange={() => setError(null)}
      onSubmit={async (e) => {
        e.preventDefault()
        const problem = await saveCardio(draft, entry?.id)
        setError(problem)
        if (problem) return
        haptic()
        onSaved([`Saved: ${info.label}`, `${draft.minutes} min`, cardioExtras(draft, unit)].filter(Boolean).join(' · '))
      }}
    >
      <div role="group" aria-label="What did you do?" className="flex flex-wrap gap-2">
        {CARDIO_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === kind}
            onClick={() => setKind(k)}
            className={cx(
              'h-11 rounded-full border px-4 text-[14px] font-bold',
              k === kind ? 'border-accent bg-accent text-on-accent' : 'border-border bg-surface-2 text-fg active:bg-border',
            )}
          >
            {CARDIO[k].label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <Field label="How long" suffix="min">
          {(p) => (
            <input
              {...p}
              className="input num h-14 pr-14 text-[24px] font-extrabold"
              inputMode="numeric"
              value={minutes}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setMinutes(e.target.value)}
            />
          )}
        </Field>
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Quick minutes">
          {QUICK_MINUTES.map((m) => (
            <button
              key={m}
              type="button"
              aria-label={`${m} minutes`}
              onClick={() => {
                setMinutes(String(m))
                setError(null)
              }}
              className={cx(
                'num h-11 rounded-btn-sm border text-[15px] font-extrabold active:bg-border',
                minutes === String(m) ? 'border-accent bg-accent/15' : 'border-border bg-surface-2',
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Segmented legend="How hard was it" options={EFFORTS.map((e) => ({ value: e, label: EFFORT_LABEL[e] }))} value={effort} onChange={setEffort} />
        <p className="mt-1.5 text-[13px] text-muted">{EFFORT_HINT[effort]}</p>
      </div>

      {more ? (
        <div className="grid grid-cols-2 gap-3">
          {info.distance && (
            <Field label="Distance" suffix={distanceUnit(unit)}>
              {(p) => <input {...p} className="input num h-12 pr-12" inputMode="decimal" placeholder="Optional" value={km} onChange={(e) => setKm(e.target.value)} />}
            </Field>
          )}
          {info.incline && (
            <Field label="Incline" suffix="%">
              {(p) => <input {...p} className="input num h-12 pr-10" inputMode="decimal" placeholder="Optional" value={incline} onChange={(e) => setIncline(e.target.value)} />}
            </Field>
          )}
          <Field label="Day" className="col-span-2">
            {(p) => <input {...p} type="date" className="input num h-12" max={today} value={date} onChange={(e) => setDate(e.target.value || today)} />}
          </Field>
          <Field label="Note" className="col-span-2">
            {(p) => <input {...p} className="input h-12" maxLength={200} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
        </div>
      ) : (
        <Button variant="ghost" size="sm" className="self-start !px-0" aria-expanded={false} icon={<ChevronDown size={18} aria-hidden="true" />} onClick={() => setMore(true)}>
          Add {extras}
        </Button>
      )}

      {error && (
        <p role="alert" className="text-[14px] font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <Button type="submit" block>
          Save
        </Button>
        {kcal !== null && <p className="num text-center text-[13px] text-muted">About {kcal.toLocaleString('en-IN')} kcal. A rough estimate, not added to your food.</p>}
      </div>
    </form>
  )
}
