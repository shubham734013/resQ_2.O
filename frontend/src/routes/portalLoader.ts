import type { ComponentType } from 'react';

export type PortalKey = 'user' | 'hospital' | 'driver' | 'admin' | 'public';

export const preloadedPortals: Partial<Record<PortalKey, ComponentType>> = {};

export const preloadInitialPortal = async (pathname: string): Promise<void> => {
  try {
    if (
      pathname === '/admin/login' ||
      pathname === '/hospital/staff/access' ||
      pathname === '/hospital/register' ||
      pathname === '/driver/register'
    ) {
      preloadedPortals.public = (await import('./PublicPortal')).default;
    } else if (pathname.startsWith('/user')) {
      preloadedPortals.user = (await import('./UserPortal')).default;
    } else if (pathname.startsWith('/hospital')) {
      preloadedPortals.hospital = (await import('./HospitalPortal')).default;
    } else if (pathname.startsWith('/driver')) {
      preloadedPortals.driver = (await import('./DriverPortal')).default;
    } else if (pathname.startsWith('/admin')) {
      preloadedPortals.admin = (await import('./AdminPortal')).default;
    } else {
      preloadedPortals.public = (await import('./PublicPortal')).default;
    }
  } catch {
    // Fall back to Suspense lazy boundary on error
  }
};
