import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Button, IconButton } from '../../components/Button'
import { cx } from '../../components/cx'
import { Field } from '../../components/Field'
import { db } from '../../db/db'
import type { ISODate, WaterEntry } from '../../db/types'
import { deleteWater, saveWater } from '../../db/water'
import { haptic } from '../../lib/feedback'
import { formatWater, lastAmount, QUICK_ML, totalMl, waterVsGoal } from '../../lib/water'

const time = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

/** Log a drink with one tap or by typing the amount, and see, correct or delete today's drinks. */
export function WaterSheet({ open, onClose, date, goal }: { open: boolean; onClose: () => void; date: ISODate; goal: number }) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Water">
      <WaterForm date={date} goal={goal} />
    </BottomSheet>
  )
}

function WaterForm({ date, goal }: { date: ISODate; goal: number }) {
  // The last few days, to offer the amount used last.
  const recent = useLiveQuery(() => db.water.orderBy('date').reverse().limit(7).toArray())
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<WaterEntry | null>(null)
  useEffect(() => {
    setText(editing ? String(editing.ml) : '')
    setError(null)
  }, [editing])

  if (!recent) return <div className="h-[320px]" />
  const log = recent.find((l) => l.date === date)
  const entries = [...(log?.entries ?? [])].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
  const total = totalMl(log)
  const last = lastAmount(recent)
  const quick = last && !QUICK_ML.includes(last) ? [last, ...QUICK_ML] : QUICK_ML
  const [now, of] = waterVsGoal(total, goal)

  const save = async (ml: number) => {
    const problem = await saveWater(date, ml, editing?.id)
    setError(problem)
    if (problem) return
    haptic()
    setEditing(null)
    setText('')
  }

  return (
    <div className="flex flex-col gap-5 p-4 pb-[calc(var(--safe-area-inset-bottom,env(safe-area-inset-bottom))+20px)]">
      <div>
        <p className="h-display num text-[40px] leading-none" role="status">
          {now} <span className="text-[24px] text-muted">/ {of}</span>
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          <div className="h-full rounded-full bg-water" style={{ width: `${Math.min(100, (total / goal) * 100)}%` }} />
        </div>
      </div>

      {!editing && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Add a drink">
          {quick.map((ml) => (
            <button
              key={ml}
              type="button"
              onClick={() => void save(ml)}
              className={cx(
                'num h-14 rounded-btn border text-[17px] font-extrabold active:brightness-95',
                ml === last ? 'border-water bg-water/15' : 'border-border bg-surface-2',
                !QUICK_ML.includes(ml) && 'col-span-2',
              )}
            >
              {formatWater(ml)}
              {ml === last && <span className="block text-[11px] font-bold text-muted">Last used</span>}
            </button>
          ))}
        </div>
      )}

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          void save(Number(text.trim().replace(',', '.') || NaN))
        }}
      >
        <Field label={editing ? 'Change this drink' : 'Another amount'} suffix="ml" error={error}>
          {(p) => (
            <input
              {...p}
              className="input num h-12 pr-12 text-[18px] font-extrabold"
              inputMode="numeric"
              placeholder="330"
              value={text}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setText(e.target.value)
                setError(null)
              }}
            />
          )}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={!text.trim()}>
            {editing ? 'Save' : 'Add'}
          </Button>
          {editing && (
            <Button variant="surface" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          )}
        </div>
      </form>

      {entries.length > 0 && (
        <section aria-labelledby="water-today">
          <h3 id="water-today" className="text-[13px] font-extrabold uppercase tracking-[0.08em] text-muted">
            Today
          </h3>
          <ul className="mt-1 divide-y divide-divider">
            {entries.map((e) => {
              const when = e.at === null ? 'Counted in glasses' : time(e.at)
              return (
                <li key={e.id} className="flex items-center gap-2">
                  <button type="button" className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Change ${formatWater(e.ml)}, ${when}`} onClick={() => setEditing(e)}>
                    <span className="num text-[16px] font-extrabold">{formatWater(e.ml)}</span>
                    <span className="num text-[13px] font-semibold text-muted">{when}</span>
                    <span className="ml-auto text-[13px] font-bold text-accent">Edit</span>
                  </button>
                  <IconButton
                    label={`Delete ${formatWater(e.ml)}, ${when}`}
                    variant="ghost"
                    onClick={() => {
                      if (editing?.id === e.id) setEditing(null)
                      void deleteWater(date, e.id)
                    }}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </IconButton>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
