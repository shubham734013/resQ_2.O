import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { ROUTES } from '../../routes/routePaths';

export const PrivacyPolicyPage = () => (
  <div className="min-h-screen bg-[#070709] px-4 py-16 text-zinc-200 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-4xl space-y-8 rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-10">
      <div className="space-y-3 border-b border-white/10 pb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-mono text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>DPDP Act 2023 &amp; IT Act SPDI Notice</span>
        </div>
        <h1 className="text-3xl font-light text-white">Privacy Policy &amp; Data Protection Notice</h1>
        <p className="text-xs text-zinc-400">Notice Version: 2026.1 • Effective for all ResQ users in India</p>
      </div>

      <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
        <h2 className="text-base font-semibold text-white">1. Personal &amp; Health Data We Collect</h2>
        <ul className="list-disc space-y-1 pl-5 text-xs text-zinc-400">
          <li><strong>Account &amp; Contact Data:</strong> Name, email address, phone number, city/address, and role credentials.</li>
          <li><strong>Emergency &amp; Location Data:</strong> GPS coordinates, pickup addresses, and trip status shared during SOS or ambulance dispatch.</li>
          <li><strong>Self-Reported Health Data:</strong> Optional Medical ID (blood group, allergies, conditions, medications), family care profiles, and uploaded medical documents (stored encrypted at rest using AES-256-GCM).</li>
        </ul>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
        <h2 className="text-base font-semibold text-white">2. Purpose &amp; Affirmative Consent (DPDP Sections 5 &amp; 6)</h2>
        <p className="text-xs text-zinc-400">
          We process your data strictly to coordinate emergency ambulance dispatch, hospital readiness, and scheduled appointments. Optional sharing features (Medical ID share links, Family Care emergency sharing, location/medical sharing preferences) are disabled by default and activated only when you explicitly opt in.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
        <h2 className="text-base font-semibold text-white">3. Children&apos;s Data (DPDP Section 9)</h2>
        <p className="text-xs text-zinc-400">
          Adding a family member under 18 years of age requires explicit confirmation of parental or legal guardian consent before any emergency sharing is enabled.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
        <h2 className="text-base font-semibold text-white">4. Third-Party Processors</h2>
        <p className="text-xs text-zinc-400">
          To deliver core features, ResQ transmits strictly necessary fields to: <strong>TomTom</strong> (routing, geocoding, and hospital search), <strong>Brevo</strong> (transactional OTP and staff invitation emails), and <strong>Google / Microsoft OIDC</strong> (only if you choose social sign-in).
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
        <h2 className="text-base font-semibold text-white">5. Your Rights: Access, Consent Withdrawal &amp; Erasure (DPDP Sections 6(4), 11–12)</h2>
        <p className="text-xs text-zinc-400">
          You may update your details, revoke Medical ID / tracking share links, withdraw consent, or permanently erase your account and personal/medical records from{' '}
          <Link to={ROUTES.USER.SETTINGS} className="text-rose-300 underline">User Settings</Link>. Expired tracking share tokens and guest SOS sessions are automatically purged via database TTL indexes.
        </p>
      </section>

      <section className="space-y-2 text-sm leading-relaxed text-zinc-300">
        <h2 className="text-base font-semibold text-white">6. Grievance Officer (DPDP Section 13 &amp; SPDI Rule 5(9))</h2>
        <p className="text-xs text-zinc-400">
          For privacy concerns, data correction/erasure requests, or grievances, contact our Grievance Officer at{' '}
          <a href="mailto:grievance-officer@resq.example" className="text-rose-300 underline">grievance-officer@resq.example</a>{' '}
          or submit a Privacy Grievance on our <Link to={ROUTES.PUBLIC.CONTACT} className="text-rose-300 underline">Contact Page</Link>.
        </p>
      </section>
    </div>
  </div>
);
