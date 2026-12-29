import { useEffect, useState } from 'react';

/**
 * Shared connectivity feedback for every operational role.
 * TanStack Query handles reconnect refetching; this banner only reports browser connectivity
 * and never implies that an API operation succeeded while offline.
 */
export const NetworkStatusBanner = () => {
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div role="alert" aria-live="assertive" className="sticky top-0 z-[100] flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
      <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <line x1="2" y1="2" x2="22" y2="22" />
        <path d="M8.5 16.5a5 5 0 0 1 7 0" />
        <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
        <path d="M10.71 5.05A16 16 0 0 1 22.56 9" />
        <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88" />
        <path d="M19 12.55a10.94 10.94 0 0 1-5.17 2.39" />
        <line x1="12" y1="20" x2="12.01" y2="20" />
      </svg>
      <span>You are not connected to the internet. Updates may be late. ResQ will check again when you connect.</span>
    </div>
  );
};
