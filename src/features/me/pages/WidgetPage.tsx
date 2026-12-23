import { LayoutGrid } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router'
import { Button } from '../../../components/Button'
import { isNativeApp } from '../../../native/platform'
import { MePage } from '../MePage'

/** Android app only: put the home screen widget on the home screen. */
export default function WidgetPage() {
  const [unsupported, setUnsupported] = useState(false)
  if (!isNativeApp()) return <Navigate to="/me" replace />

  const add = async () => {
    const { pinHomeWidget } = await import('../../../native/homeWidget')
    setUnsupported(!(await pinHomeWidget()))
  }

  return (
    <MePage title="Widget">
      <section className="card flex flex-col gap-4 p-5" aria-labelledby="widget-h">
        <h2 id="widget-h" className="h-display text-[24px]">
          On your home screen
        </h2>
        <p className="text-[14px] text-muted">
          See your next workout, and the calories and protein you have left today, without opening the app. Tap the workout
          to open the app, or the numbers to log food.
        </p>
        <Button block onClick={() => void add()} icon={<LayoutGrid size={18} aria-hidden="true" />}>
          Add the widget
        </Button>
        <p role="status" className="text-[13px] text-muted">
          {unsupported
            ? 'Your home screen can’t add it from here. Touch and hold an empty spot on it, choose Widgets, then Gym & Diet.'
            : 'You can also touch and hold an empty spot on your home screen, choose Widgets, then Gym & Diet.'}
        </p>
        <p className="text-[13px] text-faint">
          It follows your theme, updates when you log something and starts fresh at midnight. Anyone who sees your home
          screen can see these numbers.
        </p>
      </section>
    </MePage>
  )
}
