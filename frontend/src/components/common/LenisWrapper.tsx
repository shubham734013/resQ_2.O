import { useEffect, type ReactNode } from 'react';

export const LenisWrapper = ({ children }: { children: ReactNode }) => {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let destroyLenis: (() => void) | undefined;

    const initLenis = async () => {
      const { default: Lenis } = await import('lenis');
      if (cancelled) return;

      const lenis = new Lenis({
        duration: 1.1,
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

      function raf(time: number) {
        if (cancelled) return;
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      }

      rafId = requestAnimationFrame(raf);
      destroyLenis = () => lenis.destroy();
    };

    const timer = window.setTimeout(() => {
      void initLenis();
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (rafId) cancelAnimationFrame(rafId);
      destroyLenis?.();
    };
  }, []);

  return <>{children}</>;
};
