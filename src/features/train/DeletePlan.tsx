import { Trash } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../components/Button'
import { Toast } from '../../components/Toast'
import { useActiveWorkout, useSettings } from '../../hooks/useAppData'
import { deletedPlan, deletePlanWithUndo, undoDeletePlan, UNDO_MS } from './deletedPlan'

/** At the end of Edit plan: deletes the current plan. `next` is the name of the plan that takes over, if one is lined up. */
export function DeletePlan({ name, next }: { name: string; next: string | null }) {
  const navigate = useNavigate()
  const training = useActiveWorkout()
  const [deleting, setDeleting] = useState(false)

  const remove = async () => {
    const kept = 'Your past workouts, records and notes are kept.'
    if (!window.confirm(next ? `Delete “${name}” and start “${next}” now? ${kept}` : `Delete “${name}”? ${kept}`)) return
    setDeleting(true)
    if (await deletePlanWithUndo()) navigate('/train', { replace: true })
    else setDeleting(false)
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="danger" block disabled={deleting || training !== null} icon={<Trash size={18} aria-hidden="true" />} onClick={() => void remove()}>
        Delete plan
      </Button>
      {training && <p className="text-center text-[13px] text-muted">Finish or discard the workout you’re doing first.</p>}
    </div>
  )
}

/** On the tab screens, for a few seconds after a plan was deleted. Gone as soon as another plan is chosen. */
export function DeletedPlanToast() {
  const plan = useSyncExternalStore(deletedPlan.subscribe, deletedPlan.get)
  const settings = useSettings()
  const undoable = plan && settings?.activeSplitId === (plan.next?.id ?? null)
  return (
    <Toast
      message={undoable ? (plan.next ? `Plan deleted. ${plan.next.name} is next` : 'Plan deleted') : null}
      actionLabel="Undo"
      onAction={() => void undoDeletePlan()}
      onDismiss={deletedPlan.forget}
      durationMs={UNDO_MS}
    />
  )
}
