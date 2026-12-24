import { Camera, Droplet, Scale } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { WeightUnit } from '../../db/types'
import { useLatestWeight, useWater } from '../../hooks/useFoodData'
import { toISODate } from '../../lib/date'
import { round, weightFromKg } from '../../lib/units'
import { waterVsGoal } from '../../lib/water'
import { WeightSheet } from '../body/WeightSheet'
import { WaterSheet } from './WaterSheet'

const tile = 'flex h-[112px] w-full flex-col justify-between rounded-card border border-border bg-surface p-3 text-left transition-[background-color,transform] duration-200 ease-liquid active:scale-[0.97] active:bg-surface-2'

export function QuickTiles({ unit, waterGoal }: { unit: WeightUnit; waterGoal: number }) {
  const today = toISODate()
  const water = useWater(today) ?? 0
  const weight = useLatestWeight()
  const [weighing, setWeighing] = useState(false)
  const [drinking, setDrinking] = useState(false)
  const [now, goal] = waterVsGoal(water, waterGoal)
  const loggedToday = weight?.date === today

  return (
    <div className="grid grid-cols-3 gap-3">
      <Link to="/scan/meal" className={tile}>
        <Camera size={22} className="text-accent" aria-hidden="true" />
        <span>
          <span className="h-display block text-[22px] leading-none">Scan</span>
          <span className="text-[12px] font-bold text-muted">Meal photo</span>
        </span>
      </Link>

      <button type="button" className={tile} onClick={() => setWeighing(true)} aria-label={weight ? `Weight ${round(weightFromKg(weight.kg, unit), 1)} ${unit}. Log weight` : 'Log weight'}>
        <Scale size={22} className="text-fat" aria-hidden="true" />
        <span>
          <span className="h-display num block text-[22px] leading-none">
            {weight ? round(weightFromKg(weight.kg, unit), 1) : '—'}
            <span className="ml-0.5 font-sans text-[12px] font-bold normal-case text-muted">{unit}</span>
          </span>
          <span className="text-[12px] font-bold text-muted">{loggedToday ? 'Logged today' : 'Log weight'}</span>
        </span>
      </button>

      <button type="button" className={tile} onClick={() => setDrinking(true)} aria-label={`Water: ${now} of ${goal}. Log a drink`}>
        <Droplet size={22} className="text-water" fill={water >= waterGoal ? 'currentColor' : 'none'} aria-hidden="true" />
        <span>
          <span className="h-display num block whitespace-nowrap text-[22px] leading-none">
            {now}
            <span className="font-sans text-[12px] font-bold normal-case text-muted">/{goal}</span>
          </span>
          <span className="text-[12px] font-bold text-muted">Add water</span>
        </span>
      </button>

      <WaterSheet open={drinking} onClose={() => setDrinking(false)} date={today} goal={waterGoal} />
      <WeightSheet open={weighing} onClose={() => setWeighing(false)} unit={unit} latestKg={weight?.kg ?? null} />
    </div>
  )
}
