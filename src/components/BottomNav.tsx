import {
  CalendarPlus,
  Home,
  ListOrdered,
  Settings,
  TrendingUp,
} from 'lucide-react';
import type { PageId } from '../types';

interface BottomNavProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const MOBILE_TABS: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'monthly', label: 'Entry', icon: CalendarPlus },
  { id: 'transactions', label: 'Log', icon: ListOrdered },
  { id: 'investments', label: 'Invest', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({ activePage, onNavigate }: BottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-16 grid-cols-5">
        {MOBILE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onNavigate(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors duration-150 active:bg-surface-hover motion-reduce:transition-none ${
                isActive ? 'text-fg' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-accent" />
              )}
              <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.85} />
              <span
                className={`text-[11px] leading-none ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
