import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Building2,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Navigation,
  ShieldCheck,
  User,
  Zap,
} from 'lucide-react';
import emergencyScene from '../assets/admin-login-scene.webp';
import { useAuth } from '../context/AuthContext';
import { AuthApiError } from '../services/authApi';
import { SocialAuthButtons } from '../components/auth/SocialAuthButtons';
import type { LoginRoleHint, UserRole } from '../types/auth';
import { ROLE_HOMES, ROUTES, isPathAllowedForRole } from '../routes/routePaths';

interface RoleTab {
  value: LoginRoleHint;
  label: string;
  icon: typeof User;
}

const ROLE_TABS: RoleTab[] = [
  { value: 'USER', label: 'Citizen', icon: User },
  { value: 'HOSPITAL', label: 'Hospital', icon: Building2 },
  { value: 'AMBULANCE_DRIVER', label: 'Driver', icon: Navigation },
];

const FEATURE_HIGHLIGHTS = [
  {
    title: 'Emergency SOS',
    subtitle: 'Get help in seconds',
    icon: Zap,
  },
  {
    title: 'Live Tracking',
    subtitle: 'Track responders in real-time',
    icon: MapPin,
  },
  {
    title: 'Trusted & Secure',
    subtitle: 'Your safety, our priority',
    icon: ShieldCheck,
  },
] as const;

const errorMessage = (error: unknown): string => {
  if (error instanceof AuthApiError) {
    if (error.code === 'ACCOUNT_PENDING') {
      return 'Your account is waiting for approval. You can sign in after it is approved.';
    }
    if (error.code === 'ACCOUNT_SUSPENDED') {
      return 'Your account is paused. Please contact ResQ support.';
    }
    if (error.code === 'ACCOUNT_REJECTED') {
      return 'Your sign-up was not approved.';
    }
    if (error.code === 'INVALID_CREDENTIALS') {
      return 'Your email or password is not right.';
    }
    if (error.code === 'ROLE_MISMATCH') {
      return 'This sign-in is linked to a different ResQ account type.';
    }
    if (error.code === 'SOCIAL_AUTH_NOT_CONFIGURED') {
      return 'This sign-in option is not set up yet. Please contact ResQ support.';
    }
    if (error.code === 'INVALID_SOCIAL_CREDENTIAL') {
      return 'We could not check your sign-in. Please try again.';
    }
    if (error.code === 'SOCIAL_PROVIDER_UNAVAILABLE') {
      return 'This sign-in option is not working right now. Please try again.';
    }
    if (error.status === 403) {
      return 'This account cannot open this page.';
    }
    if (error.status >= 500) {
      return 'ResQ is not working right now. Please try again soon.';
    }
  }
  return 'We could not sign you in. Check your details and try again.';
};

