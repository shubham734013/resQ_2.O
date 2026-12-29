import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { preloadedPortals } from './portalLoader';

const LazyUserPortal = lazy(() => import('./UserPortal'));
const LazyHospitalPortal = lazy(() => import('./HospitalPortal'));
const LazyDriverPortal = lazy(() => import('./DriverPortal'));
const LazyAdminPortal = lazy(() => import('./AdminPortal'));
const LazyPublicPortal = lazy(() => import('./PublicPortal'));
const LazyAdminLoginPage = lazy(() =>
  import('../pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const LazyHospitalStaffAccessPage = lazy(() =>
  import('../pages/public/HospitalStaffAccessPage').then((m) => ({ default: m.HospitalStaffAccessPage })),
);
const LazyRegistrationPage = lazy(() =>
  import('../pages/RegistrationPage').then((m) => ({ default: m.RegistrationPage })),
);

const RouteFallback = () => (
  <div
    role="status"
    aria-live="polite"
    className="min-h-dvh-screen flex items-center justify-center bg-[#08090a] text-zinc-300 text-sm font-sans p-6"
  >
    <div className="flex items-center gap-3">
      <span className="h-4 w-4 rounded-full border-2 border-rose-500/30 border-t-rose-500 animate-spin" />
      <span>Loading view…</span>
    </div>
  </div>
);

const RouteMetaManager = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const isAdminRoute = pathname.startsWith('/admin');

    let title = 'ResQ | Emergency Response & Healthcare Coordination';
    let description =
      'ResQ connects citizens, verified hospitals, and ambulance fleets for real-time emergency dispatch and healthcare coordination.';

    if (pathname === '/explore') {
      title = 'Explore Emergency Care | ResQ';
      description = 'Locate nearby verified hospitals, emergency departments, and medical transport services.';
    } else if (pathname === '/about') {
      title = 'About ResQ | Emergency Response Platform';
      description = 'Learn how ResQ connects citizens, ambulances, and hospitals during urgent medical events.';
    } else if (pathname === '/help') {
      title = 'Help & Emergency Support | ResQ';
      description = 'Frequently asked questions, emergency numbers, and platform onboarding guidance.';
    } else if (pathname === '/contact') {
      title = 'Contact ResQ | Support & Coordination';
      description = 'Contact the ResQ support and institutional coordination team.';
    } else if (pathname === '/privacy') {
      title = 'Privacy Policy | ResQ';
      description = 'ResQ privacy notice and medical data protection commitments.';
    } else if (pathname === '/terms') {
      title = 'Terms of Service | ResQ';
      description = 'Terms and operational guidelines for using the ResQ emergency coordination platform.';
    } else if (pathname === '/login') {
      title = 'Sign In | ResQ';
      description = 'Sign in to your ResQ citizen, hospital, or ambulance driver account.';
    } else if (pathname.startsWith('/register')) {
      title = 'Create Account | ResQ';
      description = 'Create a ResQ citizen or care team account for emergency response coordination.';
    } else if (pathname === '/sos') {
      title = 'Emergency SOS | ResQ';
      description = 'Request urgent emergency assistance and share your live location with responders.';
    } else if (pathname === '/user/dashboard') {
      title = 'Citizen Dashboard | ResQ';
      description = 'Coordinate emergency help, find nearby verified hospitals, ambulances, appointments, and care inquiries.';
    } else if (pathname.startsWith('/user/hospitals')) {
      title = 'Nearby Hospitals | ResQ';
      description = 'Search verified hospitals, emergency availability, departments, and directions.';
    } else if (pathname.startsWith('/user/ambulances')) {
      title = 'Find Ambulance | ResQ';
      description = 'Locate nearby ALS/BLS ambulances and schedule medical transport.';
    } else if (pathname.startsWith('/user/appointments')) {
      title = 'Doctor Appointments | ResQ';
      description = 'Manage scheduled hospital consultations and visit requests.';
    } else if (pathname.startsWith('/user/care-inquiries') || pathname.startsWith('/user/requests')) {
      title = 'Care Inquiries | ResQ';
      description = 'Track direct hospital care inquiries and active medical coordination requests.';
    } else if (pathname === '/user/sos') {
      title = 'Quick SOS | ResQ';
      description = 'Trigger urgent emergency dispatch and broadcast your live location to responders.';
    } else if (pathname === '/user/saved') {
      title = 'Saved Locations | ResQ';
      description = 'Access your saved emergency hospitals, clinics, and preferred medical centers.';
    } else if (pathname.startsWith('/user/route')) {
      title = 'Route Navigation | ResQ';
      description = 'Turn-by-turn emergency routing and distance telemetry to nearby hospitals.';
    } else if (pathname.startsWith('/user/emergency')) {
      title = 'Emergency Dispatch Flow | ResQ';
      description = 'Step-by-step emergency triage coordination and responder matching.';
    } else if (pathname === '/user/ambulances/book') {
      title = 'Schedule Medical Transport | ResQ';
      description = 'Book scheduled non-emergency BLS, ALS, or wheelchair-accessible patient transport.';
    } else if (pathname === '/user/family') {
      title = 'Family Care Profiles | ResQ';
      description = 'Manage emergency care profiles and responder sharing preferences for family members.';
    } else if (pathname === '/user/medical-id') {
      title = 'Medical ID | ResQ';
      description = 'Maintain allergies, blood group, conditions, and emergency medical ID details.';
    } else if (pathname === '/user/medical-documents') {
      title = 'Medical Documents | ResQ';
      description = 'Store and manage prescriptions, lab reports, and emergency medical records.';
    } else if (pathname === '/user/emergency-contacts') {
      title = 'Emergency Contacts | ResQ';
      description = 'Manage trusted contacts notified automatically during an active SOS.';
    } else if (pathname === '/user/support') {
      title = 'Citizen Support | ResQ';
      description = 'Submit support tickets or post-trip feedback to the ResQ care team.';
    } else if (pathname === '/user/history') {
      title = 'Care & Dispatch History | ResQ';
      description = 'Review past emergency dispatches, appointments, and transport activity.';
    } else if (pathname === '/user/notifications') {
      title = 'Notifications | ResQ';
      description = 'View real-time dispatch alerts, appointment confirmations, and care updates.';
    } else if (pathname === '/user/profile') {
      title = 'Citizen Profile | ResQ';
      description = 'View and manage your ResQ citizen account profile and contact settings.';
    } else if (pathname === '/user/settings') {
      title = 'Accessibility & App Settings | ResQ';
      description = 'Customize language, text size, contrast preferences, and notification settings.';
    } else if (pathname.startsWith('/user/')) {
      title = 'Citizen Care Portal | ResQ';
    } else if (pathname === '/hospital/dashboard') {
      title = 'Hospital Command Hub | ResQ';
      description = 'Monitor live emergency requests, bed occupancy, department status, and today’s visits.';
    } else if (pathname.startsWith('/hospital/beds') || pathname === '/hospital/availability') {
      title = 'Hospital Bed & Capacity Management | ResQ';
      description = 'Update ICU, emergency, and ward bed availability and manage bed assignments.';
    } else if (pathname.startsWith('/hospital/appointments') || pathname.startsWith('/hospital/care-requests')) {
      title = 'Hospital Appointments & Care Requests | ResQ';
      description = 'Review patient care requests, confirm scheduled appointments, and set department hours.';
    } else if (pathname.startsWith('/hospital/requests') || pathname === '/hospital/emergency' || pathname === '/hospital/emergencies') {
      title = 'Hospital Emergency Inbox | ResQ';
      description = 'Coordinate incoming ambulance dispatches and live emergency triage requests.';
    } else if (pathname === '/hospital/analytics') {
      title = 'Hospital SLA & Analytics | ResQ';
      description = 'Inspect hospital response times, bed utilization metrics, and SLA performance.';
    } else if (pathname.startsWith('/hospital/')) {
      title = 'Hospital Command Center | ResQ';
      description = 'Manage incoming emergencies, ICU/ward bed capacity, appointments, and transfers.';
    } else if (pathname === '/driver/dashboard') {
      title = 'Driver Dispatch Console | ResQ';
      description = 'Manage active emergency offers, duty shift status, live navigation, and nearby requests.';
    } else if (pathname.startsWith('/driver/')) {
      title = 'Driver Dispatch Console | ResQ';
      description = 'Manage ambulance assignments, trip navigation, vehicle inspections, and shift status.';
    } else if (isAdminRoute) {
      title = 'Governance Console | ResQ';
      description = 'Restricted administrative governance console.';
    }

    document.title = title;

    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', description);

    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', isAdminRoute ? 'noindex, nofollow' : 'index, follow');

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!isAdminRoute) {
      if (!canonicalLink) {
        canonicalLink = document.createElement('link');
        canonicalLink.setAttribute('rel', 'canonical');
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.setAttribute('href', `${window.location.origin}${pathname}`);
    } else if (canonicalLink) {
      canonicalLink.remove();
    }
  }, [pathname]);

  return null;
};

export const AppRouter = () => {
  const UserComp = preloadedPortals.user ?? LazyUserPortal;
  const HospitalComp = preloadedPortals.hospital ?? LazyHospitalPortal;
  const DriverComp = preloadedPortals.driver ?? LazyDriverPortal;
  const AdminComp = preloadedPortals.admin ?? LazyAdminPortal;
  const PublicComp = preloadedPortals.public ?? LazyPublicPortal;

  return (
    <Suspense fallback={<RouteFallback />}>
      <RouteMetaManager />
      <Routes>
        <Route path="/admin/login" element={<LazyAdminLoginPage />} />
        <Route path="/hospital/staff/access" element={<LazyHospitalStaffAccessPage />} />
        <Route path="/hospital/register" element={<LazyRegistrationPage kind="hospital" />} />
        <Route path="/driver/register" element={<LazyRegistrationPage kind="ambulance-driver" />} />
        <Route path="/user/*" element={<UserComp />} />
        <Route path="/hospital/*" element={<HospitalComp />} />
        <Route path="/driver/*" element={<DriverComp />} />
        <Route path="/admin/*" element={<AdminComp />} />
        <Route path="/*" element={<PublicComp />} />
      </Routes>
    </Suspense>
  );
};
