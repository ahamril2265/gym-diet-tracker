import { ChevronLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { IconButton } from '../../components/Button'
import { APP_NAME, APP_VERSION, CC_BY_SA_URL, ODBL_URL, OFF_URL } from '../../lib/appInfo'
import { HealthNote } from './HealthNote'
import { Contact, PrivacyNotice } from './PrivacyNotice'

/** Full-screen page with a back button. Works before onboarding too (these are public URLs). */
function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const navigate = useNavigate()
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/', { replace: true }))
  return (
    <div className="min-h-dvh px-4 pb-12 pt-[calc(var(--safe-area-inset-top,env(safe-area-inset-top))+12px)]">
      <IconButton label="Back" variant="ghost" onClick={back} className="-ml-2">
        <ChevronLeft size={24} aria-hidden="true" />
      </IconButton>
      <h1 className="h-display mt-2 text-[40px]">{title}</h1>
      <div className="mt-4">{children}</div>
    </div>
  )
}

export function PrivacyScreen() {
  return (
    <LegalPage title="Privacy">
      <PrivacyNotice />
    </LegalPage>
  )
}

const LIBRARIES: [name: string, licence: string][] = [
  ['React, React DOM, React Router', 'MIT'],
  ['Dexie', 'Apache-2.0'],
  ['Recharts', 'MIT'],
  ['Lucide icons', 'ISC'],
  ['ZXing barcode reader', 'Apache-2.0 / MIT'],
  ['Google Gen AI SDK', 'Apache-2.0'],
  ['Workbox (offline support)', 'MIT'],
  ['Tailwind CSS', 'MIT'],
  ['Big Shoulders Display and Manrope fonts', 'SIL Open Font License 1.1'],
]

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className="font-bold text-accent underline underline-offset-2">
      {children}
    </a>
  )
}

export function AboutScreen() {
  return (
    <LegalPage title="About">
      <div className="flex flex-col gap-5 text-[15px] leading-relaxed text-muted [&_strong]:text-fg">
        <p>
          <strong>{APP_NAME}</strong> · version <span className="num">{APP_VERSION}</span>
          <br />
          For adults (18+). Your data stays on this device. Contact: <Contact />
        </p>
        <p>
          <Link to="/privacy" className="font-bold text-accent underline underline-offset-2">
            Privacy notice
          </Link>
        </p>

        <HealthNote />

        <section className="flex flex-col gap-2">
          <h2 className="h-display text-[22px]">Food data</h2>
          <p>
            Product data © <Ext href={OFF_URL}>Open Food Facts</Ext> contributors, available under the{' '}
            <Ext href={ODBL_URL}>Open Database License</Ext>. Product images are licensed{' '}
            <Ext href={CC_BY_SA_URL}>CC BY-SA</Ext>. Open Food Facts doesn’t guarantee the accuracy of its data.
          </p>
          <p>
            Built-in Indian foods are approximate values per 100 g as eaten, based on the Indian Food Composition Tables
            (IFCT 2017, ICMR–National Institute of Nutrition) and typical home recipes. Meal-photo estimates come from
            Google Gemini and can be wrong; check them before adding.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="h-display text-[22px]">Open-source software</h2>
          <ul className="flex flex-col gap-1 text-[14px]">
            {LIBRARIES.map(([name, licence]) => (
              <li key={name} className="flex justify-between gap-3 border-b border-divider py-1.5">
                <span>{name}</span>
                <span className="shrink-0 text-faint">{licence}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </LegalPage>
  )
}
