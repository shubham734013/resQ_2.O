import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Ambulance,
  BarChart3,
  Building2,
  FileText,
  LayoutDashboard,
  Settings,
  Users,
  UserRoundCog,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Calendar,
  Radio,
  ShieldAlert,
  ShieldCheck,
  MapPin,
  KeyRound,
  Shield,
  Flag,
  LifeBuoy,
  Server,
  Bell,
  TrendingUp,
  Search,
  AlertTriangle,
  Crown,
  ChevronDown,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MobileBottomNav } from '../components/mobile/MobileBottomNav';
import { MobileBottomSheet } from '../components/mobile/MobileBottomSheet';
import { ROUTES } from '../routes/routePaths';
import { adminApi } from '../services/adminApi';
import { authApi } from '../services/authApi';

const adminNavItems = [
  { label: 'Dashboard', path: ROUTES.ADMIN.DASHBOARD, icon: LayoutDashboard, permission: 'overview:read' },
  { label: 'Emergency Dispatch', path: ROUTES.ADMIN.DISPATCH, icon: Radio, permission: 'dispatch:read' },
  { label: 'Emergency Requests', path: ROUTES.ADMIN.REQUESTS, icon: Activity, permission: 'emergencies:read' },
  { label: 'Incident Management', path: ROUTES.ADMIN.INCIDENTS, icon: ShieldAlert, permission: 'incidents:read' },
  { label: 'Users', path: ROUTES.ADMIN.USERS, icon: Users, permission: 'users:read' },
  { label: 'Hospitals', path: ROUTES.ADMIN.HOSPITALS, icon: Building2, permission: 'hospitals:read' },
  { label: 'Ambulance Providers', path: ROUTES.ADMIN.PROVIDERS, icon: Building2, permission: 'providers:read' },
  { label: 'Drivers', path: ROUTES.ADMIN.DRIVERS, icon: UserRoundCog, permission: 'drivers:read' },
  { label: 'Fleet & Ambulances', path: ROUTES.ADMIN.FLEET, icon: Ambulance, permission: 'fleet:read' },
  { label: 'Service Zones', path: ROUTES.ADMIN.SERVICE_ZONES, icon: MapPin, permission: 'zones:read' },
  { label: 'Verification Centre', path: ROUTES.ADMIN.VERIFICATION, icon: ShieldCheck, permission: 'verification:read' },
  { label: 'Admins & Permissions', path: ROUTES.ADMIN.ADMINS, icon: KeyRound, permission: 'admins:read' },
  { label: 'Security Centre', path: ROUTES.ADMIN.SECURITY, icon: Shield, permission: 'security:read' },
  { label: 'Appointments', path: ROUTES.ADMIN.APPOINTMENTS, icon: Calendar, permission: 'appointments:read' },
  { label: 'Reports & Analytics', path: ROUTES.ADMIN.ANALYTICS, icon: BarChart3, permission: 'analytics:read' },
  { label: 'Demand Forecasting', path: ROUTES.ADMIN.FORECASTING, icon: TrendingUp, permission: 'analytics:read' },
  { label: 'Audit Logs', path: ROUTES.ADMIN.AUDIT_LOGS, icon: FileText, permission: 'audit:read' },
  { label: 'System Health', path: ROUTES.ADMIN.SYSTEM_HEALTH, icon: Server, permission: 'health:read' },
  { label: 'Notification Centre', path: ROUTES.ADMIN.NOTIFICATIONS, icon: Bell, permission: 'notifications:read' },
  { label: 'Support Tickets', path: ROUTES.ADMIN.SUPPORT, icon: LifeBuoy, permission: 'support:read' },
  { label: 'Feature Flags', path: ROUTES.ADMIN.FEATURE_FLAGS, icon: Flag, permission: 'flags:read' },
  { label: 'Platform Settings', path: ROUTES.ADMIN.SETTINGS, icon: Settings, permission: 'settings:read' },
];

