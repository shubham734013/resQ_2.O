import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface MobileBottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  theme?: 'dark' | 'light';
}

export const MobileBottomSheet = ({
  open,
  onClose,
  title,
  children,
  theme = 'dark',
}: MobileBottomSheetProps) => {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => closeButtonRef.current?.focus(), 20);
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('keydown', onKeyDown);
      };
    }
    previousFocusRef.current?.focus?.();
    previousFocusRef.current = null;
    return undefined;
  }, [open, onClose]);

  if (!open) return null;

  const isLight = theme === 'light';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          transform: dragOffsetY !== 0 ? `translateY(${dragOffsetY}px)` : undefined,
          transition: !isDragging ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
          setIsDragging(true);
        }}
        onTouchMove={(e) => {
          if (touchStartYRef.current === null) return;
          const delta = (e.touches[0]?.clientY ?? touchStartYRef.current) - touchStartYRef.current;
          // Rubber-band resistance at boundary (max ±28px)
          const damped = Math.max(-28, Math.min(28, delta * 0.25));
          setDragOffsetY(damped);
        }}
        onTouchEnd={() => {
          touchStartYRef.current = null;
          setIsDragging(false);
          setDragOffsetY(0);
        }}
        className={`relative z-10 w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border shadow-2xl max-h-[85dvh] flex flex-col safe-pb motion-reduce:transform-none ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-zinc-950 border-white/15 text-zinc-100'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-4 border-b ${
            isLight ? 'border-slate-200' : 'border-white/10'
          }`}
        >
          <h2 id={titleId} className="text-base font-semibold">
            {title}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className={`min-h-[48px] min-w-[48px] -mr-2 flex items-center justify-center rounded-xl transition-colors ${
              isLight ? 'text-slate-600 hover:bg-slate-100' : 'text-zinc-400 hover:bg-white/[0.08]'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-4">{children}</div>
      </div>
    </div>
  );
};
