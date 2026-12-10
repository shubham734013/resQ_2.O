import { Route } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { LandingPage } from '../pages/public/LandingPage';
import { HomePage } from '../pages/HomePage';
import { AboutPage } from '../pages/public/AboutPage';
import { ContactPage } from '../pages/public/ContactPage';
import { HelpPage } from '../pages/public/HelpPage';
import { PrivacyPolicyPage } from '../pages/public/PrivacyPolicyPage';
import { TermsPage } from '../pages/public/TermsPage';
import { LoginPage } from '../pages/LoginPage';
import { AdminLoginPage, UnauthorizedPage } from '../pages/AuthPages';
import { RegistrationPage, RegistrationRoleSelect } from '../pages/RegistrationPage';
import { ForgotPasswordPage } from '../pages/public/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/public/ResetPasswordPage';
import { QuickSosPage } from '../pages/user/QuickSosPage';
import { PublicSharedTrackingPage } from '../pages/public/PublicSharedTrackingPage';
import { PublicMedicalIdPage } from '../pages/public/PublicMedicalIdPage';
import { HospitalStaffAccessPage } from '../pages/public/HospitalStaffAccessPage';
import { ROUTES } from './routePaths';

export const publicRoutes = (
  <>
    {/* First-Look Landing Experience */}
    <Route path={ROUTES.PUBLIC.HOME} element={<LandingPage />} />

    {/* Public Static & Marketing Pages with Public Layout */}
    <Route element={<PublicLayout />}>
      <Route path={ROUTES.PUBLIC.EXPLORE} element={<HomePage />} />
      <Route path={ROUTES.PUBLIC.ABOUT} element={<AboutPage />} />
      <Route path={ROUTES.PUBLIC.CONTACT} element={<ContactPage />} />
      <Route path={ROUTES.PUBLIC.HELP} element={<HelpPage />} />
      <Route path={ROUTES.PUBLIC.PRIVACY} element={<PrivacyPolicyPage />} />
      <Route path={ROUTES.PUBLIC.TERMS} element={<TermsPage />} />
    </Route>

    {/* Dedicated Authentication & Onboarding Routes */}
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
  </>
);
