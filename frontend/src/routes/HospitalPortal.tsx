import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RoleRoute, AccountStatusGuard } from './ProtectedRoute';
import { HospitalLayout } from '../layouts/HospitalLayout';

const HospitalDashboardPage = lazy(() => import('../pages/hospital/HospitalDashboardPage').then((m) => ({ default: m.HospitalDashboardPage })));
const HospitalPage = lazy(() => import('../pages/HospitalPage').then((m) => ({ default: m.HospitalPage })));
const HospitalAppointmentsPage = lazy(() => import('../pages/HospitalAppointmentsPage').then((m) => ({ default: m.HospitalAppointmentsPage })));
const HospitalAnalyticsPage = lazy(() => import('../pages/hospital/HospitalAnalyticsPage').then((m) => ({ default: m.HospitalAnalyticsPage })));
const HospitalSettingsPage = lazy(() => import('../pages/hospital/HospitalSettingsPage').then((m) => ({ default: m.HospitalSettingsPage })));
const HospitalBedsPage = lazy(() => import('../pages/hospital/HospitalBedsPage').then((m) => ({ default: m.HospitalBedsPage })));
const HospitalDepartmentsPage = lazy(() => import('../pages/hospital/HospitalDepartmentsPage').then((m) => ({ default: m.HospitalDepartmentsPage })));
const HospitalHandoverPage = lazy(() => import('../pages/hospital/HospitalHandoverPage').then((m) => ({ default: m.HospitalHandoverPage })));
const HospitalTransfersPage = lazy(() => import('../pages/hospital/HospitalTransfersPage').then((m) => ({ default: m.HospitalTransfersPage })));
const HospitalStaffPage = lazy(() => import('../pages/hospital/HospitalStaffPage').then((m) => ({ default: m.HospitalStaffPage })));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

export const HospitalPortal = () => (
  <Routes>
    <Route element={<RequireAuth />}>
      <Route element={<RoleRoute allowedRoles={['HOSPITAL']} />}>
        <Route element={<AccountStatusGuard />}>
          <Route element={<HospitalLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<HospitalDashboardPage />} />
            <Route path="requests" element={<HospitalPage tab="requests" />} />
            <Route path="requests/:requestId" element={<HospitalPage tab="requests" />} />
            <Route path="care-requests" element={<HospitalAppointmentsPage initialSubTab="requests" />} />
            <Route path="care-requests/:requestId" element={<HospitalAppointmentsPage initialSubTab="requests" />} />
            <Route path="emergencies" element={<Navigate to="/hospital/requests" replace />} />
            <Route path="appointments" element={<HospitalAppointmentsPage initialSubTab="appointments" />} />
            <Route path="appointments/:appointmentId" element={<HospitalAppointmentsPage initialSubTab="appointments" />} />
            <Route path="emergency" element={<HospitalPage tab="emergency" />} />
            <Route path="patients" element={<HospitalPage tab="patients" />} />
            <Route path="services" element={<Navigate to="/hospital/beds" replace />} />
            <Route path="availability" element={<HospitalPage tab="availability" />} />
            <Route path="beds" element={<HospitalBedsPage />} />
            <Route path="departments" element={<HospitalDepartmentsPage />} />
            <Route path="equipment" element={<HospitalDepartmentsPage />} />
            <Route path="handover" element={<HospitalHandoverPage />} />
            <Route path="transfers" element={<HospitalTransfersPage />} />
            <Route path="staff" element={<HospitalStaffPage />} />
            <Route path="shifts" element={<HospitalStaffPage />} />
            <Route path="incidents" element={<HospitalStaffPage />} />
            <Route path="documents" element={<HospitalStaffPage />} />
            <Route path="resources" element={<Navigate to="/hospital/availability" replace />} />
            <Route path="ambulances" element={<HospitalPage tab="ambulances" />} />
            <Route path="analytics" element={<HospitalAnalyticsPage />} />
            <Route path="notifications" element={<Navigate to="/hospital/requests" replace />} />
            <Route path="profile" element={<HospitalPage tab="profile" />} />
            <Route path="settings" element={<HospitalSettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Route>
  </Routes>
);

export default HospitalPortal;
