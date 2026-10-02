import { HeartPulse } from 'lucide-react'
import { cx } from '../../components/cx'

/** Store descriptions must carry this sentence (Google Play health policy); the app shows it too. */
export const NOT_A_MEDICAL_DEVICE = 'Not a medical device. It doesn’t diagnose, treat, cure or prevent any medical condition.'

/** The health disclaimer, shown in onboarding, Me and About. */
export function HealthNote({ className }: { className?: string }) {
  return (
    <p className={cx('flex items-start gap-2 text-[13px] text-faint', className)}>
      <HeartPulse size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        {NOT_A_MEDICAL_DEVICE} Targets and AI estimates are general guidance. Talk to a doctor or dietitian before big
        changes, especially if you’re pregnant, under medical care, or have (or had) an eating disorder.
      </span>
    </p>
  )
}
