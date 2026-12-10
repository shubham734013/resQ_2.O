import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { ROUTES } from '../../routes/routePaths';

export const TermsPage = () => (
  <div className="min-h-screen bg-[#070709] px-4 py-16 text-zinc-200 sm:px-6 lg:px-8">
    <div className="mx-auto max-w-4xl space-y-8 rounded-3xl border border-white/10 bg-white/[0.02] p-6 sm:p-10">
      <div className="space-y-3 border-b border-white/10 pb-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-mono text-zinc-300">
          <FileText className="h-3.5 w-3.5" />
          <span>Terms of Use</span>
        </div>
        <h1 className="text-3xl font-light text-white">ResQ Terms of Use</h1>
        <p className="text-xs text-zinc-400">Version: 2026.1</p>
      </div>

      <section className="space-y-2 text-xs leading-relaxed text-zinc-400">
        <h2 className="text-base font-semibold text-white">1. Emergency Coordination Platform — Not Medical Advice</h2>
        <p>
          ResQ is a coordination and navigation platform connecting citizens, ambulance drivers, and hospitals. ResQ does not provide medical diagnosis, clinical treatment, or government 112/108 dispatch guarantees. In any life-threatening emergency, call India&apos;s official helpline <strong>112</strong> directly.
        </p>
      </section>

      <section className="space-y-2 text-xs leading-relaxed text-zinc-400">
        <h2 className="text-base font-semibold text-white">2. Account Verification &amp; Accurate Information</h2>
        <p>
          Hospitals and ambulance drivers must provide truthful registration and license credentials and undergo platform verification before accepting operational dispatches. Users must not submit false SOS requests or unauthorized emergency overrides.
        </p>
      </section>

      <section className="space-y-2 text-xs leading-relaxed text-zinc-400">
        <h2 className="text-base font-semibold text-white">3. Privacy &amp; Grievances</h2>
        <p>
          Personal and medical data handling is governed by our{' '}
          <Link to={ROUTES.PUBLIC.PRIVACY} className="text-rose-300 underline">Privacy Policy &amp; DPDP Notice</Link>.
          You may submit grievances via the <Link to={ROUTES.PUBLIC.CONTACT} className="text-rose-300 underline">Contact Page</Link>.
        </p>
      </section>
    </div>
  </div>
);
