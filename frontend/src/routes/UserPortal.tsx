import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RoleRoute, AccountStatusGuard } from './ProtectedRoute';
import { UserLayout } from '../layouts/UserLayout';
import { UserDashboardPage } from '../pages/user/UserDashboardPage';

const QuickSosPage = lazy(() => import('../pages/user/QuickSosPage').then((m) => ({ default: m.QuickSosPage })));
const SearchPage = lazy(() => import('../pages/SearchPage').then((m) => ({ default: m.SearchPage })));
const FacilityDetailPage = lazy(() => import('../pages/FacilityDetailPage').then((m) => ({ default: m.FacilityDetailPage })));
const CitizenAppointmentsPage = lazy(() => import('../pages/CitizenAppointmentsPage').then((m) => ({ default: m.CitizenAppointmentsPage })));
const EmergencyPage = lazy(() => import('../pages/EmergencyPage').then((m) => ({ default: m.EmergencyPage })));
const UserAmbulancesPage = lazy(() => import('../pages/user/UserAmbulancesPage').then((m) => ({ default: m.UserAmbulancesPage })));
const UserTrackingPage = lazy(() => import('../pages/user/UserTrackingPage').then((m) => ({ default: m.UserTrackingPage })));
const UserNotificationsPage = lazy(() => import('../pages/user/UserNotificationsPage').then((m) => ({ default: m.UserNotificationsPage })));
const ProfilePage = lazy(() => import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const UserSettingsPage = lazy(() => import('../pages/user/UserSettingsPage').then((m) => ({ default: m.UserSettingsPage })));
const RouteNavigationPage = lazy(() => import('../pages/RouteNavigationPage').then((m) => ({ default: m.RouteNavigationPage })));
const SavedPage = lazy(() => import('../pages/SavedPage').then((m) => ({ default: m.SavedPage })));
const FamilyCarePage = lazy(() => import('../pages/user/FamilyCarePage').then((m) => ({ default: m.FamilyCarePage })));
const MedicalIdPage = lazy(() => import('../pages/user/MedicalIdPage').then((m) => ({ default: m.MedicalIdPage })));
const EmergencyContactsPage = lazy(() => import('../pages/user/EmergencyContactsPage').then((m) => ({ default: m.EmergencyContactsPage })));
const ScheduledTransportPage = lazy(() => import('../pages/user/ScheduledTransportPage').then((m) => ({ default: m.ScheduledTransportPage })));
const MedicalDocumentsPage = lazy(() => import('../pages/user/MedicalDocumentsPage').then((m) => ({ default: m.MedicalDocumentsPage })));
const UserSupportPage = lazy(() => import('../pages/user/UserSupportPage').then((m) => ({ default: m.UserSupportPage })));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

export const UserPortal = () => (
  <Routes>
    <Route element={<RequireAuth />}>
      <Route element={<RoleRoute allowedRoles={['USER']} />}>
        <Route element={<AccountStatusGuard />}>
          <Route element={<UserLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<UserDashboardPage />} />
            <Route path="sos" element={<QuickSosPage />} />
            <Route path="hospitals" element={<SearchPage />} />
            <Route path="hospitals/:id" element={<FacilityDetailPage />} />
            <Route path="saved" element={<SavedPage />} />
            <Route path="route" element={<RouteNavigationPage />} />
            <Route path="route/:facilityId" element={<RouteNavigationPage />} />
            <Route path="appointments" element={<CitizenAppointmentsPage initialTab="appointments" />} />
            <Route path="appointments/:appointmentId" element={<CitizenAppointmentsPage initialTab="appointments" />} />
            <Route path="care-inquiries" element={<CitizenAppointmentsPage initialTab="requests" />} />
            <Route path="requests" element={<CitizenAppointmentsPage initialTab="requests" />} />
            <Route path="requests/:requestId" element={<CitizenAppointmentsPage initialTab="requests" />} />
            <Route path="emergencies" element={<CitizenAppointmentsPage initialTab="requests" />} />
            <Route path="emergency" element={<EmergencyPage />} />
            <Route path="emergency/:requestId" element={<EmergencyPage />} />
            <Route path="ambulances" element={<UserAmbulancesPage />} />
            <Route path="ambulances/book" element={<ScheduledTransportPage />} />
            <Route path="tracking/:requestId" element={<UserTrackingPage />} />
            <Route path="family" element={<FamilyCarePage />} />
            <Route path="medical-id" element={<MedicalIdPage />} />
            <Route path="medical-documents" element={<MedicalDocumentsPage />} />
            <Route path="emergency-contacts" element={<EmergencyContactsPage />} />
            <Route path="support" element={<UserSupportPage />} />
            <Route path="history" element={<Navigate to="/user/requests" replace />} />
            <Route path="notifications" element={<UserNotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="settings" element={<UserSettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Route>
    </Route>
  </Routes>
);

export default UserPortal;
