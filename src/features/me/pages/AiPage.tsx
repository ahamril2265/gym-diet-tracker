import { ScreenSkeleton } from '../../../components/Skeleton'
import { useSettings } from '../../../hooks/useAppData'
import { AiKeyCard } from '../AiKeyCard'
import { MePage } from '../MePage'

export default function AiPage() {
  const settings = useSettings()
  if (!settings) return <ScreenSkeleton />

  return (
    <MePage title="AI scanning">
      <AiKeyCard apiKey={settings.geminiApiKey} consentAt={settings.aiConsentAt} />
    </MePage>
  )
}
