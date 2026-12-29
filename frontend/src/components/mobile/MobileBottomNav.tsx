import type { ElementType } from 'react';
import { NavLink } from 'react-router-dom';

export interface MobileBottomNavItem {
  label: string;
  icon: ElementType;
  path?: string;
  onClick?: () => void;
  badgeCount?: number;
  isActive?: boolean;
}

interface MobileBottomNavProps {
  items: MobileBottomNavItem[];
  ariaLabel: string;
  theme?: 'dark' | 'light';
}

export const MobileBottomNav = ({
  items,
  ariaLabel,
  theme = 'dark',
}: MobileBottomNavProps) => {
  const isLight = theme === 'light';
  return (
    <nav
      aria-label={ariaLabel}
      className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t safe-pb px-1.5 pt-1.5 backdrop-blur-xl ${
        isLight
          ? 'border-slate-200 bg-white/95 text-slate-700'
          : 'border-white/10 bg-zinc-950/95 text-zinc-300'
      }`}
    >
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => {
          const Icon = item.icon;
          const badge = item.badgeCount && item.badgeCount > 0 ? item.badgeCount : null;

          if (item.onClick && !item.path) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl px-1 py-1 text-[11px] font-medium transition-colors ${
                  item.isActive
                    ? isLight
                      ? 'bg-teal-50 text-teal-700'
                      : 'bg-rose-500/15 text-rose-300'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-zinc-400 hover:bg-white/[0.05]'
                }`}
              >
                <Icon className="h-4 w-4 mb-0.5 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
                {badge !== null && (
                  <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </button>
            );
          }

          return (
            <NavLink
              key={item.label}
              to={item.path ?? '#'}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center min-h-[48px] rounded-xl px-1 py-1 text-[11px] font-medium transition-colors ${
                  isActive
                    ? isLight
                      ? 'bg-teal-50 text-teal-700'
                      : 'bg-rose-500/15 text-rose-300'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-zinc-400 hover:bg-white/[0.05]'
                }`
              }
            >
              <Icon className="h-4 w-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
              {badge !== null && (
                <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};