export const LoginPage = () => {
  const { login, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const requestedPath = (location.state as { from?: string } | null)?.from ?? '';
  const initialRoleHint: LoginRoleHint =
    requestedPath.startsWith('/driver') || requestedPath.startsWith('/ambulance')
      ? 'AMBULANCE_DRIVER'
      : requestedPath.startsWith('/hospital')
        ? 'HOSPITAL'
        : 'USER';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleHint, setRoleHint] = useState<LoginRoleHint>(initialRoleHint);
  const [locale, setLocale] = useState<'English' | 'English (IN)'>('English');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const finishLogin = useCallback(
    (user: { role: UserRole }) => {
      const from = (location.state as { from?: string } | null)?.from;
      const isTargetMatch = Boolean(from && isPathAllowedForRole(user.role, from));
      navigate(isTargetMatch && from ? from : ROLE_HOMES[user.role], { replace: true });
    },
    [location.state, navigate],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password, roleHint });
      if (user.role !== roleHint) {
        await logout();
        setError(
          `This account is for ${user.role.replaceAll('_', ' ').toLowerCase()}, not ${roleHint.replaceAll('_', ' ').toLowerCase()}. Choose the right account type and try again.`,
        );
        return;
      }
      finishLogin(user);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const registerPath =
    roleHint === 'HOSPITAL'
      ? ROUTES.PUBLIC.REGISTER_HOSPITAL
      : roleHint === 'AMBULANCE_DRIVER'
        ? ROUTES.PUBLIC.REGISTER_DRIVER
        : ROUTES.PUBLIC.REGISTER_USER;

  return (
    <main className="relative flex min-h-screen items-center overflow-hidden bg-[#070709] font-sans text-zinc-100 antialiased selection:bg-rose-500/20 selection:text-rose-200">
      {/* Full-Bleed Obsidian Backdrop + Right Emergency Scene + Bottom-Left ECG Wave */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img
          src={emergencyScene}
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
              'linear-gradient(90deg, #070709 0%, rgba(7,7,9,0.88) 38%, rgba(7,7,9,0.52) 66%, rgba(7,7,9,0.18) 100%)',
          }}
        />
        <div className="absolute -left-24 -top-12 h-[420px] w-[420px] rounded-full bg-rose-600/[0.15] blur-[140px]" />

        {/* Left translucent ribbon highlight */}
        <svg
          aria-hidden="true"
          viewBox="0 0 420 900"
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 hidden h-full w-[420px] opacity-65 lg:block"
        >
          <defs>
            <linearGradient id="publicLeftRibbonGlow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.2" />
              <stop offset="60%" stopColor="#9f1239" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#070709" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 0 C 160 120, 40 360, 190 540 C 310 685, 160 830, 0 900 L 0 0 Z"
            fill="url(#publicLeftRibbonGlow)"
          />
          <path
            d="M25 0 C 210 160, 50 420, 220 620 C 310 730, 230 850, 90 900"
            fill="none"
            stroke="rgba(244,63,94,0.2)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Bottom-left SVG ECG / Heartbeat Pulse Waveform */}
        <svg
          aria-hidden="true"
          viewBox="0 0 460 110"
          className="absolute bottom-2 left-0 hidden w-[430px] opacity-80 lg:block"
        >
          <defs>
            <linearGradient id="publicEcgWave" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.15" />
              <stop offset="38%" stopColor="#e11d48" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
            </linearGradient>
            <filter id="publicEcgGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path
            d="M0 68 Q 55 68, 92 68 L 106 68 L 116 54 L 128 76 L 142 22 L 158 92 L 172 52 L 184 68 H 235 Q 290 68, 360 95"
            fill="none"
            stroke="url(#publicEcgWave)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#publicEcgGlow)"
          />
        </svg>
      </div>

      {/* 3-Column Centered Layout: Left Branding | Center Glass Card | Right Open Scene */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1400px] items-center gap-10 px-6 py-10 lg:grid-cols-[1fr_minmax(420px,460px)_1fr] lg:gap-8 lg:px-10">
        {/* Left Column: Branding & Value Highlights */}
        <section className="mx-auto w-full max-w-md space-y-8 lg:mx-0 lg:max-w-[340px]">
          <Link to={ROUTES.PUBLIC.HOME} className="group inline-flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_28px_rgba(244,63,94,0.55)] transition-transform group-hover:scale-105">
              <Activity className="h-5 w-5 stroke-[2.3]" />
            </div>
            <div>
              <div className="text-[26px] font-bold leading-none tracking-tight text-white">
                res<span className="text-rose-500">Q</span>
              </div>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                Emergency Response Platform
              </p>
            </div>
          </Link>

          <div>
            <h1 className="text-4xl font-bold leading-[1.12] tracking-tight text-white lg:text-[44px]">
              Be Ready.
              <span className="block">Be Safe.</span>
              <span className="block">
                With <span className="text-rose-500">resQ.</span>
              </span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-zinc-400">
              Instant help. Real-time response.
              <span className="block">A safer tomorrow.</span>
            </p>
          </div>

          <div className="space-y-4 pt-1">
            {FEATURE_HIGHLIGHTS.map(({ title, subtitle, icon: Icon }) => (
              <div key={title} className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.14)]">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-zinc-100">{title}</p>
                  <p className="text-xs text-zinc-400">{subtitle}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Center Floating Frosted Glass Login Card */}
        <section className="relative mx-auto w-full max-w-[460px] overflow-hidden rounded-[28px] border border-white/10 bg-[#0b0b0f]/80 p-7 shadow-[0_25px_70px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:p-9">
          <div className="pointer-events-none absolute -top-16 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-rose-500/20 blur-3xl" />

          {/* Top Language Selector */}
          <div className="relative flex justify-end">
            <button
              type="button"
              onClick={() => setLocale((prev) => (prev === 'English' ? 'English (IN)' : 'English'))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
              title="Display language"
            >
              <Globe className="h-3.5 w-3.5 text-zinc-300" />
              <span>{locale}</span>
              <ChevronDown className="h-3 w-3 text-zinc-400" />
            </button>
          </div>

          {/* Card Header Emblem & Title */}
          <div className="relative mt-1 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-rose-500/30 bg-rose-500/15 shadow-[0_0_30px_rgba(244,63,94,0.35)]">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 shadow-[0_0_20px_rgba(244,63,94,0.5)]">
                <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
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

            <h2 className="mt-4 text-center text-2xl font-bold text-white">
              Sign in to <span className="text-rose-500">resQ</span>
            </h2>
            <p className="mt-1 text-center text-xs text-zinc-400 sm:text-sm">
              Access your account to continue
            </p>
          </div>

          {/* 3-Tab Role Switcher: Citizen | Hospital | Driver */}
          <div className="relative mt-6 grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-1.5">
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = roleHint === tab.value;

              return (
                <button
                  key={tab.value}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setRoleHint(tab.value);
                    setError('');
                  }}
                  aria-pressed={isSelected}
                  className={`relative z-10 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-transparent px-3 py-2.5 text-xs font-medium transition-all disabled:opacity-50 ${
                    isSelected
                      ? 'text-white'
                      : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute inset-0 rounded-xl border border-rose-500/60 bg-rose-500/15 shadow-[0_0_20px_rgba(244,63,94,0.22)] transition-opacity" />
                  )}
                  <Icon className="relative z-10 h-4 w-4" />
                  <span className="relative z-10 leading-tight">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="relative mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="page-enter flex w-full min-w-0 items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.1] px-4 py-3 text-xs leading-5 text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span className="min-w-0 flex-1 break-words">{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-zinc-300"
              >
                Email
              </label>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 transition-colors focus-within:border-rose-500/60">
                <Mail className="h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  id="login-email"
                  required
                  disabled={isSubmitting}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-300"
                >
                  Password
                </label>
                <Link
                  to={ROUTES.PUBLIC.FORGOT_PASSWORD}
                  className="text-xs font-medium text-rose-400 transition-colors hover:text-rose-300"
                >
                  Forgot your password?
                </Link>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 transition-colors focus-within:border-rose-500/60">
                <Lock className="h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  id="login-password"
                  required
                  disabled={isSubmitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="shrink-0 cursor-pointer text-zinc-400 transition-colors hover:text-zinc-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-600 via-rose-500 to-pink-600 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(225,29,72,0.4)] transition-all hover:from-rose-500 hover:to-pink-500 disabled:pointer-events-none disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Signing in…</span>
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </form>

          {/* OAuth Row (Citizen Role) */}
          {roleHint === 'USER' && (
            <SocialAuthButtons compact roleHint={roleHint} onSuccess={finishLogin} onError={setError} />
          )}

          {/* Optional Hospital Staff Sign-In Link when Hospital Role Active */}
          {roleHint === 'HOSPITAL' && (
            <div className="relative mt-5 border-t border-white/10 pt-4 text-center">
              <Link
                to={ROUTES.PUBLIC.HOSPITAL_STAFF_ACCESS}
                className="inline-flex items-center gap-1.5 text-xs text-zinc-400 transition-colors hover:text-rose-300"
              >
                <span>Hospital staff member? Access staff login</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}

          {/* Registration Footer */}
          <p className="relative mt-6 text-center text-xs text-zinc-400">
            Don&apos;t have an account?{' '}
            <Link
              to={registerPath}
              className="inline-flex items-center gap-1 font-medium text-rose-400 transition-colors hover:text-rose-300"
            >
              <span>Register here</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
          </p>
        </section>

        {/* Right spacer column keeping emergency scene clearly visible */}
        <div className="hidden lg:block" aria-hidden="true" />
      </div>
    </main>
  );
};

export default LoginPage;
