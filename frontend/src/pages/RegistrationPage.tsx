import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ShieldCheck,
  User,
  Building2,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  MapPin,
  Loader2,
  Check,
  AlertCircle,
  Navigation,
  Mail,
  Lock,
  LogIn,
  Phone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthApiError } from '../services/authApi';
import type {
  AmbulanceDriverRegistrationRequest,
  AuthUser,
  HospitalRegistrationRequest,
  UserRegistrationRequest,
} from '../types/auth';
import { ROUTES, ROLE_HOMES } from '../routes/routePaths';
import { SocialAuthButtons } from '../components/auth/SocialAuthButtons';

export type RegistrationKind = 'user' | 'hospital' | 'ambulance-driver';

export interface RegistrationPageProps {
  kind?: RegistrationKind;
}

interface FormState {
  // Step 1: Base Identity & Security
  name: string;
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;

  // Step 2: Emergency Contact, Geo & Organization Details
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  address: string;
  city: string;
  state: string;
  country: string;

  // Organization specifics
  registrationNumber: string;
  hospitalType: string;
  services: string;
  capabilities: string;
  serviceType: string;
  licenseNumber: string;
  providerId: string;
  assignedAmbulanceId: string;
}

const initialForm: FormState = {
  name: '',
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  phone: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  address: '',
  city: 'Jaipur',
  state: 'Rajasthan',
  country: 'India',
  registrationNumber: '',
  hospitalType: 'Trauma and emergency care hospital',
  services: 'Emergency care, intensive care, heart care',
  capabilities: 'Level 1 Trauma, Cath Lab, 24/7 ER',
  serviceType: 'Private Advanced Life Support (ALS)',
  licenseNumber: '',
  providerId: '',
  assignedAmbulanceId: '',
};

const splitList = (value: string): string[] =>
  value.split(',').map((item) => item.trim()).filter(Boolean);

const getErrorMessage = (error: unknown): string => {
  if (error instanceof AuthApiError) {
    if (error.code === 'EMAIL_ALREADY_EXISTS') return 'An account with this email already exists.';
    if (error.code === 'PHONE_ALREADY_EXISTS') return 'An account with this phone number already exists.';
    if (error.code === 'REGISTRATION_NUMBER_ALREADY_EXISTS') return 'This sign-up number is already in use.';
    if (error.code === 'LICENSE_NUMBER_ALREADY_EXISTS') return 'This license number is already in use.';
    if (error.code === 'PROVIDER_NOT_FOUND') return 'We could not find this ambulance service.';
    if (error.code === 'PROVIDER_NOT_OPERATIONAL') return 'This ambulance service is not approved yet. Please contact ResQ support.';
    if (error.code === 'AMBULANCE_NOT_FOUND') return 'We could not find this ambulance under this service.';
    if (error.code === 'VALIDATION_ERROR') return 'Some details are missing or not right. Please check them.';
    if (error.status === 404) return 'We could not complete your sign-up. Please try again later.';
    if (error.status === 400 || error.status === 409 || error.status === 422) {
      return 'Some details are missing or already in use. Please check them and try again.';
    }
    if (error.status >= 500) return 'ResQ is not working right now. Please try again.';
  }
  return 'We could not sign you up. Check your details and try again.';
};

const calculateStrength = (password: string) => {
  let score = 0;
  if (!password) return 0;
  if (password.length >= 8) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password) || password.length >= 12) score++;
  return score;
};

const strengthLabels = ['No password', 'Weak', 'Fair', 'Good', 'Strong'];
const strengthColors = [
  'bg-zinc-700',
  'bg-rose-500 shadow-rose-500/50',
  'bg-amber-500 shadow-amber-500/50',
  'bg-blue-500 shadow-blue-500/50',
  'bg-emerald-500 shadow-emerald-500/50',
];

