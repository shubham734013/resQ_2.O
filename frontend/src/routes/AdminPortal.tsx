import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RoleRoute } from './ProtectedRoute';
import { AdminLayout } from '../layouts/AdminLayout';

const AdminEmergenciesPage = lazy(() => import('../pages/AdminPage').then((m) => ({ default: m.AdminEmergenciesPage })));
const AdminReportsPage = lazy(() => import('../pages/AdminPage').then((m) => ({ default: m.AdminReportsPage })));
const AdminAnalyticsPage = lazy(() => import('../pages/AdminPage').then((m) => ({ default: m.AdminAnalyticsPage })));
const AdminUsersManagementPage = lazy(() => import('../pages/AdminManagementPages').then((m) => ({ default: m.AdminUsersManagementPage })));
const AdminHospitalsManagementPage = lazy(() => import('../pages/AdminManagementPages').then((m) => ({ default: m.AdminHospitalsManagementPage })));
const AdminProvidersManagementPage = lazy(() => import('../pages/AdminManagementPages').then((m) => ({ default: m.AdminProvidersManagementPage })));
const AdminAmbulancesManagementPage = lazy(() => import('../pages/AdminManagementPages').then((m) => ({ default: m.AdminAmbulancesManagementPage })));
const AdminDriversManagementPage = lazy(() => import('../pages/AdminManagementPages').then((m) => ({ default: m.AdminDriversManagementPage })));
const AdminUserDetailPage = lazy(() => import('../pages/AdminDetailPages').then((m) => ({ default: m.AdminUserDetailPage })));
const AdminHospitalDetailPage = lazy(() => import('../pages/AdminDetailPages').then((m) => ({ default: m.AdminHospitalDetailPage })));
const AdminAmbulanceDetailPage = lazy(() => import('../pages/AdminDetailPages').then((m) => ({ default: m.AdminAmbulanceDetailPage })));
const AdminDriverDetailPage = lazy(() => import('../pages/AdminDetailPages').then((m) => ({ default: m.AdminDriverDetailPage })));
const AdminAppointmentsPage = lazy(() => import('../pages/admin/AdminAppointmentsPage').then((m) => ({ default: m.AdminAppointmentsPage })));
const AdminDashboardPage = lazy(() => import('../pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })));
const AdminAuditLogsPage = lazy(() => import('../pages/admin/AdminAuditLogsPage').then((m) => ({ default: m.AdminAuditLogsPage })));
const AdminDispatchPage = lazy(() => import('../pages/admin/AdminDispatchPage').then((m) => ({ default: m.AdminDispatchPage })));
const AdminIncidentsPage = lazy(() => import('../pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminIncidentsPage })));
const AdminFleetPage = lazy(() => import('../pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminFleetPage })));
const AdminVerificationPage = lazy(() => import('../pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminVerificationPage })));
const AdminServiceZonesPage = lazy(() => import('../pages/admin/AdminOperationsPages').then((m) => ({ default: m.AdminServiceZonesPage })));
const AdminAdminsPage = lazy(() => import('../pages/admin/AdminGovernancePages').then((m) => ({ default: m.AdminAdminsPage })));
const AdminSecurityPage = lazy(() => import('../pages/admin/AdminGovernancePages').then((m) => ({ default: m.AdminSecurityPage })));
const AdminPlatformSettingsPage = lazy(() => import('../pages/admin/AdminGovernancePages').then((m) => ({ default: m.AdminPlatformSettingsPage })));
const AdminFeatureFlagsPage = lazy(() => import('../pages/admin/AdminGovernancePages').then((m) => ({ default: m.AdminFeatureFlagsPage })));
const AdminSupportPage = lazy(() => import('../pages/admin/AdminPlatformPages').then((m) => ({ default: m.AdminSupportPage })));
const AdminSystemHealthPage = lazy(() => import('../pages/admin/AdminPlatformPages').then((m) => ({ default: m.AdminSystemHealthPage })));
const AdminNotificationsPage = lazy(() => import('../pages/admin/AdminPlatformPages').then((m) => ({ default: m.AdminNotificationsPage })));
const AdminForecastingPage = lazy(() => import('../pages/admin/AdminPlatformPages').then((m) => ({ default: m.AdminForecastingPage })));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

export const AdminPortal = () => (
  <Routes>
    <Route element={<RequireAuth />}>
      <Route element={<RoleRoute allowedRoles={['ADMIN']} />}>
        <Route element={<AdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="dispatch" element={<AdminDispatchPage />} />
          <Route path="incidents" element={<AdminIncidentsPage />} />
          <Route path="fleet" element={<AdminFleetPage />} />
          <Route path="providers" element={<AdminProvidersManagementPage />} />
          <Route path="service-zones" element={<AdminServiceZonesPage />} />
          <Route path="verification" element={<AdminVerificationPage />} />
          <Route path="admins" element={<AdminAdminsPage />} />
          <Route path="security" element={<AdminSecurityPage />} />
          <Route path="feature-flags" element={<AdminFeatureFlagsPage />} />
          <Route path="support" element={<AdminSupportPage />} />
          <Route path="system-health" element={<AdminSystemHealthPage />} />
          <Route path="notifications" element={<AdminNotificationsPage />} />
          <Route path="forecasting" element={<AdminForecastingPage />} />
          <Route path="users" element={<AdminUsersManagementPage />} />
          <Route path="users/:id" element={<AdminUserDetailPage />} />
          <Route path="hospitals" element={<AdminHospitalsManagementPage />} />
          <Route path="hospitals/:id" element={<AdminHospitalDetailPage />} />
          <Route path="drivers" element={<AdminDriversManagementPage />} />
          <Route path="drivers/:id" element={<AdminDriverDetailPage />} />
          <Route path="ambulances" element={<AdminAmbulancesManagementPage />} />
          <Route path="ambulances/:id" element={<AdminAmbulanceDetailPage />} />
          <Route path="requests" element={<AdminEmergenciesPage />} />
          <Route path="emergencies" element={<AdminEmergenciesPage />} />
          <Route path="appointments" element={<AdminAppointmentsPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="settings" element={<AdminPlatformSettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Route>
  </Routes>
);

export default AdminPortal;
