import { Minus, Plus } from 'lucide-react'
import { IconButton } from './Button'

export interface StepperProps {
  label: string
  /** Small line under the label. */
  hint?: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  format?: (value: number) => string
}

/** A number changed with − and +, on one row with its label. */
export function Stepper({ label, hint, value, onChange, min, max, step = 1, format = String }: StepperProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-[15px] font-bold">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        <IconButton label={`${label}: less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
          <Minus size={18} aria-hidden="true" />
        </IconButton>
        <output className="h-display num min-w-[52px] text-center text-[26px]" aria-live="polite">
          {format(value)}
        </output>
        <IconButton label={`${label}: more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
          <Plus size={18} aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  )
}
