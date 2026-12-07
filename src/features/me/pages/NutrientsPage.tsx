import { NumberInput } from '../../../components/NumberInput'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { Switch } from '../../../components/Switch'
import { updateSettings } from '../../../db/actions'
import { useProfile, useSettings } from '../../../hooks/useAppData'
import {
  DEFAULT_NUTRIENT_TRACKING,
  defaultNutrientTargets,
  NUTRIENT_KEYS,
  NUTRIENTS,
  nutrientTargets,
  type NutrientKey,
  type NutrientTracking,
} from '../../../lib/nutrients'
import { MePage } from '../MePage'

/** Choose which extra nutrients to track, and their daily targets or limits. */
export default function NutrientsPage() {
  const settings = useSettings()
  const profile = useProfile()
  if (!settings || !profile) return <ScreenSkeleton />

  const tracking = settings.nutrientTracking ?? DEFAULT_NUTRIENT_TRACKING
  const targets = nutrientTargets(tracking, profile.sex)
  const defaults = defaultNutrientTargets(profile.sex)
  const save = (next: NutrientTracking) => void updateSettings({ nutrientTracking: next })

  const toggle = (key: NutrientKey, on: boolean) => {
    const set = new Set(tracking.tracked)
    if (on) set.add(key)
    else set.delete(key)
    // Keep the list in the fixed display order.
    save({ ...tracking, tracked: NUTRIENT_KEYS.filter((k) => set.has(k)) })
  }

  const setTarget = (key: NutrientKey, value: number) => {
    const next = { ...tracking.targets }
    if (value === defaults[key]) delete next[key]
    else next[key] = value
    save({ ...tracking, targets: next })
  }

  return (
    <MePage title="Nutrients">
      <section className="card flex flex-col gap-1 p-4" aria-labelledby="nutr-h">
        <h2 id="nutr-h" className="h-display text-[24px]">
          Track beyond macros
        </h2>
        <p className="text-[13px] text-muted">
          Calories, protein, carbs and fat are always tracked. Switch on extra nutrients to see them on Eat, in the food editor and in AI imports.
        </p>
        <ul className="mt-2 flex flex-col divide-y divide-divider">
          {NUTRIENTS.map((n) => {
            const on = tracking.tracked.includes(n.key)
            const custom = tracking.targets[n.key] !== undefined
            return (
              <li key={n.key} className="flex flex-col gap-2 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold">{n.label}</p>
                    <p className="text-[12px] text-faint">{n.goal === 'atMost' ? 'Daily limit: stay under' : 'Daily target: aim to reach'}</p>
                  </div>
                  <Switch checked={on} onChange={(v) => toggle(n.key, v)} label={`Track ${n.label}`} />
                </div>
                {on && (
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-muted">{n.goal === 'atMost' ? 'Limit' : 'Target'}</span>
                    <NumberInput
                      label={`${n.label} daily ${n.goal === 'atMost' ? 'limit' : 'target'} in ${n.unit}`}
                      value={targets[n.key]}
                      min={0}
                      max={n.max100g * 10}
                      onValue={(v) => setTarget(n.key, v)}
                      className="w-24"
                    />
                    <span className="text-[13px] font-bold text-faint">{n.unit} a day</span>
                    {custom && (
                      <button
                        type="button"
                        className="ml-auto min-h-touch px-2 text-[13px] font-extrabold text-accent"
                        onClick={() => setTarget(n.key, defaults[n.key])}
                      >
                        Reset to {defaults[n.key].toLocaleString('en-IN')}
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
      <p className="px-1 text-[12px] text-faint">
        Default targets are general guidance for healthy adults (WHO; ICMR-NIN 2020), and iron and vitamin C follow your profile’s sex. Pregnancy,
        health conditions and medicines change what you need: follow your doctor’s advice. Foods without a value count as unknown, not zero.
      </p>
    </MePage>
  )
}
