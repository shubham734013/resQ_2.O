import { Suspense, useState, useRef, useEffect, type FormEvent } from 'react';
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Calendar,
  AlertTriangle,
  Ambulance,
  Bell,
  User,
  LogOut,
  MapPin,
  Menu,
  X,
  Heart,
  Bookmark,
  Search,
  ChevronDown,
  HeartPulse,
  RefreshCw,
  Shield,
  Users,
  FileText,
  HeartHandshake,
  LifeBuoy,
  CalendarClock,
  Activity,
  PhoneCall,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocationState } from '../hooks/useLocationState';
import { MobileBottomNav } from '../components/mobile/MobileBottomNav';
import { ROUTES } from '../routes/routePaths';

interface UserNavItem {
  label: string;
  path: string;
  icon: React.ElementType;
  isEmergency?: boolean;
  matchPrefixes?: string[];
}

const userNavItems: UserNavItem[] = [
  { label: 'Home', path: ROUTES.USER.DASHBOARD, icon: LayoutDashboard },
  { label: 'Quick SOS', path: ROUTES.USER.SOS, icon: AlertTriangle, isEmergency: true },
  { label: 'Emergency help', path: ROUTES.USER.EMERGENCY, icon: Shield, isEmergency: true },
  { label: 'Find Ambulance', path: ROUTES.USER.AMBULANCES, icon: Ambulance },
  { label: 'Schedule Transport', path: ROUTES.USER.AMBULANCES_BOOK, icon: CalendarClock },
  { label: 'Nearby Hospitals', path: ROUTES.USER.HOSPITALS, icon: Building2 },
  { label: 'Doctor Appointments', path: ROUTES.USER.APPOINTMENTS, icon: Calendar },
  {
    label: 'Care Inquiries',
    path: ROUTES.USER.CARE_INQUIRIES,
    icon: Heart,
    matchPrefixes: [ROUTES.USER.CARE_INQUIRIES, ROUTES.USER.REQUESTS],
  },
  { label: 'Family Care', path: ROUTES.USER.FAMILY, icon: Users },
  { label: 'Medical ID', path: ROUTES.USER.MEDICAL_ID, icon: HeartPulse },
  { label: 'Medical Docs', path: ROUTES.USER.MEDICAL_DOCUMENTS, icon: FileText },
  { label: 'Emergency Contacts', path: ROUTES.USER.EMERGENCY_CONTACTS, icon: HeartHandshake },
  { label: 'Saved Locations', path: ROUTES.USER.SAVED, icon: Bookmark },
  { label: 'Notifications', path: ROUTES.USER.NOTIFICATIONS, icon: Bell },
  { label: 'Support', path: ROUTES.USER.SUPPORT, icon: LifeBuoy },
  { label: 'Profile', path: ROUTES.USER.PROFILE, icon: User },
];

