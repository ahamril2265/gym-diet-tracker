import type { ReactNode } from 'react'
import { APP_NAME, CONTACT_EMAIL, OFF_URL, PRIVACY_UPDATED } from '../../lib/appInfo'

/*
 * The privacy notice, shown in the app (Me → Privacy notice, onboarding) and at /privacy, which is the public URL
 * for app-store listings. Keep it in step with what the code actually does — see README → Privacy.
 */

function H({ children }: { children: ReactNode }) {
  return <h2 className="h-display mt-6 text-[22px]">{children}</h2>
}

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className="font-bold text-accent underline underline-offset-2">
      {children}
    </a>
  )
}

export function Contact() {
  return CONTACT_EMAIL ? (
    <A href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</A>
  ) : (
    <span>the developer (contact address not yet published)</span>
  )
}

export function PrivacyNotice() {
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-muted [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-fg">
      <p className="text-[13px] text-faint">Last updated {PRIVACY_UPDATED}</p>

      <p>
        <strong>The short version:</strong> {APP_NAME} keeps your data on your phone. There’s no account, no
        advertising, no analytics and no tracking, and we never sell data. Only two things ever leave your phone, and
        only when you use those features: meal or label photos you choose to scan (sent to Google Gemini, after you
        agree) and barcode numbers (sent to Open Food Facts).
      </p>

      <H>What the app stores, and where</H>
      <p>
        Everything you enter stays in this browser’s storage on this device: your profile (name, sex, age, height,
        weight, activity, goal), workouts, cardio, food log, weigh-ins, body measurements, progress photos, routines,
        reminders, settings and your Gemini API key. We, the developer, cannot see any of it. It stays until you delete
        it.
      </p>
      <p>
        In the Android app, reminders and the workout clock are scheduled by Android on your phone; nothing extra is
        sent anywhere. Android’s automatic cloud backup is switched off for this app, so your data isn’t copied to
        Google Drive. Use Me → Backup &amp; data to save a copy where you choose.
      </p>

      <H>What leaves your phone</H>
      <ul className="flex flex-col gap-2">
        <li>
          <strong>Meal and nutrition-label photos → Google Gemini.</strong> Only when you tap scan, and only after you
          agree. Photos go straight from your phone to Google using your own API key; they never pass through us. On
          Google’s free tier, Google may use them to improve its products and human reviewers may see them; paid
          (billing-enabled) keys aren’t used that way. Google’s{' '}
          <A href="https://ai.google.dev/gemini-api/terms">Gemini API terms</A> and{' '}
          <A href="https://policies.google.com/privacy">privacy policy</A> apply. Please don’t photograph people or
          anything private.
        </li>
        <li>
          <strong>Barcode numbers → Open Food Facts</strong>, a non-profit food database, to look up products. They see
          the barcode and your IP address, as any website does. See their{' '}
          <A href={`${OFF_URL}/privacy`}>privacy policy</A>.
        </li>
        <li>
          <strong>Exercise names → YouTube</strong>, only when you tap Watch a video. It opens a YouTube search for that
          exercise in your browser or the YouTube app, and Google’s{' '}
          <A href="https://policies.google.com/privacy">privacy policy</A> applies there.
        </li>
        <li>
          <strong>Loading the app → our web host.</strong> Like every website, the host records basic server logs (IP
          address, browser type, time, page) for security and reliability, kept for a short period under the host’s own
          policy. We don’t use them to identify or profile anyone.
        </li>
        <li>
          <strong>Reporting an AI result</strong> opens your email app with the result text addressed to us. Nothing
          is sent unless you send that email, and the photo is never attached.
        </li>
        <li>
          <strong>Achievement pictures you share</strong> show the badge, the date and your name. They’re made on your
          phone only when you tap Share, and go only to the app you pick.
        </li>
        <li>
          <strong>Weekly recap pictures you share</strong> show your name and that week’s workouts, cardio
          minutes, records, streak and protein days. Your body weight is left out unless you switch it on for that picture. They’re made and
          shared the same way.
        </li>
        <li>
          <strong>Backups and spreadsheets you export</strong> go only where you choose to save or share them. Backups
          never include your API key.
        </li>
      </ul>

      <H>Health data</H>
      <p>
        Diet, weight, measurements and body photos are health-related data. We treat them as sensitive: they stay on
        your device, and the only sharing is the photo scanning above, which needs your explicit consent. You can
        withdraw that consent any time in <strong>Me → AI scanning</strong>. We never use your data for advertising,
        and never share it with employers, insurers or data brokers.
      </p>

      <H>Watch data (Android app, Health Connect)</H>
      <p>
        If you link Health Connect in <strong>Me → Watch &amp; health data</strong>, the app <strong>reads</strong> (never
        writes) your steps, active and total calories burned, heart rate, resting heart rate and sleep, as recorded by your
        watch or other apps. It uses them only on your phone: heart rate on your workouts, steps and calories on Today, an
        optional calorie-target adjustment, and sleep and activity trends. This data is never uploaded, shared or used for
        ads. Unlink any time in Me, or remove the app’s access in Android Settings → Health Connect.
      </p>

      <H>Your choices and rights</H>
      <ul className="flex flex-col gap-2">
        <li>
          <strong>See and export</strong> your data: Me → Backup &amp; data, as a full backup or spreadsheets.
        </li>
        <li>
          <strong>Correct</strong> anything by editing it in the app.
        </li>
        <li>
          <strong>Delete everything</strong>: Me → Backup &amp; data → Delete all my data (or uninstall the app / clear this
          site’s data). Photos already sent to Google are handled under Google’s terms.
        </li>
        <li>
          <strong>Withdraw consent</strong> for photo scanning in Me → AI scanning.
        </li>
      </ul>
      <p>
        Depending on where you live (for example the EU, UK, India, Brazil, California or Washington) you have legal
        rights to access, correct, delete and port your data, and to complain. Because your data is on your device you
        can do most of this yourself; for anything else, including the server logs, contact <Contact />. We’ll
        acknowledge complaints within 30 days. You can also complain to your data protection authority, such as the
        Data Protection Board of India, the UK ICO or your EU supervisory authority.
      </p>

      <H>Legal bases (EU, UK and similar laws)</H>
      <p>
        Photo scanning relies on your explicit consent. Server logs rely on our legitimate interest in keeping the
        service secure. Google and our host may process data in the United States, under the EU–US Data Privacy
        Framework or standard contractual clauses.
      </p>

      <H>Adults only</H>
      <p>
        The app is for people aged 18 and over, as Google’s Gemini terms require. We don’t knowingly collect data from
        anyone younger.
      </p>

      <H>Consumer health data (Washington, Nevada and similar US laws)</H>
      <p>
        The consumer health data involved is what you enter (diet, weight, measurements, body photos, workouts, cardio). It’s
        used only to show your logs, targets and progress on your device. It’s shared only with Google, only for the
        meal and label photos you choose to scan and only with your consent. You can access, delete and withdraw consent
        as described above.
      </p>

      <H>Security</H>
      <p>
        The app is served over HTTPS with a strict content security policy and only talks to Google and Open Food Facts.
        Data on your phone is protected by your phone’s own lock, so keep it locked.
      </p>

      <H>Not medical advice</H>
      <p>
        {APP_NAME} is not a medical device and doesn’t diagnose, treat, cure or prevent any condition. Its targets and
        AI estimates are general guidance.
      </p>

      <H>Contact and grievances</H>
      <p>
        Privacy questions, requests or grievances: <Contact />. If this notice changes, the date at the top changes too.
      </p>
    </div>
  )
}
