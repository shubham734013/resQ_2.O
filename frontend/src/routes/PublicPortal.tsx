import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { compatibilityRedirectRoutes } from './CompatibilityRedirects';
import { ROUTES } from './routePaths';
import { LandingPage } from '../pages/public/LandingPage';

const PublicLayout = lazy(() => import('../layouts/PublicLayout').then((m) => ({ default: m.PublicLayout })));
const HomePage = lazy(() => import('../pages/HomePage').then((m) => ({ default: m.HomePage })));
const AboutPage = lazy(() => import('../pages/public/AboutPage').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('../pages/public/ContactPage').then((m) => ({ default: m.ContactPage })));
const HelpPage = lazy(() => import('../pages/public/HelpPage').then((m) => ({ default: m.HelpPage })));
const PrivacyPolicyPage = lazy(() => import('../pages/public/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('../pages/public/TermsPage').then((m) => ({ default: m.TermsPage })));
const LoginPage = lazy(() => import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const AdminLoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.AdminLoginPage })));
const UnauthorizedPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.UnauthorizedPage })));
const RegistrationPage = lazy(() => import('../pages/RegistrationPage').then((m) => ({ default: m.RegistrationPage })));
const RegistrationRoleSelect = lazy(() => import('../pages/RegistrationPage').then((m) => ({ default: m.RegistrationRoleSelect })));
const ForgotPasswordPage = lazy(() => import('../pages/public/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('../pages/public/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const QuickSosPage = lazy(() => import('../pages/user/QuickSosPage').then((m) => ({ default: m.QuickSosPage })));
const PublicSharedTrackingPage = lazy(() => import('../pages/public/PublicSharedTrackingPage').then((m) => ({ default: m.PublicSharedTrackingPage })));
const PublicMedicalIdPage = lazy(() => import('../pages/public/PublicMedicalIdPage').then((m) => ({ default: m.PublicMedicalIdPage })));
const HospitalStaffAccessPage = lazy(() => import('../pages/public/HospitalStaffAccessPage').then((m) => ({ default: m.HospitalStaffAccessPage })));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

export const PublicPortal = () => (
  <Routes>
    <Route path={ROUTES.PUBLIC.HOME} element={<LandingPage />} />

    <Route element={<PublicLayout />}>
      <Route path={ROUTES.PUBLIC.EXPLORE} element={<HomePage />} />
      <Route path={ROUTES.PUBLIC.ABOUT} element={<AboutPage />} />
      <Route path={ROUTES.PUBLIC.CONTACT} element={<ContactPage />} />
      <Route path={ROUTES.PUBLIC.HELP} element={<HelpPage />} />
      <Route path={ROUTES.PUBLIC.PRIVACY} element={<PrivacyPolicyPage />} />
      <Route path={ROUTES.PUBLIC.TERMS} element={<TermsPage />} />
    </Route>

    <Route path={ROUTES.PUBLIC.LOGIN} element={<LoginPage />} />
    <Route path={ROUTES.PUBLIC.ADMIN_LOGIN} element={<AdminLoginPage />} />
    <Route path={ROUTES.PUBLIC.HOSPITAL_STAFF_ACCESS} element={<HospitalStaffAccessPage />} />
    <Route path={ROUTES.PUBLIC.REGISTER} element={<RegistrationRoleSelect />} />
    <Route path={ROUTES.PUBLIC.REGISTER_USER} element={<RegistrationPage kind="user" />} />
    <Route path={ROUTES.PUBLIC.REGISTER_HOSPITAL} element={<RegistrationPage kind="hospital" />} />
    <Route path={ROUTES.PUBLIC.REGISTER_DRIVER} element={<RegistrationPage kind="ambulance-driver" />} />
    <Route path={ROUTES.PUBLIC.REGISTER_DRIVER_LEGACY} element={<RegistrationPage kind="ambulance-driver" />} />
    <Route path={ROUTES.PUBLIC.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
    <Route path={ROUTES.PUBLIC.RESET_PASSWORD} element={<ResetPasswordPage />} />
    <Route path={ROUTES.PUBLIC.UNAUTHORIZED} element={<UnauthorizedPage />} />
    <Route path={ROUTES.PUBLIC.GUEST_SOS} element={<QuickSosPage guestMode />} />
    <Route path={ROUTES.PUBLIC.PUBLIC_TRACK()} element={<PublicSharedTrackingPage />} />
    <Route path={ROUTES.PUBLIC.PUBLIC_MEDICAL_ID()} element={<PublicMedicalIdPage />} />

    {compatibilityRedirectRoutes}
    <Route path="*" element={<NotFoundPage />} />
  </Routes>
);

export default PublicPortal;
