import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { publicRoutes } from './PublicRoutes';
import { userRoutes } from './UserRoutes';
import { hospitalRoutes } from './HospitalRoutes';
import { driverRoutes } from './DriverRoutes';
import { adminRoutes } from './AdminRoutes';
import { compatibilityRedirectRoutes } from './CompatibilityRedirects';
import { NotFoundPage } from '../pages/public/NotFoundPage';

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

export const AppRouter = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* 1. Public Marketing, Auth & Registration Routes */}
        {publicRoutes}

        {/* 2. Backward Compatibility Redirects for Legacy URLs */}
        {compatibilityRedirectRoutes}

        {/* 3. Dedicated User (Citizen) Namespace: /user/* */}
        {userRoutes}

        {/* 4. Dedicated Hospital Command Center Namespace: /hospital/* */}
        {hospitalRoutes}

        {/* 5. Dedicated Paramedic / Ambulance Driver Console Namespace: /driver/* */}
        {driverRoutes}

        {/* 6. Dedicated Administrator & Governance Namespace: /admin/* */}
        {adminRoutes}

        {/* 7. 404 Catch-All Route */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
};
