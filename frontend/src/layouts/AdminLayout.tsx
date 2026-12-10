import { useState } from 'react';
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
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  const allowedPermissions = rbacMetadata.data?.currentAdmin?.permissions ?? [];
  const visibleNavItems = adminNavItems.filter((item) => allowedPermissions.includes(item.permission));
  const mobilePrimaryItems = [
    { label: 'Overview', path: ROUTES.ADMIN.DASHBOARD, icon: LayoutDashboard, permission: 'overview:read' },
    { label: 'Operations', path: ROUTES.ADMIN.REQUESTS, icon: Activity, permission: 'emergencies:read' },
    { label: 'Fleet', path: ROUTES.ADMIN.AMBULANCES, icon: Ambulance, permission: 'fleet:read' },
    { label: 'Alerts', path: ROUTES.ADMIN.AUDIT_LOGS, icon: FileText, permission: 'audit:read' },
  ];
  const mobileNavItems = [
    ...mobilePrimaryItems.filter((item) => allowedPermissions.includes(item.permission)),
    { label: 'More', icon: Menu, onClick: () => setMoreOpen(true), isActive: moreOpen },
  ];
  const mfaLabel = mfaStatus.isLoading
    ? 'Checking MFA status'
    : mfaStatus.isError
      ? 'MFA status unavailable'
      : mfaStatus.data === undefined
        ? 'MFA status unavailable'
      : mfaStatus.data.data.mfaEnabled
        ? 'MFA enabled'
        : 'MFA not enabled';

  const currentItem = visibleNavItems.find((item) =>
    item.path === ROUTES.ADMIN.DASHBOARD
      ? location.pathname === ROUTES.ADMIN.DASHBOARD || location.pathname === '/admin'
      : location.pathname.startsWith(item.path)
  ) ?? { label: 'Admin' };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        {/* Brand */}
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-teal-950 text-teal-400 border border-teal-500/20 shadow-xs">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-black text-slate-950 tracking-tight">ResQ Admin</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700">State Admin</p>
          </div>
        </div>

        {/* Admin identity badge */}
        <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/50">
          <p className="truncate text-xs font-bold text-slate-900">{user?.name || user?.email || 'Administrator'}</p>
          <div className="mt-1 flex items-center justify-between">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-teal-300">
              Admin
            </span>
            <span className="text-[10px] text-slate-400">Secure sign-in</span>
          </div>
        </div>

        {/* Navigation items */}
        <nav data-lenis-prevent className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-3 touch-pan-y" aria-label="Admin menu">
          {rbacMetadata.isLoading && <p role="status" className="px-3 py-3 text-xs text-slate-500">Loading your admin access…</p>}
          {rbacMetadata.isError && (
            <div role="alert" className="px-3 py-3 text-xs text-rose-700">
              <p>Admin access could not be loaded.</p>
              <button type="button" onClick={() => void rbacMetadata.refetch()} className="mt-2 min-h-11 font-semibold underline underline-offset-2">Try again</button>
            </div>
          )}
          {rbacMetadata.isLoading && <p role="status" className="px-3 py-3 text-xs text-slate-500">Loading your admin access…</p>}
          {visibleNavItems.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === ROUTES.ADMIN.DASHBOARD}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs font-bold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Footer info & Logout */}
        <div className="border-t border-slate-200 p-3 bg-slate-50/60">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700 transition"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64 flex flex-col min-h-screen">
        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 xl:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100"
                aria-label="Open or close menu"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <div className="min-w-0">
                <p className="text-xs text-slate-400 font-medium flex items-center gap-1">
                  ResQ Admin <ChevronRight className="h-3 w-3" /> {currentItem.label}
                </p>
                <h1 className="truncate text-base font-bold text-slate-950">{currentItem.label}</h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                role="status"
                aria-live="polite"
                className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full border border-slate-200"
              >
                {mfaLabel}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Mobile Navigation Drawer */}
          {mobileOpen && (
            <div data-lenis-prevent className="lg:hidden max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain border-t border-slate-200 bg-white px-3 py-3 space-y-1 touch-pan-y">
              {rbacMetadata.isError && (
                <div role="alert" className="px-3 py-3 text-xs text-rose-700">
                  <p>Admin access could not be loaded.</p>
                  <button type="button" onClick={() => void rbacMetadata.refetch()} className="mt-2 min-h-11 font-semibold underline underline-offset-2">Try again</button>
                </div>
              )}
              {visibleNavItems.map(({ label, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  onClick={() => setMobileOpen(false)}
                  end={path === ROUTES.ADMIN.DASHBOARD}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold ${
                      isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          )}
        </header>

        {/* View Content */}
        <main className="flex-1 min-h-[calc(100dvh-64px)] pb-24 lg:pb-0">
          <Outlet />
        </main>

        <MobileBottomNav
          theme="light"
          ariaLabel="Admin mobile navigation"
          items={mobileNavItems}
        />

        <MobileBottomSheet theme="light" open={moreOpen} onClose={() => setMoreOpen(false)} title="Admin Console">
          <div className="space-y-1">
            {rbacMetadata.isLoading && <p role="status" className="px-3 py-3 text-xs text-slate-500">Loading your admin access…</p>}
            {rbacMetadata.isError && (
              <div role="alert" className="px-3 py-3 text-xs text-rose-700">
                <p>Admin access could not be loaded.</p>
                <button type="button" onClick={() => void rbacMetadata.refetch()} className="mt-2 min-h-11 font-semibold underline underline-offset-2">Try again</button>
              </div>
            )}
            {visibleNavItems.map(({ label, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                onClick={() => setMoreOpen(false)}
                end={path === ROUTES.ADMIN.DASHBOARD}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 min-h-[48px] text-xs font-semibold ${
                    isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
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
              className="mt-3 w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </MobileBottomSheet>
      </div>
    </div>
  );
};