export const UserLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const locationState = useLocationState();
  const { currentLocation, isUpdating, refreshLocation } = locationState;
  const isEmergencyPage = routerLocation.pathname.startsWith(ROUTES.USER.EMERGENCY);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const context = {
    currentLocation: locationState.currentLocation,
    location: locationState.location,
    permissionState: locationState.permissionState,
    locationError: locationState.locationError,
    refreshLocation: locationState.refreshLocation,
    isUpdating: locationState.isUpdating,
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
    }
  };

  const handleHeaderSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const query = headerSearch.trim();
    navigate(query ? `${ROUTES.USER.HOSPITALS}?q=${encodeURIComponent(query)}` : ROUTES.USER.HOSPITALS);
  };

  const cityLabel = currentLocation.label?.split(',')[0]?.trim() || 'Jaipur';
  const stateLabel = currentLocation.label?.split(',')[1]?.trim() || 'Rajasthan';
  const displayName = user?.name || user?.email || 'Citizen';
  const initialLetter = displayName.trim().charAt(0).toUpperCase() || 'U';

  const sidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Subtle top-left rose radial glow */}
      <div className="pointer-events-none absolute -left-12 -top-12 h-40 w-40 rounded-full bg-rose-600/15 blur-3xl" />

      {/* Brand Header */}
      <div className="relative flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_24px_rgba(244,63,94,0.45)]">
          <Activity className="h-5 w-5 stroke-[2.2]" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-white">
              Res<span className="text-rose-500">Q</span>
            </span>
          </div>
          <p className="mt-0.5 text-[10px] font-medium text-zinc-400">Find care. Ask for help.</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav
        data-lenis-prevent
        className="relative min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4 touch-pan-y"
        aria-label="Main menu"
      >
        {userNavItems.map(({ label, path, icon: Icon, isEmergency, matchPrefixes }) => {
          const customActive = matchPrefixes?.some((prefix) => routerLocation.pathname.startsWith(prefix));
          return (
            <NavLink
              key={`${path}-${label}`}
              to={path}
              end={path === ROUTES.USER.DASHBOARD || path === ROUTES.USER.AMBULANCES}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => {
                const active = Boolean(customActive || isActive);
                return `group flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium transition-colors ${
                  active
                    ? 'border-rose-500/30 bg-rose-500/15 text-rose-200 shadow-[inset_3px_0_0_#f43f5e]'
                    : 'border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                }`;
              }}
            >
              {({ isActive }) => {
                const active = Boolean(customActive || isActive);
                return (
                  <>
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active || isEmergency ? 'text-rose-400' : 'text-zinc-400 group-hover:text-zinc-300'
                      }`}
                    />
                    <span className="flex-1 truncate">{label}</span>
                  </>
                );
              }}
            </NavLink>
          );
        })}
      </nav>

      {/* Subtle ECG / Heartbeat Pulse Waveform Accent */}
      <div className="pointer-events-none relative h-10 shrink-0 overflow-hidden px-3 opacity-60">
        <svg viewBox="0 0 240 40" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="citizenSidebarPulse" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e11d48" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#f43f5e" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#e11d48" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <path
            d="M0 22 H74 L84 22 L92 14 L100 28 L109 6 L118 35 L127 16 L136 22 H240"
            fill="none"
            stroke="url(#citizenSidebarPulse)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {/* Bottom Emergency Dispatch & Sign Out */}
      <div className="relative shrink-0 space-y-2.5 border-t border-white/10 bg-black/40 p-4">
        <Link
          to={ROUTES.USER.EMERGENCY}
          onClick={() => setMobileOpen(false)}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-rose-500 py-3 text-xs font-semibold text-white shadow-lg shadow-rose-950/60 transition-colors hover:from-rose-500 hover:to-rose-400"
        >
          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Get emergency help</span>
        </Link>
        <p className="text-center font-mono text-[10px] text-zinc-400">For an emergency, call 112.</p>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-400 transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-200"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#070709] font-sans text-zinc-100 antialiased selection:bg-rose-500/30 selection:text-white">
      {/* Subtle Ambient Canvas Lighting (gradient only, no expensive blur passes) */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        style={{
          background:
            'radial-gradient(460px circle at 0% 0%, rgba(159,18,57,0.14), transparent 70%), radial-gradient(460px circle at 100% 35%, rgba(136,19,55,0.08), transparent 70%)',
        }}
      />

      {/* Desktop Left Obsidian Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-white/10 bg-[#09090b]/98 lg:flex lg:flex-col">
        {sidebarContent}
      </aside>

      {/* Main Workspace Column */}
      <div className="relative flex min-h-screen flex-col lg:pl-64">
        {!isEmergencyPage && (
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09090b]/95 px-4 py-3.5 sm:px-6">
            <div className="flex h-10 items-center gap-3">
              {/* Mobile menu toggle */}
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 transition hover:bg-white/[0.08] lg:hidden"
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              {/* Mobile brand */}
              <Link to={ROUTES.USER.DASHBOARD} className="flex items-center gap-2 lg:hidden">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-sm">
                  <Activity className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-white">
                  Res<span className="text-rose-500">Q</span>
                </span>
              </Link>

              {/* Location Selector Pill */}
              <button
                type="button"
                onClick={refreshLocation}
                disabled={isUpdating}
                className="hidden min-w-0 cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs text-zinc-200 transition-all hover:bg-white/[0.08] sm:flex"
                title="Tap to refresh your GPS location"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                <span className="max-w-[150px] truncate font-medium">
                  {cityLabel}, {stateLabel}
                </span>
                {isUpdating ? (
                  <RefreshCw className="h-3 w-3 shrink-0 animate-spin text-rose-400" />
                ) : (
                  <ChevronDown className="h-3 w-3 shrink-0 text-zinc-400" />
                )}
              </button>

              {/* Global Search Bar */}
              <form
                onSubmit={handleHeaderSearchSubmit}
                className="hidden w-full max-w-md flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-zinc-100 transition-all focus-within:border-rose-500/50 md:flex"
              >
                <Search className="h-4 w-4 shrink-0 text-zinc-400" />
                <input
                  type="search"
                  aria-label="Search hospitals, ambulances, or services"
                  value={headerSearch}
                  onChange={(e) => setHeaderSearch(e.target.value)}
                  placeholder="Search hospitals, ambulances, services..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-400 outline-none sm:text-sm"
                />
              </form>

              {/* Right Controls: Notification Bell & Citizen Profile Dropdown */}
              <div className="ml-auto flex items-center gap-2.5">
                <NavLink
                  to={ROUTES.USER.NOTIFICATIONS}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
                </NavLink>

                <div className="relative" ref={profileMenuRef}>
                  <button
                    type="button"
                    onClick={() => setProfileDropdownOpen((prev) => !prev)}
                    aria-expanded={profileDropdownOpen}
                    aria-haspopup="menu"
                    className="flex cursor-pointer items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1.5 pr-3 text-zinc-200 transition hover:bg-white/[0.08]"
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-xs font-bold text-white shadow-xs">
                      {initialLetter}
                    </div>
                    <div className="hidden text-left md:block">
                      <p className="max-w-[140px] truncate text-xs font-semibold leading-none text-zinc-100">
                        {displayName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-zinc-400">Citizen Care</p>
                    </div>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${
                        profileDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {profileDropdownOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-white/10 bg-[#0c0c10]/95 p-2 shadow-2xl backdrop-blur-xl"
                    >
                      <div className="border-b border-white/10 px-3 py-2.5">
                        <p className="truncate text-xs font-bold text-white">{displayName}</p>
                        {user?.email && (
                          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">{user.email}</p>
                        )}
                        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                          <Shield className="h-3 w-3" />
                          <span>Verified Citizen</span>
                        </div>
                      </div>

                      <div className="space-y-0.5 py-1">
                        <Link
                          to={ROUTES.USER.PROFILE}
                          role="menuitem"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
                        >
                          <User className="h-3.5 w-3.5 text-zinc-400" />
                          <span>My Account</span>
                        </Link>
                        <Link
                          to={ROUTES.USER.SAVED}
                          role="menuitem"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
                        >
                          <Bookmark className="h-3.5 w-3.5 text-zinc-400" />
                          <span>Saved Locations</span>
                        </Link>
                        <Link
                          to={ROUTES.USER.SETTINGS}
                          role="menuitem"
                          onClick={() => setProfileDropdownOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
                        >
                          <Shield className="h-3.5 w-3.5 text-zinc-400" />
                          <span>Account Settings</span>
                        </Link>
                      </div>

                      <div className="border-t border-white/10 pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileDropdownOpen(false);
                            void handleLogout();
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/10"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {mobileOpen && (
              <div className="mt-3 flex max-h-[82vh] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#09090b]/95 shadow-2xl backdrop-blur-xl lg:hidden">
                {sidebarContent}
              </div>
            )}
          </header>
        )}

        <main className="flex flex-1 flex-col pb-24 lg:pb-0">
          <Suspense
            fallback={
              <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6 lg:p-8" role="status" aria-label="Loading page content">
                <div className="h-44 rounded-2xl border border-white/10 bg-white/[0.03]" />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="h-32 rounded-2xl border border-white/10 bg-white/[0.03]" />
                  <div className="h-32 rounded-2xl border border-white/10 bg-white/[0.03]" />
                </div>
              </div>
            }
          >
            <Outlet context={context} />
          </Suspense>
        </main>

        <MobileBottomNav
          ariaLabel="Mobile quick navigation"
          items={[
            { label: 'Home', path: ROUTES.USER.DASHBOARD, icon: LayoutDashboard },
            { label: 'Hospitals', path: ROUTES.USER.HOSPITALS, icon: Building2 },
            { label: 'SOS', path: ROUTES.USER.SOS, icon: AlertTriangle },
            { label: 'Inquiries', path: ROUTES.USER.CARE_INQUIRIES, icon: Heart },
            { label: 'Profile', path: ROUTES.USER.PROFILE, icon: User },
          ]}
        />
      </div>
    </div>
  );
};
