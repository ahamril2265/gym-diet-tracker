import { ScreenSkeleton } from '../../../components/Skeleton'
import { useSettings } from '../../../hooks/useAppData'
import { MePage } from '../MePage'
import { RemindersCard } from '../RemindersCard'

export default function RemindersPage() {
  const settings = useSettings()
  if (!settings) return <ScreenSkeleton />

  return (
    <MePage title="Reminders">
      <RemindersCard settings={settings} />
    </MePage>
  )
}