export const RegistrationPage = ({ kind: propKind }: RegistrationPageProps) => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [kindSelection, setKindSelection] = useState<{
    forProp?: RegistrationKind;
    roleGroup: 'citizen' | 'responder';
    kind: RegistrationKind;
  } | null>(null);

  const selectedRoleGroup: 'citizen' | 'responder' =
    kindSelection && kindSelection.forProp === propKind
      ? kindSelection.roleGroup
      : propKind && propKind !== 'user'
        ? 'responder'
        : 'citizen';

  const activeKind: RegistrationKind =
    kindSelection && kindSelection.forProp === propKind
      ? kindSelection.kind
      : propKind || 'user';

  const updateKindSelection = (roleGroup: 'citizen' | 'responder', kind: RegistrationKind) => {
    setKindSelection({ forProp: propKind, roleGroup, kind });
  };

  // Step 1 (Account & Credentials) vs Step 2 (Emergency Profile & Geo-Access)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Form State
  const [form, setForm] = useState<FormState>(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdUser, setCreatedUser] = useState<AuthUser | null>(null);

  // Geolocation Permission State
  const [geoStatus, setGeoStatus] = useState<'idle' | 'detecting' | 'granted' | 'denied'>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const update = (field: keyof FormState, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  // Geolocation trigger
  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('denied');
      return;
    }
    setGeoStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus('granted');
      },
      () => {
        setGeoStatus('denied');
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  };

  // Step 1 Validation & Proceed
  const handleProceedToStep2 = () => {
    setError('');
    const nameField = activeKind === 'ambulance-driver' ? form.fullName : form.name;
    if (!nameField.trim()) {
      setError('Enter your full name or your group’s name.');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      setError('Enter a working email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Your password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('The passwords do not match. Please check them.');
      return;
    }
    setCurrentStep(2);
  };

  const handleBackToStep1 = () => {
    setError('');
    setCurrentStep(1);
  };

  // Payload Builders
  const buildUserPayload = (): UserRegistrationRequest => ({
    name: form.name.trim(),
    email: form.email.trim(),
    password: form.password,
    phone: form.phone.trim(),
    address: form.address.trim() || undefined,
    city: form.city.trim() || undefined,
    state: form.state.trim() || undefined,
    country: form.country.trim() || undefined,
  });

  const buildHospitalPayload = (): HospitalRegistrationRequest => ({
    ...buildUserPayload(),
    registrationNumber: form.registrationNumber.trim(),
    hospitalType: form.hospitalType.trim(),
    services: splitList(form.services),
    capabilities: splitList(form.capabilities),
  });

  const buildDriverPayload = (): AmbulanceDriverRegistrationRequest => ({
    email: form.email.trim(),
    password: form.password,
    phone: form.phone.trim(),
    fullName: form.fullName.trim(),
    licenseNumber: form.licenseNumber.trim(),
    assignedAmbulanceId: form.assignedAmbulanceId.trim() || undefined,
    address: form.address.trim() || undefined,
    city: form.city.trim() || undefined,
    state: form.state.trim() || undefined,
    country: form.country.trim() || undefined,
  });

  // Final Form Submission
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setCreatedUser(null);

    if (!form.phone.trim()) {
      setError('Enter a phone number.');
      return;
    }

    if (activeKind === 'ambulance-driver') {
      if (!form.licenseNumber.trim()) {
        setError('Enter the driver’s license number.');
        return;
      }
    }

    if (activeKind === 'hospital' && !form.registrationNumber.trim()) {
      setError('Enter the hospital registration number.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (activeKind === 'user') {
        await register.user(buildUserPayload());
        navigate('/', { replace: true });
        return;
      }

      let user: AuthUser;
      if (activeKind === 'hospital') user = await register.hospital(buildHospitalPayload());
      else user = await register.ambulanceDriver(buildDriverPayload());

      setCreatedUser(user);
      setForm(initialForm);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordScore = calculateStrength(form.password);

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#070709] px-5 py-10 font-sans text-zinc-100 antialiased selection:bg-rose-500/20 selection:text-rose-200 sm:px-8 sm:py-14">
      {/* Ambient Obsidian Glows, Left/Right Mesh Curves & Edge ECG Waveforms */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-8 h-[720px] w-[960px] -translate-x-1/2 rounded-full opacity-[0.07]"
          style={{
            background: 'radial-gradient(circle, #f43f5e 0%, #be123c 32%, transparent 70%)',
          }}
        />
        <div className="absolute -left-28 top-12 h-80 w-80 rounded-full bg-rose-600/15 blur-[130px]" />
        <div className="absolute -right-28 bottom-12 h-80 w-80 rounded-full bg-rose-600/12 blur-[130px]" />

        {/* Subtle sweeping rose ribbons top-left and bottom-left */}
        <svg
          aria-hidden="true"
          viewBox="0 0 360 900"
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 hidden h-full w-80 opacity-60 lg:block"
        >
          <path
            d="M0 0 C 170 110, 40 310, 175 490 C 275 630, 145 810, 0 900"
            fill="none"
            stroke="rgba(244,63,94,0.22)"
            strokeWidth="1.4"
          />
          <path
            d="M0 640 C 130 690, 210 780, 140 900"
            fill="none"
            stroke="rgba(244,63,94,0.18)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Left Edge ECG / Heartbeat Trace */}
        <svg
          aria-hidden="true"
          viewBox="0 0 340 80"
          className="absolute left-0 top-1/2 hidden w-[320px] -translate-y-1/2 opacity-75 md:block"
        >
          <defs>
            <linearGradient id="regLeftPulse" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.15" />
              <stop offset="45%" stopColor="#fb7185" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0 44 H92 L106 44 L118 28 L130 56 L144 12 L158 70 L170 36 L182 44 H340"
            fill="none"
            stroke="url(#regLeftPulse)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Right Edge ECG / Heartbeat Trace */}
        <svg
          aria-hidden="true"
          viewBox="0 0 340 80"
          className="absolute right-0 top-1/2 hidden w-[320px] -translate-y-1/2 opacity-75 md:block"
        >
          <defs>
            <linearGradient id="regRightPulse" x1="1" y1="0" x2="0" y2="0">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.15" />
              <stop offset="45%" stopColor="#fb7185" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M340 44 H248 L234 44 L222 28 L210 56 L196 12 L182 70 L170 36 L158 44 H0"
            fill="none"
            stroke="url(#regRightPulse)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Top Navigation Header */}
      <header className="relative z-10 mb-6 flex w-full max-w-[540px] items-center justify-between gap-4 px-1">
        <Link to={ROUTES.PUBLIC.HOME} className="group flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_24px_rgba(244,63,94,0.5)] transition-transform group-hover:scale-105">
            <Activity className="h-4 w-4 stroke-[2.3]" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">
            Res<span className="text-rose-500">Q</span>
          </span>
        </Link>

        <p className="text-xs text-zinc-400 sm:text-sm">
          Have an account?{' '}
          <Link
            to={ROUTES.PUBLIC.LOGIN}
            className="font-medium text-white underline decoration-white/30 underline-offset-4 transition-colors hover:text-rose-400 hover:decoration-rose-400"
          >
            Sign In
          </Link>
        </p>
      </header>

      {/* Main Centered Glass Registration Card */}
      <section className="relative z-10 w-full max-w-[540px] overflow-hidden rounded-[28px] border border-white/10 bg-[#0b0a0e]/85 p-7 shadow-[0_25px_80px_rgba(0,0,0,0.9)] backdrop-blur-2xl sm:p-10">
        {/* Subtle edge rim highlights */}
        <div className="pointer-events-none absolute -top-20 left-1/2 h-32 w-60 -translate-x-1/2 rounded-full bg-rose-500/15 blur-3xl" />

        {/* Card Header & 2-Step Indicator */}
        <div className="relative mb-8 text-center">
          <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-400">
            Sign up safely
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Join ResQ
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
            Make an account to ask for emergency help or join the ResQ care team.
          </p>

          {/* 2-Step Progress Indicator */}
          <div className="mt-6 flex items-center justify-center gap-3 sm:gap-4">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-bold transition-all ${
                  currentStep === 1
                    ? 'bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_18px_rgba(244,63,94,0.45)]'
                    : 'bg-emerald-500 text-white shadow-[0_0_14px_rgba(16,185,129,0.4)]'
                }`}
              >
                {currentStep === 2 ? <Check className="h-3.5 w-3.5 stroke-[2.6]" /> : '1'}
              </span>
              <span
                className={`text-xs font-medium sm:text-sm ${
                  currentStep === 1 ? 'text-white' : 'text-zinc-400'
                }`}
              >
                Account details
              </span>
            </div>

            <div className="h-px w-10 bg-white/15 sm:w-12" />

            <div className="flex items-center gap-2">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-bold transition-all ${
                  currentStep === 2
                    ? 'bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_18px_rgba(244,63,94,0.45)]'
                    : 'border border-white/15 bg-white/[0.04] text-zinc-400'
                }`}
              >
                2
              </span>
              <span
                className={`text-xs font-medium sm:text-sm ${
                  currentStep === 2 ? 'text-white' : 'text-zinc-400'
                }`}
              >
                Emergency details
              </span>
            </div>
          </div>
        </div>

        {/* Inline Error Banner */}
        {error && (
          <div
            role="alert"
            className="page-enter mb-6 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/[0.1] px-4 py-3 text-xs leading-5 text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span className="min-w-0 flex-1 break-words">{error}</span>
          </div>
        )}

        {/* Success Banner */}
        {createdUser ? (
          <div className="page-enter rounded-2xl border border-emerald-500/30 bg-white/[0.03] p-8 text-center">
            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 className="mb-2 text-xl font-semibold text-white">Sign-up sent</h2>
            <p className="mx-auto mb-8 max-w-md text-sm leading-relaxed text-zinc-300">
              {createdUser.accountStatus === 'PENDING'
                ? 'The ResQ team will check your account. We will let you know when it is approved.'
                : 'Your account is ready. You can now sign in to ResQ.'}
            </p>
            <Link
              to={ROUTES.PUBLIC.LOGIN}
              className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-rose-700 via-rose-600 to-rose-500 px-8 py-3 text-sm font-medium text-white shadow-[0_10px_30px_rgba(225,29,72,0.35)] transition-all hover:from-rose-600 hover:to-rose-400"
            >
              Sign in
            </Link>
          </div>
        ) : (
          <>
            {/* ─── STEP 1: ACCOUNT TYPE & CREDENTIALS ──────────────────────── */}
            {currentStep === 1 && (
              <div className="page-enter space-y-6">
                {/* Account Type Cards */}
                <div>
                  <p className="mb-3 block text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                    Choose your account type
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Person Card */}
                    <button
                      type="button"
                      onClick={() => updateKindSelection('citizen', 'user')}
                      className={`relative cursor-pointer rounded-2xl p-4 text-left transition-all sm:p-5 ${
                        selectedRoleGroup === 'citizen'
                          ? 'border border-rose-500/70 bg-rose-950/25 shadow-[0_0_25px_rgba(244,63,94,0.18)]'
                          : 'border border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                            selectedRoleGroup === 'citizen'
                              ? 'border border-rose-400/50 bg-rose-600/85 text-white shadow-[0_0_16px_rgba(244,63,94,0.4)]'
                              : 'border border-white/10 bg-white/[0.05] text-zinc-400'
                          }`}
                        >
                          <User className="h-4 w-4" />
                        </div>
                        {selectedRoleGroup === 'citizen' && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.5)]">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h2 className="mt-3 text-sm font-semibold text-white">Person</h2>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                        Ask for help with one tap, tell someone you trust, and follow your care.
                      </p>
                    </button>

                    {/* Care team or service Card */}
                    <button
                      type="button"
                      onClick={() =>
                        updateKindSelection('responder', activeKind === 'user' ? 'hospital' : activeKind)
                      }
                      className={`relative cursor-pointer rounded-2xl p-4 text-left transition-all sm:p-5 ${
                        selectedRoleGroup === 'responder'
                          ? 'border border-rose-500/70 bg-rose-950/25 shadow-[0_0_25px_rgba(244,63,94,0.18)]'
                          : 'border border-white/10 bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                            selectedRoleGroup === 'responder'
                              ? 'border border-rose-400/50 bg-rose-600/85 text-white shadow-[0_0_16px_rgba(244,63,94,0.4)]'
                              : 'border border-white/10 bg-white/[0.05] text-zinc-400'
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4" />
                        </div>
                        {selectedRoleGroup === 'responder' && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.5)]">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <h2 className="mt-3 text-sm font-semibold text-white">Care team or service</h2>
                      <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                        Hospitals, ambulance teams, and emergency helpers.
                      </p>
                    </button>
                  </div>

                  {/* Care Team Sub-Role Selector (Hospital | Driver only — never ADMIN) */}
                  {selectedRoleGroup === 'responder' && (
                    <div className="page-enter mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                      <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        Choose your care team role
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => updateKindSelection('responder', 'hospital')}
                          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all ${
                            activeKind === 'hospital'
                              ? 'border-rose-500/60 bg-rose-500/15 text-white shadow-[0_0_16px_rgba(244,63,94,0.18)]'
                              : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                          }`}
                        >
                          <Building2 className="h-3.5 w-3.5 text-rose-400" />
                          <span>Hospital</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => updateKindSelection('responder', 'ambulance-driver')}
                          className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition-all ${
                            activeKind === 'ambulance-driver'
                              ? 'border-rose-500/60 bg-rose-500/15 text-white shadow-[0_0_16px_rgba(244,63,94,0.18)]'
                              : 'border-white/10 bg-white/[0.02] text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                          }`}
                        >
                          <Navigation className="h-3.5 w-3.5 text-rose-400" />
                          <span>Driver</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Form Fields */}
                <div className="space-y-4">
                  {/* Your Full Name */}
                  <div>
                    <label
                      htmlFor="reg-fullname"
                      className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                    >
                      {activeKind === 'ambulance-driver'
                        ? 'Full name as shown on license'
                        : activeKind === 'hospital'
                          ? 'Hospital or care center name'
                          : 'Your full name'}
                    </label>
                    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors focus-within:border-rose-500/60">
                      <User className="h-4 w-4 shrink-0 text-zinc-400" />
                      <input
                        id="reg-fullname"
                        required
                        type="text"
                        value={activeKind === 'ambulance-driver' ? form.fullName : form.name}
                        onChange={(e) =>
                          update(
                            activeKind === 'ambulance-driver' ? 'fullName' : 'name',
                            e.target.value,
                          )
                        }
                        placeholder={
                          activeKind === 'hospital' ? 'e.g. City Care Hospital' : 'e.g. Sam Patel'
                        }
                        className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                    >
                      Email
                    </label>
                    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors focus-within:border-rose-500/60">
                      <Mail className="h-4 w-4 shrink-0 text-zinc-400" />
                      <input
                        id="reg-email"
                        required
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(e) => update('email', e.target.value)}
                        placeholder="you@resq-domain.org"
                        className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Password & Confirm Password (2-column) */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-password"
                        className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                      >
                        Password
                      </label>
                      <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 transition-colors focus-within:border-rose-500/60">
                        <Lock className="h-4 w-4 shrink-0 text-zinc-400" />
                        <input
                          id="reg-password"
                          required
                          minLength={8}
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={form.password}
                          onChange={(e) => update('password', e.target.value)}
                          placeholder="At least 8 characters"
                          className="w-full min-w-0 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="shrink-0 cursor-pointer text-zinc-400 transition-colors hover:text-zinc-200"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      {form.password && (
                        <div className="mt-2 space-y-1">
                          <div className="grid grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((seg) => (
                              <div
                                key={seg}
                                className={`h-1 rounded-full transition-all duration-300 ${
                                  passwordScore >= seg ? strengthColors[passwordScore] : 'bg-white/[0.08]'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                            <span>Strength:</span>
                            <span className="font-semibold text-zinc-200">
                              {strengthLabels[passwordScore]}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="reg-confirm-password"
                        className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                      >
                        Type your password again
                      </label>
                      <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 transition-colors focus-within:border-rose-500/60">
                        <Lock className="h-4 w-4 shrink-0 text-zinc-400" />
                        <input
                          id="reg-confirm-password"
                          required
                          minLength={8}
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={form.confirmPassword}
                          onChange={(e) => update('confirmPassword', e.target.value)}
                          placeholder="Type password again"
                          className="w-full min-w-0 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          className="shrink-0 cursor-pointer text-zinc-400 transition-colors hover:text-zinc-200"
                          aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                        >
                          {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>

                      {form.confirmPassword && (
                        <p
                          className={`mt-1.5 font-mono text-[11px] ${
                            form.password === form.confirmPassword ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {form.password === form.confirmPassword
                            ? '✓ Passwords match'
                            : '✕ Passwords do not match'}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Primary Step 1 CTA */}
                <button
                  type="button"
                  onClick={handleProceedToStep2}
                  className="mt-2 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-700 via-rose-600 to-rose-500 py-3.5 text-sm font-medium text-white shadow-[0_10px_30px_rgba(225,29,72,0.35)] transition-all hover:from-rose-600 hover:to-rose-400"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Next: emergency details</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                {/* OAuth Row (Person / Citizen) */}
                {activeKind === 'user' && (
                  <SocialAuthButtons
                    compact
                    dividerLabel="Or use"
                    roleHint="USER"
                    onSuccess={(user) => {
                      navigate(ROLE_HOMES[user.role] ?? ROUTES.USER.DASHBOARD, { replace: true });
                    }}
                    onError={(msg) => setError(msg)}
                  />
                )}
              </div>
            )}

            {/* ─── STEP 2: EMERGENCY DETAILS & LOCATION ────────────────────── */}
            {currentStep === 2 && (
              <form
                onSubmit={handleSubmit}
                className="page-enter space-y-5"
              >
                {/* Phone Number */}
                <div>
                  <label
                    htmlFor="reg-phone"
                    className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                  >
                    Your phone number (for text alerts)
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 transition-colors focus-within:border-rose-500/60">
                    <Phone className="h-4 w-4 shrink-0 text-zinc-400" />
                    <input
                      id="reg-phone"
                      required
                      type="tel"
                      value={form.phone}
                      onChange={(e) => update('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Citizen Trusted Contact */}
                {activeKind === 'user' && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-contact-name"
                        className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                      >
                        Trusted contact&apos;s name
                      </label>
                      <input
                        id="reg-contact-name"
                        type="text"
                        value={form.emergencyContactName}
                        onChange={(e) => update('emergencyContactName', e.target.value)}
                        placeholder="e.g. Alex Patel"
                        className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-contact-phone"
                        className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                      >
                        Trusted contact&apos;s phone
                      </label>
                      <input
                        id="reg-contact-phone"
                        type="tel"
                        value={form.emergencyContactPhone}
                        onChange={(e) => update('emergencyContactPhone', e.target.value)}
                        placeholder="+91 91234 56789"
                        className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                      />
                    </div>
                  </div>
                )}

                {/* Hospital Specific Fields */}
                {activeKind === 'hospital' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="reg-hospital-reg"
                          className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                        >
                          Hospital sign-up number
                        </label>
                        <input
                          id="reg-hospital-reg"
                          required
                          value={form.registrationNumber}
                          onChange={(e) => update('registrationNumber', e.target.value)}
                          placeholder="e.g. RJ-MED-2024-8841"
                          className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="reg-hospital-type"
                          className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                        >
                          Hospital Type
                        </label>
                        <input
                          id="reg-hospital-type"
                          required
                          value={form.hospitalType}
                          onChange={(e) => update('hospitalType', e.target.value)}
                          placeholder="e.g. Emergency care hospital"
                          className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="reg-hospital-services"
                        className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                      >
                        Care your hospital offers
                      </label>
                      <input
                        id="reg-hospital-services"
                        value={form.services}
                        onChange={(e) => update('services', e.target.value)}
                        placeholder="Emergency care, heart care, burns"
                        className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                      />
                    </div>
                  </div>
                )}

                {/* Driver Specific Fields */}
                {activeKind === 'ambulance-driver' && (
                  <div>
                    <label
                      htmlFor="reg-driver-license"
                      className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                    >
                      Driver&apos;s license number
                    </label>
                    <input
                      id="reg-driver-license"
                      required
                      value={form.licenseNumber}
                      onChange={(e) => update('licenseNumber', e.target.value)}
                      placeholder="e.g. RJ-14-2019-0098"
                      className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                    />
                  </div>
                )}

                {/* City & State */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="reg-city"
                      className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                    >
                      City
                    </label>
                    <input
                      id="reg-city"
                      value={form.city}
                      onChange={(e) => update('city', e.target.value)}
                      placeholder="Jaipur"
                      className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="reg-state"
                      className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-300"
                    >
                      State
                    </label>
                    <input
                      id="reg-state"
                      value={form.state}
                      onChange={(e) => update('state', e.target.value)}
                      placeholder="Rajasthan"
                      className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-100 placeholder:text-zinc-400 outline-none transition focus:border-rose-500/60"
                    />
                  </div>
                </div>

                {/* Interactive Location Permission Card */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 backdrop-blur-xl">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-400">
                        <MapPin className="h-4 w-4" />
                      </div>
                      <div>
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-white">
                          Allow ResQ to use your location
                        </h2>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          Helps ResQ send help to the right place when you need it.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleRequestLocation}
                      disabled={geoStatus === 'detecting' || geoStatus === 'granted'}
                      className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 font-mono text-xs transition-all ${
                        geoStatus === 'granted'
                          ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border border-white/10 bg-white/[0.06] text-zinc-100 hover:bg-white/[0.12]'
                      }`}
                    >
                      {geoStatus === 'detecting'
                        ? 'Detecting…'
                        : geoStatus === 'granted'
                          ? '✓ Authorized'
                          : 'Allow location'}
                    </button>
                  </div>

                  {coords && (
                    <div className="mt-3 flex items-center justify-between border-t border-white/[0.06] pt-3 font-mono text-[11px] text-zinc-400">
                      <span>Your location:</span>
                      <span className="text-emerald-400">
                        {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
                      </span>
                    </div>
                  )}
                </div>

                {/* Step 2 Dual Navigation Buttons */}
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleBackToStep1}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-6 py-3.5 text-sm font-medium text-zinc-200 transition-all hover:bg-white/[0.08]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>Back</span>
                  </button>

                  <button
                    disabled={isSubmitting}
                    type="submit"
                    className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-700 via-rose-600 to-rose-500 py-3.5 text-sm font-medium text-white shadow-[0_10px_30px_rgba(225,29,72,0.35)] transition-all hover:from-rose-600 hover:to-rose-400 disabled:pointer-events-none disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Creating account…</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        <span>Finish sign-up</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </section>
    </main>
  );
};

export const RegistrationRoleSelect = () => {
  return <RegistrationPage />;
};

export default RegistrationPage;
