import { useCallback, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  BarChart3,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import adminLoginScene from '../../assets/admin-login-scene.webp';
import { useAuth } from '../../context/AuthContext';
import { authApi, AuthApiError } from '../../services/authApi';
import type { AdminMfaSetupResponse, UserRole } from '../../types/auth';
import { ROUTES, ROLE_HOMES, isPathAllowedForRole } from '../../routes/routePaths';

type AdminAuthStep = 'credentials' | 'setup' | 'setup-complete' | 'verify';

const adminErrorMessage = (error: unknown): string => {
  if (error instanceof AuthApiError) {
    if (error.code === 'ACCOUNT_PENDING') {
      return 'This administrator account is awaiting activation.';
    }
    if (error.code === 'ACCOUNT_SUSPENDED') {
      return 'This administrator account is suspended. Contact governance security.';
    }
    if (error.code === 'ACCOUNT_REJECTED') {
      return 'Access for this account has been revoked.';
    }
    if (error.code === 'INVALID_CREDENTIALS') {
      return 'Invalid administrator email or password.';
    }
    if (error.code === 'INVALID_MFA_CODE') {
      return 'Invalid verification code. Check your authenticator app and try again.';
    }
    if (error.code === 'MFA_CODE_REPLAYED') {
      return 'That verification code has already been used. Enter a new 6-digit code.';
    }
    if (error.code === 'MFA_TOKEN_EXPIRED' || error.code === 'MFA_SETUP_TOKEN_EXPIRED') {
      return 'Your admin verification session expired. Please sign in again.';
    }
    if (error.code === 'ROLE_MISMATCH' || error.status === 403) {
      return 'Access denied. This portal is strictly restricted to authorized ResQ administrators.';
    }
    if (error.status >= 500) {
      return 'Authentication service unavailable. Please try again shortly.';
    }
  }
  return 'Unable to authenticate administrator credentials. Verify your details and try again.';
};

const GOVERNANCE_HIGHLIGHTS = [
  {
    title: 'Secure Access',
    subtitle: 'Protected admin panel',
    icon: Settings,
  },
  {
    title: 'Monitor Operations',
    subtitle: 'Track emergency activity',
    icon: BarChart3,
  },
  {
    title: 'Manage Services',
    subtitle: 'Control platform features',
    icon: SlidersHorizontal,
  },
] as const;

export const AdminLoginPage = () => {
  const { user, isLoading, refreshUser, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [locale, setLocale] = useState<'English' | 'English (IN)'>('English');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [adminAuthStep, setAdminAuthStep] = useState<AdminAuthStep>('credentials');
  const [adminMfaToken, setAdminMfaToken] = useState('');
  const [adminMfaSetupToken, setAdminMfaSetupToken] = useState('');
  const [adminMfaSetup, setAdminMfaSetup] = useState<AdminMfaSetupResponse['data'] | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const finishLogin = useCallback(
    (authenticatedUser: { role: UserRole }) => {
      if (authenticatedUser.role !== 'ADMIN') return;
      const from = (location.state as { from?: string } | null)?.from;
      const isTargetMatch = Boolean(from && isPathAllowedForRole(authenticatedUser.role, from));
      navigate(isTargetMatch && from ? from : ROLE_HOMES.ADMIN, { replace: true });
    },
    [location.state, navigate],
  );

  const denyNonAdminSession = useCallback(async () => {
    try {
      await logout();
    } catch {
      // Ensure local query cache is still cleared even if logout fails.
    } finally {
      queryClient.clear();
    }
    setError('Access denied. Only authorized ADMIN accounts may access this governance console.');
  }, [logout, queryClient]);

  const finishAdminAuthentication = async () => {
    queryClient.clear();
    const authenticated = await refreshUser();
    if (!authenticated || authenticated.role !== 'ADMIN') {
      await denyNonAdminSession();
      return;
    }
    finishLogin(authenticated);
  };

  const handleAdminLoginResponse = async (
    response: Awaited<ReturnType<typeof authApi.adminLogin>>,
  ) => {
    const result = response.data;
    if (result.user.role !== 'ADMIN') {
      await denyNonAdminSession();
      return;
    }
    if ('mfaRequired' in result && result.mfaRequired) {
      setAdminMfaToken(result.mfaToken);
      setAdminAuthStep('verify');
      setMfaCode('');
      return;
    }
    if ('mfaSetupRequired' in result && result.mfaSetupRequired) {
      setAdminMfaSetupToken(result.mfaSetupToken);
      const setup = await authApi.adminMfaSetup(result.mfaSetupToken);
      setAdminMfaSetup(setup.data);
      setAdminAuthStep('setup');
      setMfaCode('');
      return;
    }
    await finishAdminAuthentication();
  };

  const startAdminLogin = async () => {
    const response = await authApi.adminLogin({ email: email.trim(), password });
    await handleAdminLoginResponse(response);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (adminAuthStep === 'credentials' && (!email.trim() || !password)) {
      setError('Enter your administrator email and password.');
      return;
    }
    if ((adminAuthStep === 'setup' || adminAuthStep === 'verify') && !mfaCode.trim()) {
      setError('Enter the 6-digit verification code from your authenticator app.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (adminAuthStep === 'credentials') {
        await startAdminLogin();
      } else if (adminAuthStep === 'setup') {
        const result = await authApi.adminMfaConfirmSetup(adminMfaSetupToken, mfaCode.trim());
        if (!result.data.success) {
          setError('Could not enable admin multi-factor verification. Please try again.');
          return;
        }
        setAdminAuthStep('setup-complete');
        setMfaCode('');
      } else if (adminAuthStep === 'verify') {
        const result = await authApi.adminMfaVerifyLogin({
          mfaToken: adminMfaToken,
          code: mfaCode.trim(),
        });
        if (result.data.user.role !== 'ADMIN') {
          await denyNonAdminSession();
          return;
        }
        await finishAdminAuthentication();
      }
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const continueAdminSignIn = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await startAdminLogin();
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const restartAdminSignIn = () => {
    setAdminAuthStep('credentials');
    setAdminMfaToken('');
    setAdminMfaSetupToken('');
    setAdminMfaSetup(null);
    setMfaCode('');
    setError('');
  };

  if (isLoading) return null;
  if (user?.role === 'ADMIN') return <Navigate to={ROUTES.ADMIN.DASHBOARD} replace />;

  const subtitleText =
    adminAuthStep === 'setup' || adminAuthStep === 'setup-complete'
      ? 'Authenticator verification required for admin access'
      : adminAuthStep === 'verify'
        ? `Authenticator code required${email ? ` for ${email}` : ''}`
        : 'Access your admin dashboard securely';

  return (
    <main className="relative flex min-h-screen items-center overflow-hidden bg-[#070709] font-sans text-zinc-100 antialiased selection:bg-rose-500/20 selection:text-rose-200">
      {/* Background Scene & Layered Atmospheric Overlays */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={adminLoginScene}
          alt=""
          aria-hidden="true"
          width={960}
          height={540}
          decoding="async"
          className="h-full w-full object-cover object-right opacity-90"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, #070709 0%, rgba(7,7,9,0.92) 38%, rgba(7,7,9,0.52) 66%, rgba(7,7,9,0.18) 100%)',
          }}
        />
        <div className="absolute -left-24 top-0 h-[440px] w-[440px] rounded-full bg-rose-600/[0.16] blur-[140px]" />

        {/* Left sweeping translucent ribbon curve */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 900"
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 hidden h-full w-[420px] opacity-65 lg:block"
        >
          <defs>
            <linearGradient id="leftRibbonGlow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.22" />
              <stop offset="60%" stopColor="#9f1239" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#070709" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 0 C 160 120, 40 360, 190 540 C 310 685, 160 830, 0 900 L 0 0 Z"
            fill="url(#leftRibbonGlow)"
          />
          <path
            d="M25 0 C 210 160, 50 420, 220 620 C 310 730, 230 850, 90 900"
            fill="none"
            stroke="rgba(244,63,94,0.22)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Bottom-left Crimson Heartbeat Waveform */}
        <svg
          aria-hidden="true"
          viewBox="0 0 460 110"
          className="absolute bottom-2 left-0 hidden w-[430px] opacity-85 lg:block"
        >
          <defs>
            <linearGradient id="ecgWave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.15" />
              <stop offset="38%" stopColor="#fb7185" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
            </linearGradient>
            <filter id="ecgGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path
            d="M0 68 Q 55 68, 92 68 L 106 68 L 116 54 L 128 76 L 142 22 L 158 92 L 172 52 L 184 68 H 235 Q 290 68, 360 95"
            fill="none"
            stroke="url(#ecgWave)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#ecgGlow)"
          />
        </svg>
      </div>

      {/* 3-Column Centered Composition: Left Brand | Center Glass Card | Right Open Scene */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1380px] items-center gap-10 px-6 py-10 lg:grid-cols-[1fr_minmax(400px,440px)_1fr] lg:gap-8 lg:px-10">
        {/* Left Branding & Highlights */}
        <section className="mx-auto w-full max-w-md space-y-8 lg:mx-0 lg:max-w-[330px]">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_28px_rgba(244,63,94,0.55)]">
              <Activity className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <div className="text-[26px] font-bold leading-none tracking-tight text-white">
                res<span className="text-rose-500">Q</span>
              </div>
              <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.22em] text-zinc-400">
                Emergency Response Platform
              </p>
            </div>
          </div>

          <div>
            <h1 className="text-3xl font-bold leading-[1.15] tracking-tight text-white sm:text-[38px]">
              Admin Access
              <span className="block">
                to <span className="text-rose-500">ResQ</span>
              </span>
            </h1>
            <p className="mt-3 text-sm text-zinc-400">Manage. Monitor. Respond.</p>
          </div>

          <div className="space-y-4 pt-1">
            {GOVERNANCE_HIGHLIGHTS.map(({ title, subtitle, icon: Icon }) => (
              <div key={title} className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/[0.12] text-rose-400 shadow-[0_0_22px_rgba(244,63,94,0.16)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-100 sm:text-sm">{title}</p>
                  <p className="text-[11px] text-zinc-400">{subtitle}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Center Obsidian Frosted Glass Login Card */}
        <section className="relative mx-auto w-full max-w-[440px] overflow-hidden rounded-[28px] border border-white/15 bg-[#0a0a0f]/80 p-7 shadow-[0_28px_80px_rgba(0,0,0,0.85),0_0_48px_rgba(244,63,94,0.12)] backdrop-blur-2xl sm:p-8">
          {/* Subtle top/bottom-left crimson rim highlights */}
          <div className="pointer-events-none absolute -top-16 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-rose-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-16 h-36 w-36 rounded-full bg-rose-600/20 blur-3xl" />

          {/* Top-right Locale Selector */}
          <div className="relative flex justify-end">
            <button
              type="button"
              onClick={() => setLocale((prev) => (prev === 'English' ? 'English (IN)' : 'English'))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
              title="Display locale"
            >
              <Globe className="h-3.5 w-3.5 text-zinc-300" />
              <span>{locale}</span>
              <ChevronDown className="h-3 w-3 text-zinc-400" />
            </button>
          </div>

          {/* Center Glowing Shield Emblem + Heading */}
          <div className="relative mt-1 flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-rose-500/20 bg-rose-500/[0.08]">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 shadow-[0_0_32px_rgba(244,63,94,0.55)]">
                <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
                  <path
                    d="M16 4 L25.5 7.6 V15.2 C25.5 21 21.5 25.4 16 27.6 C10.5 25.4 6.5 21 6.5 15.2 V7.6 Z"
                    fill="#ffffff"
                  />
                  <path
                    d="M14.5 11 H17.5 V14 H20.5 V17 H17.5 V20 H14.5 V17 H11.5 V14 H14.5 Z"
                    fill="#e11d48"
                  />
                </svg>
              </div>
            </div>

            <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">
              {adminAuthStep === 'setup' ? (
                'Configure MFA'
              ) : adminAuthStep === 'setup-complete' ? (
                'Save Recovery Codes'
              ) : adminAuthStep === 'verify' ? (
                <>
                  Verify <span className="text-rose-500">Sign In</span>
                </>
              ) : (
                <>
                  Admin <span className="text-rose-500">Sign In</span>
                </>
              )}
            </h2>
            <p className="mt-1.5 text-xs text-zinc-400">{subtitleText}</p>
            {adminAuthStep !== 'credentials' && (
              <button
                type="button"
                onClick={restartAdminSignIn}
                className="mt-3 cursor-pointer text-xs text-rose-400 underline-offset-4 hover:text-rose-300 hover:underline"
              >
                Start admin sign-in over
              </button>
            )}
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="relative mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex w-full min-w-0 items-start gap-2.5 rounded-2xl border border-rose-500/30 bg-rose-500/[0.1] px-4 py-3 text-xs leading-5 text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span className="min-w-0 flex-1 break-words">{error}</span>
              </div>
            )}

            {adminAuthStep === 'credentials' && (
              <>
                <div>
                  <label
                    htmlFor="admin-email"
                    className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-300"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      id="admin-email"
                      required
                      disabled={isSubmitting}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      type="email"
                      autoComplete="email"
                      placeholder="Enter your email address"
                      className="h-12 w-full rounded-full border border-white/15 bg-white/[0.04] pl-11 pr-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label
                      htmlFor="admin-password"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-300"
                    >
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-rose-400 transition-colors hover:text-rose-300"
                    >
                      Forgot your password?
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      id="admin-password"
                      required
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="h-12 w-full rounded-full border border-white/15 bg-white/[0.04] pl-11 pr-11 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer text-zinc-400 transition-colors hover:text-zinc-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </>
            )}

            {(adminAuthStep === 'setup' || adminAuthStep === 'setup-complete') && adminMfaSetup && (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                {adminAuthStep === 'setup' ? (
                  <>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      Add this key to your authenticator app, then enter the 6-digit verification code.
                    </p>
                    <div>
                      <label htmlFor="admin-mfa-secret" className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                        Setup key
                      </label>
                      <input
                        id="admin-mfa-secret"
                        readOnly
                        value={adminMfaSetup.secret}
                        className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-xs text-zinc-100 outline-none"
                      />
                    </div>
                    <details className="text-xs text-zinc-400">
                      <summary className="cursor-pointer hover:text-zinc-200">
                        Show authenticator setup URI
                      </summary>
                      <p className="mt-2 break-all rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11px] text-zinc-300">
                        {adminMfaSetup.otpauthUri}
                      </p>
                    </details>
                  </>
                ) : (
                  <>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      Save these single-use recovery codes securely before continuing.
                    </p>
                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-zinc-100">
                      {adminMfaSetup.recoveryCodes.map((code) => (
                        <span key={code}>{code}</span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {(adminAuthStep === 'setup' || adminAuthStep === 'verify') && (
              <div>
                <label
                  htmlFor="admin-mfa-code"
                  className="mb-2 block text-[11px] font-medium uppercase tracking-wider text-zinc-300"
                >
                  Authenticator Code
                </label>
                <input
                  id="admin-mfa-code"
                  required
                  disabled={isSubmitting}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  placeholder="Enter 6-digit code"
                  className="h-12 w-full rounded-full border border-white/15 bg-white/[0.04] px-5 font-mono text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60 focus:ring-1 focus:ring-rose-500/30 disabled:opacity-60"
                />
              </div>
            )}

            <div className="pt-1">
              <button
                type={adminAuthStep === 'setup-complete' ? 'button' : 'submit'}
                onClick={adminAuthStep === 'setup-complete' ? () => void continueAdminSignIn() : undefined}
                disabled={isSubmitting}
                className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-600 via-rose-500 to-rose-400 text-sm font-semibold text-white shadow-[0_10px_32px_rgba(244,63,94,0.42)] transition-all hover:from-rose-500 hover:to-rose-400 disabled:pointer-events-none disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    <span>
                      {adminAuthStep === 'setup'
                        ? 'Enable Verification'
                        : adminAuthStep === 'setup-complete'
                          ? 'Continue to Console'
                          : adminAuthStep === 'verify'
                            ? 'Verify & Sign In'
                            : 'Sign In'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Bottom Divider, Back Link & Security Pill */}
          <div className="relative mt-6 border-t border-white/10 pt-4 text-center">
            <Link
              to={ROUTES.PUBLIC.LOGIN}
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition-colors hover:text-zinc-200"
            >
              <span>← Back to regular sign in</span>
            </Link>

            <div className="mt-4 flex items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-[11px] text-zinc-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>ResQ · Zero-Trust Encryption · ISO 27001 Certified</span>
            </div>
          </div>
        </section>

        {/* Right spacer column leaving night city, helicopter, and ambulance scene unobstructed */}
        <div className="hidden lg:block" aria-hidden="true" />
      </div>
    </main>
  );
};

export default AdminLoginPage;
