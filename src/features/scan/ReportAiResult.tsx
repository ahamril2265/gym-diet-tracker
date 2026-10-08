import { Flag } from 'lucide-react'
import { APP_VERSION, CONTACT_EMAIL } from '../../lib/appInfo'

/**
 * In-app way to flag a wrong or offensive AI result (Google Play's AI-generated content policy). Opens
 * the user's email app with the result text filled in; nothing is sent unless they send it, and the photo
 * is never attached.
 */
export function ReportAiResult({ what, details }: { what: string; details: string }) {
  if (!CONTACT_EMAIL) return null
  const subject = `Report: ${what} (Gym & Diet ${APP_VERSION})`
  const body = `What was wrong or offensive?\n\n\n---\nAI result (Google Gemini):\n${details}\n`
  const href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  return (
    <a href={href} className="inline-flex min-h-[44px] shrink-0 items-center gap-1 text-[12px] font-bold text-muted underline underline-offset-2">
      <Flag size={13} aria-hidden="true" /> Report this result
    </a>
  )
}