export const AdminLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const mfaStatus = useQuery({
    queryKey: ['admin-mfa-status'],
    queryFn: authApi.adminMfaStatus,
    staleTime: 60_000,
    retry: 1,
  });

  const rbacMetadata = useQuery({
    queryKey: ['admin-rbac-metadata'],
    queryFn: adminApi.rbacMetadata,
    staleTime: 60_000,
    retry: 1,
  });

  const overviewQuick = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminApi.overview(),
    staleTime: 30_000,
  });

  const allowedPermissions = rbacMetadata.data?.currentAdmin?.permissions ?? [];
  const adminRoleLabel = rbacMetadata.data?.currentAdmin?.adminRole?.replaceAll('_', ' ') ?? 'SUPER ADMIN';
  const visibleNavItems = adminNavItems.filter((item) => allowedPermissions.includes(item.permission));

  const mobilePrimaryItems = [
    { label: 'Overview', path: ROUTES.ADMIN.DASHBOARD, icon: LayoutDashboard, permission: 'overview:read' },
    { label: 'Operations', path: ROUTES.ADMIN.REQUESTS, icon: Activity, permission: 'emergencies:read' },
    { label: 'Fleet', path: ROUTES.ADMIN.FLEET, icon: Ambulance, permission: 'fleet:read' },
    { label: 'Audit', path: ROUTES.ADMIN.AUDIT_LOGS, icon: FileText, permission: 'audit:read' },
  ];
  const mobileNavItems = [
    ...mobilePrimaryItems.filter((item) => allowedPermissions.includes(item.permission)),
    { label: 'More', icon: Menu, onClick: () => setMoreOpen(true), isActive: moreOpen },
  ];

  const mfaEnabled = mfaStatus.data?.data.mfaEnabled;
  const mfaLabel = mfaStatus.isLoading
    ? 'CHECKING MFA'
    : mfaStatus.isError || mfaStatus.data === undefined
      ? 'MFA UNAVAILABLE'
      : mfaEnabled
        ? 'MFA ENABLED'
        : 'MFA NOT ENABLED';

  const currentItem = visibleNavItems.find((item) =>
    item.path === ROUTES.ADMIN.DASHBOARD
      ? location.pathname === ROUTES.ADMIN.DASHBOARD || location.pathname === '/admin'
      : location.pathname.startsWith(item.path),
  ) ?? { label: 'Dashboard' };

  const activeAlerts = overviewQuick.data?.activeEmergencies ?? 0;
  const displayName = user?.name || user?.email || 'Admin';
  const initialLetter = displayName.trim().charAt(0).toUpperCase() || 'A';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setProfileOpen(false);
        setCommandOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [profileOpen]);

  const filteredCommandItems = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    const list = visibleNavItems.length > 0 ? visibleNavItems : adminNavItems;
    if (!q) return list;
    return list.filter(
      (item) => item.label.toLowerCase().includes(q) || item.path.toLowerCase().includes(q),
    );
  }, [commandQuery, visibleNavItems]);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate(ROUTES.PUBLIC.ADMIN_LOGIN, { replace: true });
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-[12px] font-medium transition-all duration-150 border ${
      isActive
        ? 'border-rose-500/20 bg-gradient-to-r from-rose-600/22 via-rose-500/10 to-transparent text-white shadow-[inset_3px_0_0_#f43f5e]'
        : 'border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
    }`;

  return (
    <div className="relative min-h-screen bg-[#070709] text-zinc-100 font-sans selection:bg-rose-500/20 selection:text-rose-200 antialiased">
      {/* Subtle Global Atmospheric Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-rose-600/[0.07] blur-[120px]" />
        <div className="absolute right-0 top-1/3 h-80 w-80 rounded-full bg-amber-500/[0.04] blur-[120px]" />
      </div>

      {/* Desktop Left Dark Glass Sidebar */}
      <aside className="fixed inset-y-3 left-3 z-40 hidden w-[248px] flex-col overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0c0d11]/95 shadow-2xl backdrop-blur-xl lg:flex">
        <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-rose-600/15 blur-3xl" />

        {/* Brand */}
        <div className="relative flex shrink-0 items-center gap-3 px-4 pt-5 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_24px_rgba(244,63,94,0.45)]">
            <Activity className="h-5 w-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[17px] font-bold tracking-tight text-white">ResQ</span>
              <span className="rounded-md bg-rose-600/85 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                ADMIN
              </span>
            </div>
            <p className="mt-0.5 truncate text-[9px] font-medium uppercase tracking-[0.18em] text-zinc-400">
              Command Governance
            </p>
          </div>
        </div>

        {/* Admin Identity Badge Card */}
        <div className="relative shrink-0 px-3.5 pb-3">
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-3 backdrop-blur-md">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-500/35 bg-gradient-to-br from-rose-600/40 to-rose-950/70 text-xs font-bold text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.2)]">
              {initialLetter}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">{displayName}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="inline-flex max-w-[100px] items-center gap-1 truncate rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                  <Crown className="h-2.5 w-2.5 shrink-0" />
                  {adminRoleLabel}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Verified
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation List */}
        <nav
          data-lenis-prevent
          className="relative min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 py-1 touch-pan-y"
          aria-label="Admin menu"
        >
          {rbacMetadata.isLoading && (
            <p role="status" className="px-3 py-3 font-mono text-xs text-zinc-400">
              Loading admin permissions…
            </p>
          )}
          {rbacMetadata.isError && (
            <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-3 text-xs text-rose-200">
              <p>Admin access could not be loaded.</p>
              <button
                type="button"
                onClick={() => void rbacMetadata.refetch()}
                className="mt-2 min-h-9 font-semibold text-rose-300 underline underline-offset-2 hover:text-white"
              >
                Try again
              </button>
            </div>
          )}
          {visibleNavItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === ROUTES.ADMIN.DASHBOARD}
              className={navLinkClass}
            >
              {({ isActive }) => (
                <>
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-rose-400' : 'text-zinc-400 group-hover:text-zinc-300'}`} />
                    <span className="truncate">{label}</span>
                  </span>
                  {isActive && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-rose-400" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom Emergency Status & Sign Out */}
        <div className="relative shrink-0 space-y-2 border-t border-white/[0.07] bg-black/30 p-3">
          <Link
            to={ROUTES.ADMIN.SYSTEM_HEALTH}
            className="flex items-center gap-3 rounded-xl border border-rose-500/25 bg-gradient-to-r from-rose-600/20 via-rose-950/30 to-white/[0.02] px-3 py-2.5 transition hover:border-rose-500/40 hover:from-rose-600/30"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white shadow-[0_0_16px_rgba(244,63,94,0.4)]">
              <Bell className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-rose-100">Emergency Ready</p>
              <p className="truncate text-[10px] text-zinc-400">All systems operational</p>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          </Link>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="relative flex min-h-screen min-w-0 flex-1 flex-col lg:pl-[264px]">
        {/* Obsidian Top Bar */}
        <header className="sticky top-0 z-30 bg-[#070709]/80 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1600px] items-start justify-between gap-4 px-4 pt-4 pb-2 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-start gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="mt-1 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 transition hover:bg-white/[0.08] hover:text-white lg:hidden"
                aria-label="Open or close menu"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                  RESQ ADMIN <ChevronRight className="h-2.5 w-2.5 text-zinc-400" />{' '}
                  <span className="truncate text-zinc-400">{currentItem.label}</span>
                </p>
                <h1 className="mt-1 truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
                  {currentItem.label}
                </h1>
                <span className="mt-1.5 block h-[2.5px] w-9 rounded-full bg-rose-500" />
              </div>
            </div>

            {/* Centered Search Command Trigger */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="mt-0.5 hidden h-10 w-full max-w-md cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-4 text-xs text-zinc-400 transition hover:border-white/20 hover:bg-white/[0.06] hover:text-zinc-200 md:flex"
            >
              <span className="flex items-center gap-2.5">
                <Search className="h-4 w-4 text-zinc-400" />
                <span>Search anything...</span>
              </span>
              <span className="text-[11px] font-medium text-zinc-400">Ctrl + K</span>
            </button>

            {/* Right Controls + MFA Status Pill */}
            <div className="flex shrink-0 flex-col items-end gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:bg-white/[0.08] hover:text-white md:hidden"
                  aria-label="Open command search"
                >
                  <Search className="h-4 w-4" />
                </button>

                <Link
                  to={ROUTES.ADMIN.NOTIFICATIONS}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
                  title="Notification Centre"
                  aria-label="Notification Centre"
                >
                  <Bell className="h-4 w-4" />
                  {activeAlerts > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-bold text-white shadow-[0_0_8px_rgba(225,29,72,0.8)]">
                      {activeAlerts > 9 ? '9+' : activeAlerts}
                    </span>
                  )}
                </Link>

                <div ref={profileMenuRef} className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={() => setProfileOpen((prev) => !prev)}
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    aria-label="Open admin profile menu"
                    className="flex cursor-pointer items-center gap-1.5 rounded-full p-0.5 pr-1.5 transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-xs font-bold text-white shadow-[0_0_16px_rgba(244,63,94,0.3)]">
                      {initialLetter}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-150 ${
                        profileOpen ? 'rotate-180 text-zinc-200' : ''
                      }`}
                    />
                  </button>

                  {profileOpen && (
                    <div
                      role="menu"
                      aria-label="Admin profile menu"
                      className="absolute right-0 top-full z-50 mt-2 min-w-[260px] overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c10]/95 p-2 shadow-2xl backdrop-blur-xl"
                    >
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-xs font-bold text-white">
                            {initialLetter}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-white">{displayName}</p>
                            {user?.email && (
                              <p className="truncate font-mono text-[11px] text-zinc-400">{user.email}</p>
                            )}
                          </div>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            <Crown className="h-2.5 w-2.5 shrink-0" />
                            {adminRoleLabel}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${
                              mfaEnabled
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
                                : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                mfaEnabled ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                            />
                            {mfaLabel}
                          </span>
                        </div>
                      </div>

                      <div className="mt-1.5 space-y-0.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileOpen(false);
                            navigate(ROUTES.ADMIN.SECURITY);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <Shield className="h-4 w-4 shrink-0 text-amber-400" />
                          <span>Security &amp; MFA</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileOpen(false);
                            navigate(ROUTES.ADMIN.AUDIT_LOGS);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <FileText className="h-4 w-4 shrink-0 text-zinc-400" />
                          <span>Audit Activity</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileOpen(false);
                            navigate(ROUTES.ADMIN.SYSTEM_HEALTH);
                          }}
                          className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <Server className="h-4 w-4 shrink-0 text-emerald-400" />
                          <span>System Health</span>
                        </button>
                      </div>

                      <div className="my-1.5 border-t border-white/10" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          void handleLogout();
                        }}
                        className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-300 transition hover:bg-rose-500/15 hover:text-rose-200"
                      >
                        <LogOut className="h-4 w-4 shrink-0" />
                        <span>Sign out</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-400 transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300 lg:hidden"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>

              <Link
                to={ROUTES.ADMIN.SECURITY}
                role="status"
                aria-live="polite"
                className={`hidden items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-wider transition sm:inline-flex ${
                  mfaEnabled
                    ? 'border-emerald-500/25 bg-emerald-500/[0.08] text-emerald-300 hover:bg-emerald-500/15'
                    : 'border-amber-500/25 bg-amber-500/[0.07] text-amber-300 hover:bg-amber-500/15'
                }`}
              >
                <AlertTriangle className={`h-3 w-3 ${mfaEnabled ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span>{mfaLabel}</span>
                <ChevronRight className="h-3 w-3 opacity-70" />
              </Link>
            </div>
          </div>

          {/* Mobile Navigation Drawer */}
          {mobileOpen && (
            <div
              data-lenis-prevent
              className="max-h-[calc(100dvh-5rem)] space-y-1 overflow-y-auto overscroll-contain border-t border-white/10 bg-zinc-950/95 px-3 py-3 backdrop-blur-xl touch-pan-y lg:hidden"
            >
              {rbacMetadata.isError && (
                <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-3 text-xs text-rose-200">
                  <p>Admin access could not be loaded.</p>
                  <button
                    type="button"
                    onClick={() => void rbacMetadata.refetch()}
                    className="mt-2 min-h-9 font-semibold text-rose-300 underline underline-offset-2"
                  >
                    Try again
                  </button>
                </div>
              )}
              {visibleNavItems.map(({ label, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  onClick={() => setMobileOpen(false)}
                  end={path === ROUTES.ADMIN.DASHBOARD}
                  className={navLinkClass}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </span>
                </NavLink>
              ))}
            </div>
          )}
        </header>

        {/* Workspace Content */}
        <main className="min-h-[calc(100dvh-64px)] min-w-0 flex-1 pb-24 lg:pb-8">
          <Outlet />
        </main>

        <MobileBottomNav theme="dark" ariaLabel="Admin mobile navigation" items={mobileNavItems} />

        <MobileBottomSheet theme="dark" open={moreOpen} onClose={() => setMoreOpen(false)} title="Admin Console">
          <div className="space-y-1">
            {rbacMetadata.isLoading && (
              <p role="status" className="px-3 py-3 font-mono text-xs text-zinc-400">
                Loading admin permissions…
              </p>
            )}
            {rbacMetadata.isError && (
              <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-3 text-xs text-rose-200">
                <p>Admin access could not be loaded.</p>
                <button
                  type="button"
                  onClick={() => void rbacMetadata.refetch()}
                  className="mt-2 min-h-9 font-semibold text-rose-300 underline underline-offset-2"
                >
                  Try again
                </button>
              </div>
            )}
            {visibleNavItems.map(({ label, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                onClick={() => setMoreOpen(false)}
                end={path === ROUTES.ADMIN.DASHBOARD}
                className={({ isActive }) =>
                  `flex min-h-[48px] items-center gap-3 rounded-xl px-3.5 text-xs font-semibold transition ${
                    isActive
                      ? 'border border-rose-500/30 bg-rose-500/15 text-rose-300'
                      : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="mt-3 flex min-h-[48px] w-full items-center gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </MobileBottomSheet>
      </div>

      {/* Ctrl+K Quick Command Navigation Modal */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 pt-20 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Admin quick navigation"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#0c0c10]/95 shadow-2xl backdrop-blur-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-rose-400" />
              <input
                autoFocus
                type="text"
                aria-label="Jump to any admin route"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder="Jump to any admin route (e.g. Hospitals, Dispatch, Audit)…"
                className="w-full bg-transparent text-sm text-white placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-mono text-[10px] text-zinc-400 hover:text-white"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 divide-y divide-white/[0.06] overflow-y-auto p-2">
              {filteredCommandItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-400">
                  No matching admin sections found.
                </p>
              ) : (
                filteredCommandItems.map(({ label, path, icon: Icon }) => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => {
                      setCommandOpen(false);
                      setCommandQuery('');
                      navigate(path);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs transition hover:bg-white/[0.06]"
                  >
                    <span className="flex items-center gap-3 font-medium text-zinc-200">
                      <Icon className="h-4 w-4 text-rose-400" />
                      <span>{label}</span>
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">{path}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
