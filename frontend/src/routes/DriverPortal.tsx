import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RoleRoute, AccountStatusGuard } from './ProtectedRoute';
import { DriverLayout } from '../layouts/DriverLayout';

const DriverDashboardPage = lazy(() => import('../pages/driver/DriverDashboardPage').then((m) => ({ default: m.DriverDashboardPage })));
const AmbulancePage = lazy(() => import('../pages/AmbulancePage').then((m) => ({ default: m.AmbulancePage })));
const DriverNotificationsPage = lazy(() => import('../pages/driver/DriverNotificationsPage').then((m) => ({ default: m.DriverNotificationsPage })));
const DriverProfilePage = lazy(() => import('../pages/driver/DriverProfilePage').then((m) => ({ default: m.DriverProfilePage })));
const DriverSettingsPage = lazy(() => import('../pages/driver/DriverSettingsPage').then((m) => ({ default: m.DriverSettingsPage })));
const DriverInspectionPage = lazy(() => import('../pages/driver/DriverInspectionPage').then((m) => ({ default: m.DriverInspectionPage })));
const DriverAmbulancePage = lazy(() => import('../pages/driver/DriverAmbulancePage').then((m) => ({ default: m.DriverAmbulancePage })));
const DriverShiftsPage = lazy(() => import('../pages/driver/DriverShiftsPage').then((m) => ({ default: m.DriverShiftsPage })));
const DriverIncidentsPage = lazy(() => import('../pages/driver/DriverIncidentsPage').then((m) => ({ default: m.DriverIncidentsPage })));
const DriverDocumentsPage = lazy(() => import('../pages/driver/DriverDocumentsPage').then((m) => ({ default: m.DriverDocumentsPage })));
const DriverAnalyticsPage = lazy(() => import('../pages/driver/DriverAnalyticsPage').then((m) => ({ default: m.DriverAnalyticsPage })));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

export const DriverPortal = () => (
  <Routes>
    <Route element={<RequireAuth />}>
      <Route element={<RoleRoute allowedRoles={['AMBULANCE_DRIVER']} />}>
        <Route element={<AccountStatusGuard />}>
          <Route element={<DriverLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DriverDashboardPage />} />
            <Route path="assignments" element={<AmbulancePage mode="request" />} />
            <Route path="assignments/:assignmentId" element={<AmbulancePage mode="request" />} />
            <Route path="navigation" element={<AmbulancePage mode="navigation" />} />
            <Route path="navigation/:assignmentId" element={<AmbulancePage mode="navigation" />} />
            <Route path="trips" element={<AmbulancePage mode="trips" />} />
            <Route path="trips/:tripId" element={<AmbulancePage mode="trips" />} />
            <Route path="notifications" element={<DriverNotificationsPage />} />
            <Route path="profile" element={<DriverProfilePage />} />
            <Route path="settings" element={<DriverSettingsPage />} />
            <Route path="inspection" element={<DriverInspectionPage />} />
            <Route path="ambulance" element={<DriverAmbulancePage />} />
            <Route path="equipment" element={<DriverAmbulancePage />} />
            <Route path="shifts" element={<DriverShiftsPage />} />
            <Route path="incidents" element={<DriverIncidentsPage />} />
            <Route path="documents" element={<DriverDocumentsPage />} />
            <Route path="analytics" element={<DriverAnalyticsPage />} />
            <Route path="support" element={<DriverIncidentsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Route>
  </Routes>
);

export default DriverPortal;
