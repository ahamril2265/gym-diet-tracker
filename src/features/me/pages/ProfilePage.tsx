import { Segmented } from '../../../components/Segmented'
import { ScreenSkeleton } from '../../../components/Skeleton'
import { updateSettings } from '../../../db/actions'
import { useProfile, useSettings } from '../../../hooks/useAppData'
import { MePage } from '../MePage'
import { ProfileCard } from '../ProfileCard'

export default function ProfilePage() {
  const profile = useProfile()
  const settings = useSettings()
  if (!profile || !settings) return <ScreenSkeleton />

  return (
    <MePage title="Profile">
      <ProfileCard profile={profile} units={{ weightUnit: settings.weightUnit, lengthUnit: settings.lengthUnit }} />

      <section className="card flex flex-col gap-4 p-5" aria-labelledby="units-h">
        <h2 id="units-h" className="h-display text-[24px]">
          Units
        </h2>
        <Segmented
          legend="Weight"
          options={[
            { value: 'kg', label: 'kg' },
            { value: 'lb', label: 'lb' },
          ]}
          value={settings.weightUnit}
          onChange={(weightUnit) => void updateSettings({ weightUnit })}
        />
        <Segmented
          legend="Length"
          options={[
            { value: 'cm', label: 'cm' },
            { value: 'in', label: 'in' },
          ]}
          value={settings.lengthUnit}
          onChange={(lengthUnit) => void updateSettings({ lengthUnit })}
        />
      </section>
    </MePage>
  )
}
