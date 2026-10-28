import { Navigate } from 'react-router'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { useSettings } from '../../../hooks/useAppData'
import { isNativeApp } from '../../../native/platform'
import { MePage } from '../MePage'
import { WatchCard } from '../WatchCard'

/** Android app only: Health Connect doesn't exist for the web version. */
export default function WatchPage() {
  const settings = useSettings()
  if (!isNativeApp()) return <Navigate to="/me" replace />
  if (!settings) return <ScreenSkeleton />

  return (
    <MePage title="Watch">
      <WatchCard linked={settings.watchLinked} />
    </MePage>
  )
}
