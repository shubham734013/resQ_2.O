import { useEffect, useState, type ReactNode } from 'react';

interface CrossfadeIconButtonProps {
  active: boolean;
  pending?: boolean;
  confirmed?: boolean;
  onClick: () => void;
  activeIcon: ReactNode;
  inactiveIcon: ReactNode;
  activeLabel: string;
  inactiveLabel: string;
  className?: string;
}

/**
 * Fixed-size 44x44+ accessible icon toggle with crossfade + subtle blur,
 * pulse-to-confirm on server confirmation, and prefers-reduced-motion support.
 */
export const CrossfadeIconButton = ({
  active,
  pending = false,
  confirmed = false,
  onClick,
  activeIcon,
  inactiveIcon,
  activeLabel,
  inactiveLabel,
  className = '',
}: CrossfadeIconButtonProps) => {
  const [pulsing, setPulsing] = useState(false);

  useEffect(() => {
    if (!confirmed) return;
    const start = window.setTimeout(() => setPulsing(true), 0);
    const end = window.setTimeout(() => setPulsing(false), 500);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(end);
    };
  }, [confirmed]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={active ? activeLabel : inactiveLabel}
      className={`relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl transition-all duration-200 ${
        pulsing ? 'ring-2 ring-emerald-400/70 scale-105' : ''
      } ${pending ? 'opacity-80' : ''} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-center transition-all duration-200 motion-reduce:transition-none ${
          active ? 'opacity-100 blur-0 scale-100' : 'opacity-0 blur-[2px] scale-90 motion-reduce:blur-none motion-reduce:scale-100'
        }`}
      >
        {activeIcon}
      </span>
      <span
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-center transition-all duration-200 motion-reduce:transition-none ${
          !active ? 'opacity-100 blur-0 scale-100' : 'opacity-0 blur-[2px] scale-90 motion-reduce:blur-none motion-reduce:scale-100'
        }`}
      >
        {inactiveIcon}
      </span>
      <span className="sr-only" aria-live="polite">
        {pending ? 'Saving…' : confirmed ? `${active ? activeLabel : inactiveLabel} confirmed` : ''}
      </span>
    </button>
  );
};

interface RevealMaskProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Lightweight mask reveal using CSS grid-template-rows; prevents unrevealed
 * controls from receiving invisible keyboard focus.
 */
export const RevealMask = ({ open, children, className = '' }: RevealMaskProps) => (
  <div
    aria-hidden={!open}
    // @ts-expect-error inert is supported in modern browsers
    inert={!open ? '' : undefined}
    className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
      open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
    } ${className}`}
  >
    <div className="overflow-hidden">{children}</div>
  </div>
);
