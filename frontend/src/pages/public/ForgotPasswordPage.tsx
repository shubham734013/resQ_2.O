import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { ROUTES } from '../../routes/routePaths';
import { authApi, AuthApiError } from '../../services/authApi';

type Step = 'email' | 'otp' | 'password' | 'success';

export const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetSessionToken, setResetSessionToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const formatSendError = (err: unknown): string => {
    if (err instanceof AuthApiError) {
      if (err.code === 'OTP_COOLDOWN' || err.code === 'RATE_LIMITED') {
        return err.message;
      }
      if (err.code === 'EMAIL_QUOTA_EXCEEDED') {
        return 'Our email service is temporarily at capacity. Please try again in a few minutes.';
      }
      if (err.code === 'EMAIL_DELIVERY_FAILED') {
        return 'We could not deliver the verification email right now. Please try again shortly.';
      }
      return err.message;
    }
    return 'We could not send the verification code. Please try again soon.';
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || submitting) return;
    setSubmitting(true);
    setError('');
    setInfo('');
    try {
      const res = await authApi.forgotPassword({ email: trimmedEmail });
      setCooldownSeconds(res.data.cooldownSeconds ?? 60);
      setOtp('');
      setStep('otp');
      setInfo('If an account exists for this email, a 6-digit verification code has been sent (valid for 5 minutes).');
    } catch (err) {
      setError(formatSendError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || cooldownSeconds > 0 || resending) return;
    setResending(true);
    setError('');
    setInfo('');
    try {
      const res = await authApi.forgotPassword({ email: trimmedEmail });
      setCooldownSeconds(res.data.cooldownSeconds ?? 60);
      setOtp('');
      setInfo('A new 6-digit verification code has been sent. Any previous code is now invalid.');
    } catch (err) {
      setError(formatSendError(err));
    } finally {
      setResending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6 || submitting) {
      setError('Please enter the 6-digit verification code from your email.');
      return;
    }
    setSubmitting(true);
    setError('');
    setInfo('');
    try {
      const res = await authApi.verifyResetOtp({ email: email.trim(), otp: cleanOtp });
      setResetSessionToken(res.data.resetSessionToken);
      setStep('password');
    } catch (err) {
      if (err instanceof AuthApiError) {
        setError(err.message);
      } else {
        setError('Unable to verify the code. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Your password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (!resetSessionToken) {
      setError('Your verification session expired. Please request a new code.');
      setStep('email');
      return;
    }
    setSubmitting(true);
    try {
      await authApi.resetPassword({ resetSessionToken, password });
      setStep('success');
    } catch (err) {
      if (err instanceof AuthApiError) {
        setError(err.message);
        if (err.code === 'INVALID_RESET_TOKEN') {
          setResetSessionToken('');
        }
      } else {
        setError('We could not update your password. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const passwordStrength = password.length === 0 ? 0 : password.length < 8 ? 1 : password.length < 12 ? 2 : 3;
  const strengthColors = ['transparent', '#f43f5e', '#f59e0b', '#10b981'];
  const strengthLabels = ['', 'Weak', 'Fair', 'Strong'];

  return (
    <main className="min-h-screen mesh-bg flex items-center justify-center p-4 sm:p-6 font-sans">
      {/* Background decorative rings */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[600px] w-[600px] rounded-full opacity-[0.04]"
          style={{ background: 'radial-gradient(circle, #f43f5e 0%, transparent 70%)' }}
        />
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[360px] w-[360px] rounded-full opacity-[0.06]"
          style={{ background: 'radial-gradient(circle, #f43f5e 0%, transparent 70%)' }}
        />
      </div>

      <div className="relative w-full max-w-md page-enter">
        {/* Logo wordmark */}
        <div className="flex items-center gap-3 mb-8 sm:mb-10">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)', boxShadow: '0 4px 16px rgba(244,63,94,0.35)' }}
          >
            <Shield className="h-4.5 w-4.5 text-white" strokeWidth={2.5} />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">ResQ</p>
            <p className="text-[10px] tracking-widest uppercase" style={{ color: 'var(--text-tertiary)' }}>Account Recovery</p>
          </div>
        </div>

        {/* Auth Card */}
        <div
          className="rounded-2xl p-6 sm:p-10"
          style={{
            background: 'rgba(255,255,255,0.025)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 0 0 1px rgba(255,255,255,0.04), 0 24px 64px rgba(0,0,0,0.6)',
          }}
        >
          {/* Step Progress Indicator */}
          {step !== 'success' && (
            <div className="flex items-center gap-2 mb-6" aria-label="Recovery steps">
              {(['email', 'otp', 'password'] as const).map((s, idx) => {
                const activeIdx = step === 'email' ? 0 : step === 'otp' ? 1 : 2;
                const completed = idx < activeIdx;
                const current = idx === activeIdx;
                return (
                  <div
                    key={s}
                    className="h-1 flex-1 rounded-full transition-all duration-300"
                    style={{
                      background: current
                        ? '#f43f5e'
                        : completed
                          ? 'rgba(16,185,129,0.75)'
                          : 'rgba(255,255,255,0.10)',
                    }}
                  />
                );
              })}
            </div>
          )}

          {step === 'success' ? (
            <div className="text-center py-4">
              <div
                className="mx-auto mb-6 h-14 w-14 rounded-2xl flex items-center justify-center"
                style={{ background: 'var(--emerald-dim)', border: '1px solid rgba(16,185,129,0.20)' }}
              >
                <CheckCircle2 className="h-7 w-7" style={{ color: '#34d399' }} />
              </div>

              <h1 className="text-2xl font-light tracking-tight text-white mb-3">
                Password updated
              </h1>
              <p className="text-sm leading-relaxed mb-2" style={{ color: 'var(--text-secondary)' }}>
                Your password has been reset and all previous active sessions have been signed out for your security.
              </p>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={() => navigate(ROUTES.PUBLIC.LOGIN)}
                  className="w-full h-12 rounded-xl text-sm font-semibold text-white transition-all"
                  style={{
                    background: 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                    boxShadow: '0 4px 20px rgba(244,63,94,0.30)',
                  }}
                >
                  Sign in with new password
                </button>
              </div>
            </div>
          ) : step === 'email' ? (
            <>
              <div className="mb-7">
                <div
                  className="mb-5 h-12 w-12 rounded-2xl flex items-center justify-center"
                  style={{ background: 'rgba(244,63,94,0.10)', border: '1px solid rgba(244,63,94,0.18)' }}
                >
                  <KeyRound className="h-5 w-5" style={{ color: '#f43f5e' }} />
                </div>
                <h1 className="text-2xl font-light tracking-tight text-white mb-2">
                  Reset your password
                </h1>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Enter your ResQ email address. We will send you a 6-digit verification code valid for 5 minutes.
                </p>
              </div>

              <form onSubmit={handleSendOtp} className="space-y-5">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl px-4 py-3 text-sm leading-relaxed"
                    style={{
                      background: 'var(--crimson-dim)',
                      border: '1px solid rgba(244,63,94,0.20)',
                      color: '#fb7185',
                    }}
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-2">
                  <label htmlFor="forgot-email" className="block text-xs font-semibold tracking-wide uppercase" style={{ color: 'var(--text-tertiary)' }}>
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none"
                      style={{ color: 'var(--text-tertiary)' }}
                    />
                    <input
                      id="forgot-email"
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="input-dark h-12 w-full pl-11 pr-4 text-sm"
                      style={{ borderRadius: '10px' }}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !email.trim()}
                  className="w-full h-12 rounded-xl text-sm font-semibold text-white transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    background: submitting || !email.trim()
                      ? 'rgba(244,63,94,0.40)'
                      : 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                    boxShadow: submitting || !email.trim() ? 'none' : '0 4px 20px rgba(244,63,94,0.30)',
                  }}
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      Sending code…
                    </>
                  ) : (
                    'Send verification code'
                  )}
                </button>

                <div className="text-center pt-1">
                  <Link
                    to={ROUTES.PUBLIC.LOGIN}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors duration-150"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to sign in
                  </Link>
                </div>
              </form>
            </>
          ) : step === 'otp' ? (
            <>
              <div className="mb-7">
                <div
                  className="mb-5 h-12 w-12 rounded-2xl flex items-center justify-center"
                  style={{ background: 'rgba(244,63,94,0.10)', border: '1px solid rgba(244,63,94,0.18)' }}
                >
                  <ShieldCheck className="h-5 w-5" style={{ color: '#f43f5e' }} />
                </div>
                <h1 className="text-2xl font-light tracking-tight text-white mb-2">
                  Enter verification code
                </h1>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Enter the 6-digit code sent to <span className="font-semibold text-white">{email.trim()}</span>. You have up to 3 attempts within 5 minutes.
                </p>
              </div>

              <form onSubmit={handleVerifyOtp} className="space-y-5">
                {info && !error && (
                  <div
                    className="rounded-xl px-4 py-3 text-xs leading-relaxed"
                    style={{
                      background: 'rgba(16,185,129,0.08)',
                      border: '1px solid rgba(16,185,129,0.20)',
                      color: '#6ee7b7',
                    }}
                  >
                    {info}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl px-4 py-3 text-sm leading-relaxed"
                    style={{
                      background: 'var(--crimson-dim)',
                      border: '1px solid rgba(244,63,94,0.20)',
                      color: '#fb7185',
                    }}
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-2">
                  <label htmlFor="forgot-otp" className="block text-xs font-semibold tracking-wide uppercase" style={{ color: 'var(--text-tertiary)' }}>
                    6-Digit Verification Code
                  </label>
                  <input
                    id="forgot-otp"
                    required
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="input-dark h-14 w-full px-4 text-center text-2xl font-mono tracking-[0.5em]"
                    style={{ borderRadius: '10px' }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otp.length !== 6}
                  className="w-full h-12 rounded-xl text-sm font-semibold text-white transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    background: submitting || otp.length !== 6
                      ? 'rgba(244,63,94,0.40)'
                      : 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                    boxShadow: submitting || otp.length !== 6 ? 'none' : '0 4px 20px rgba(244,63,94,0.30)',
                  }}
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      Verifying…
                    </>
                  ) : (
                    'Verify code'
                  )}
                </button>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={cooldownSeconds > 0 || resending}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ color: cooldownSeconds > 0 ? 'var(--text-tertiary)' : '#fb7185' }}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {cooldownSeconds > 0 ? `Resend code in ${cooldownSeconds}s` : 'Resend code'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep('email');
                      setError('');
                      setInfo('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
                    style={{ color: 'var(--text-tertiary)' }}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Change email
                  </button>
                </div>
              </form>
            </>
          ) : (
            <>
              <div className="mb-7">
                <div
                  className="mb-5 h-12 w-12 rounded-2xl flex items-center justify-center"
                  style={{ background: 'rgba(244,63,94,0.10)', border: '1px solid rgba(244,63,94,0.18)' }}
                >
                  <Lock className="h-5 w-5" style={{ color: '#f43f5e' }} />
                </div>
                <h1 className="text-2xl font-light tracking-tight text-white mb-2">
                  Choose a new password
                </h1>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Code verified for <span className="font-semibold text-white">{email.trim()}</span>. Set a strong new password below.
                </p>
              </div>

              <form onSubmit={handleResetPassword} className="space-y-5">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl px-4 py-3 text-sm leading-relaxed"
                    style={{
                      background: 'var(--crimson-dim)',
                      border: '1px solid rgba(244,63,94,0.20)',
                      color: '#fb7185',
                    }}
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-2">
                  <label htmlFor="forgot-new-password" className="overline block">New password</label>
                  <div className="relative">
                    <input
                      id="forgot-new-password"
                      required
                      type={showPassword ? 'text' : 'password'}
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Use 8 or more characters"
                      className="input-dark h-12 w-full px-4 pr-12 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 transition-colors"
                      style={{ color: 'var(--text-tertiary)' }}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex gap-1 flex-1">
                        {[1, 2, 3].map((level) => (
                          <div
                            key={level}
                            className="h-1 flex-1 rounded-full transition-all duration-300"
                            style={{
                              background: passwordStrength >= level ? strengthColors[passwordStrength] : 'rgba(255,255,255,0.08)',
                            }}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-medium" style={{ color: strengthColors[passwordStrength] }}>
                        {strengthLabels[passwordStrength]}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label htmlFor="forgot-confirm-password" className="overline block">Confirm new password</label>
                  <div className="relative">
                    <input
                      id="forgot-confirm-password"
                      required
                      type={showConfirm ? 'text' : 'password'}
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="input-dark h-12 w-full px-4 pr-12 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 transition-colors"
                      style={{ color: 'var(--text-tertiary)' }}
                      aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || password.length < 8 || !confirmPassword}
                  className="w-full h-12 rounded-xl text-sm font-semibold text-white transition-all duration-200 flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    background: submitting || password.length < 8 || !confirmPassword
                      ? 'rgba(244,63,94,0.40)'
                      : 'linear-gradient(135deg, #f43f5e 0%, #e11d48 100%)',
                    boxShadow: submitting || password.length < 8 || !confirmPassword ? 'none' : '0 4px 20px rgba(244,63,94,0.30)',
                  }}
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      Updating password…
                    </>
                  ) : (
                    'Update password'
                  )}
                </button>
              </form>
            </>
          )}
        </div>
        {/* Footer note */}
        <p className="mt-8 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          ResQ · Identity &amp; Security · Encrypted session recovery
        </p>
      </div>
    </main>
  );
};
