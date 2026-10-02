import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { BottomSheet } from '../../components/BottomSheet'
import { Button } from '../../components/Button'
import { updateSettings } from '../../db/actions'

/**
 * Explicit, up-front consent before the first photo goes to Google Gemini (app-store rules on third-party
 * AI, GDPR Art. 9, Washington's health-data law, Korea's AI Act). `run(fn)` runs `fn` straight away once
 * consent was given; otherwise it shows the sheet and runs `fn` only if the user agrees.
 */
export function useAiConsent(consented: boolean) {
  const [pending, setPending] = useState<(() => void) | null>(null)

  const run = (fn: () => void) => (consented ? fn() : setPending(() => fn))

  const agree = async () => {
    await updateSettings({ aiConsentAt: Date.now() })
    const fn = pending
    setPending(null)
    fn?.()
  }

  const sheet = (
    <BottomSheet open={pending !== null} onClose={() => setPending(null)} title="Send this photo to Google?">
      <div className="flex flex-col gap-3 p-4 text-[14px] text-muted [&_strong]:text-fg">
        <p className="flex items-start gap-2">
          <Sparkles size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
          <span>
            Meal and label photos are read by <strong>Google Gemini</strong>, a generative AI, using your own API key.
            The photo goes from your phone straight to Google; nothing else is sent.
          </span>
        </p>
        <p>
          On Google’s <strong>free tier</strong>, Google may use photos to improve its products, and human reviewers may
          see them. Paid keys aren’t used that way. Don’t photograph people or anything private.
        </p>
        <p>
          The results are AI estimates and can be wrong. By agreeing you confirm you’re 18 or older. You can withdraw
          consent any time in Me → AI food scan.{' '}
          <Link to="/privacy" className="font-bold text-accent underline underline-offset-2">
            Privacy notice
          </Link>
        </p>
        <Button block onClick={() => void agree()}>
          Agree and scan
        </Button>
        <Button block variant="surface" onClick={() => setPending(null)}>
          Not now
        </Button>
      </div>
    </BottomSheet>
  )

  return { run, sheet }
}
