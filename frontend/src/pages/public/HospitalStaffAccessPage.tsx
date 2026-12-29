import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { AuthApiError, authApi } from '../../services/authApi';
import { ROUTES } from '../../routes/routePaths';

type AccessMode = 'login' | 'activate' | 'forgot' | 'reset';

const getMode = (params: URLSearchParams, hashParams: URLSearchParams): AccessMode =>
  params.has('activationToken') || hashParams.has('activationToken')
    ? 'activate'
    : params.has('resetToken') || hashParams.has('resetToken')
      ? 'reset'
      : 'login';

export const HospitalStaffAccessPage = () => {
  const [searchParams] = useSearchParams();
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const navigate = useNavigate();
  const { loginHospitalStaff, verifyHospitalStaffMfaLogin, user, logout } = useAuth();
  const [accessToken] = useState(() =>
    searchParams.get('activationToken')
    ?? searchParams.get('resetToken')
    ?? hashParams.get('activationToken')
    ?? hashParams.get('resetToken')
    ?? '',
  );
  const [mode, setMode] = useState<AccessMode>(() => getMode(searchParams, hashParams));
  const [hospitalRegistrationNumber, setHospitalRegistrationNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string; recoveryCodes: string[] } | null>(null);
  const [mfaDisablePassword, setMfaDisablePassword] = useState('');
  const [mfaDisableCode, setMfaDisableCode] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const token = accessToken;
  const usesPassword = (mode === 'login' && !mfaToken) || mode === 'activate' || mode === 'reset';

  useEffect(() => {
    if (accessToken) window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [accessToken]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if ((mode === 'activate' || mode === 'reset') && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        if (mfaToken) {
          await verifyHospitalStaffMfaLogin({ mfaToken, code: mfaCode });
          navigate(ROUTES.HOSPITAL.DASHBOARD, { replace: true });
        } else {
          const result = await loginHospitalStaff({ hospitalRegistrationNumber, email, password });
          if (result.mfaRequired) {
            setMfaToken(result.mfaToken);
            setMessage('Enter the current authenticator code or a one-time recovery code.');
          } else {
            navigate(ROUTES.HOSPITAL.DASHBOARD, { replace: true });
          }
        }
      } else if (mode === 'activate') {
        await authApi.activateHospitalStaff({ token, password });
        setMessage('Your account is active. Sign in with your hospital registration number and email.');
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      } else if (mode === 'forgot') {
        const result = await authApi.requestHospitalStaffPasswordReset({ hospitalRegistrationNumber, email });
        setMessage(result.data.message);
      } else {
        await authApi.resetHospitalStaffPassword({ token, password });
        setMessage('Password updated. You can now sign in.');
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (requestError: unknown) {
      setError(
        requestError instanceof AuthApiError
          ? requestError.message
          : 'We could not complete this request. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const title = {
    login: 'Hospital staff sign in',
    activate: 'Activate your account',
    forgot: 'Reset your password',
    reset: 'Choose a new password',
  }[mode];

  const beginMfaSetup = async () => {
    setError('');
    try {
      const result = await authApi.setupHospitalStaffMfa();
      setMfaSetup(result.data);
      setMessage('');
    } catch (requestError: unknown) {
      setError(requestError instanceof AuthApiError ? requestError.message : 'MFA setup could not be started.');
    }
  };

  const confirmMfaSetup = async () => {
    setError('');
    try {
      await authApi.confirmHospitalStaffMfa(mfaCode);
      await logout();
      setMfaSetup(null);
      setMfaCode('');
      setMessage('MFA is enabled. Sign in again to verify it works.');
    } catch (requestError: unknown) {
      setError(requestError instanceof AuthApiError ? requestError.message : 'MFA setup could not be confirmed.');
    }
  };

  const disableMfa = async () => {
    setError('');
    try {
      await authApi.disableHospitalStaffMfa({ password: mfaDisablePassword, code: mfaDisableCode });
      await logout();
      setMfaDisablePassword('');
      setMfaDisableCode('');
      setMessage('MFA has been disabled. Sign in again to continue.');
    } catch (requestError: unknown) {
      setError(requestError instanceof AuthApiError ? requestError.message : 'MFA could not be disabled.');
    }
  };

  return (
    <main className="min-h-screen bg-[#070709] px-4 py-10 text-zinc-100 flex items-center justify-center">
      <section className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950/80 p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="rounded-xl bg-rose-500/10 p-2.5 text-rose-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-zinc-400">ResQ secure access</p>
            <h1 className="mt-1 text-xl font-semibold">{user?.staffMemberId ? 'Staff security settings' : title}</h1>
          </div>
        </div>

        {!user?.staffMemberId && <form onSubmit={submit} className="space-y-4">
          {(mode === 'login' || mode === 'forgot') && !mfaToken && (
            <label className="block space-y-2 text-sm text-zinc-300">
              <span>Hospital registration number</span>
              <input
                required
                autoComplete="organization"
                value={hospitalRegistrationNumber}
                onChange={(event) => setHospitalRegistrationNumber(event.target.value)}
                className="input-dark h-12 w-full px-3"
              />
            </label>
          )}

          {(mode === 'login' || mode === 'forgot') && !mfaToken && (
            <label className="block space-y-2 text-sm text-zinc-300">
              <span>Work email</span>
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="input-dark h-12 w-full px-3"
              />
            </label>
          )}

          {usesPassword && (
            <label className="block space-y-2 text-sm text-zinc-300">
              <span>{mode === 'login' ? 'Password' : 'New password'}</span>
              <input
                required
                type="password"
                minLength={mode === 'login' ? 1 : 12}
                maxLength={128}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="input-dark h-12 w-full px-3"
              />
            </label>
          )}

          {mode === 'login' && mfaToken && (
            <label className="block space-y-2 text-sm text-zinc-300">
              <span>Authenticator or recovery code</span>
              <input
                required
                autoComplete="one-time-code"
                value={mfaCode}
                onChange={(event) => setMfaCode(event.target.value)}
                className="input-dark h-12 w-full px-3 font-mono"
              />
            </label>
          )}

          {(mode === 'activate' || mode === 'reset') && (
            <label className="block space-y-2 text-sm text-zinc-300">
              <span>Confirm new password</span>
              <input
                required
                type="password"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                className="input-dark h-12 w-full px-3"
              />
              <span className="block text-xs text-zinc-400">Use at least 12 characters, including a letter and a number.</span>
            </label>
          )}

          {error && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{message}</p>}

          <button
            type="submit"
            disabled={isSubmitting || ((mode === 'activate' || mode === 'reset') && !token)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose-600 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <>{mode === 'login' ? mfaToken ? 'Verify and sign in' : 'Sign in' : mode === 'forgot' ? 'Send reset link' : mode === 'activate' ? 'Activate account' : 'Save new password'}<ArrowRight className="h-4 w-4" /></>}
          </button>
        </form>}

        {!user?.staffMemberId && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
          {mode === 'login' ? (
            mfaToken ? (
              <button type="button" onClick={() => { setMfaToken(''); setMfaCode(''); setMessage(''); }} className="hover:text-rose-300">
                Use another account
              </button>
            ) : (
              <>
                <button type="button" onClick={() => { setError(''); setMessage(''); setMode('forgot'); }} className="hover:text-rose-300">Forgot password?</button>
                <Link to="/login" className="hover:text-rose-300">Regular sign in</Link>
              </>
            )
          ) : mode === 'forgot' ? (
            <button type="button" onClick={() => { setError(''); setMessage(''); setMode('login'); }} className="hover:text-rose-300">Back to staff sign in</button>
          ) : null}
        </div>}

        {user?.staffMemberId && (
          <section id="security" className="mt-6 border-t border-white/10 pt-5">
            {error && <p role="alert" className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
            {message && <p role="status" className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">{message}</p>}
            <h2 className="text-sm font-semibold text-white">Multi-factor authentication</h2>
            <p className="mt-1 text-xs text-zinc-400">
              {user.mfaEnabled ? 'TOTP verification is enabled for your staff account.' : 'Add an authenticator app as a second sign-in factor.'}
            </p>
            {!user.mfaEnabled && !mfaSetup && (
              <button type="button" onClick={() => void beginMfaSetup()} className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/15">
                Set up authenticator
              </button>
            )}
            {mfaSetup && (
              <div className="mt-3 space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-xs text-zinc-300">Add this secret to your authenticator app, then enter its current six-digit code.</p>
                <code className="block break-all rounded-lg bg-black/30 p-2 text-xs text-rose-200">{mfaSetup.secret}</code>
                <details className="text-xs text-zinc-400">
                  <summary className="cursor-pointer">Show setup URI</summary>
                  <code className="mt-2 block break-all">{mfaSetup.otpauthUri}</code>
                </details>
                <div className="grid grid-cols-2 gap-2 font-mono text-[10px] text-zinc-300">
                  {mfaSetup.recoveryCodes.map((code) => <code key={code}>{code}</code>)}
                </div>
                <input aria-label="6-digit MFA code" value={mfaCode} onChange={(event) => setMfaCode(event.target.value)} inputMode="numeric" maxLength={6} placeholder="6-digit code" className="input-dark h-10 w-full px-3 font-mono" />
                <button type="button" onClick={() => void confirmMfaSetup()} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white">Confirm and enable</button>
              </div>
            )}
            {user.mfaEnabled && (
              <div className="mt-3 space-y-2">
                <input aria-label="Current password" type="password" autoComplete="current-password" value={mfaDisablePassword} onChange={(event) => setMfaDisablePassword(event.target.value)} placeholder="Current password" className="input-dark h-10 w-full px-3 text-sm" />
                <input aria-label="Authenticator or recovery code" value={mfaDisableCode} onChange={(event) => setMfaDisableCode(event.target.value)} placeholder="Authenticator or recovery code" className="input-dark h-10 w-full px-3 text-sm" />
                <button type="button" onClick={() => void disableMfa()} className="rounded-lg border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/10">Disable MFA</button>
              </div>
            )}
          </section>
        )}
      </section>
    </main>
  );
};

export default HospitalStaffAccessPage;
