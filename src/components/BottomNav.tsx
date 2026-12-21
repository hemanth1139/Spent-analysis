import { ArrowLeftRight, Home, Plus, Settings } from 'lucide-react';
import type { PageId } from '../types';

interface BottomNavProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenAddModal: () => void;
  uncategorizedCount: number;
}

const MOBILE_TABS: Array<{
  id: PageId;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'transactions', label: 'Txns', icon: ArrowLeftRight },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({
  activePage,
  onNavigate,
  onOpenAddModal,
  uncategorizedCount,
}: BottomNavProps) {
  return (
    <>
      {/* Floating "+" Action Button above the bottom nav bar */}
      <button
        type="button"
        onClick={onOpenAddModal}
        aria-label="Add manual transaction"
        className="fixed right-4 bottom-20 z-30 flex h-13 w-13 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg shadow-blue-600/30 transition active:scale-95 hover:bg-blue-700 md:hidden"
      >
        <Plus className="h-6 w-6 stroke-[2.5]" />
      </button>

      {/* Fixed Bottom Navigation Bar (3 clean tabs) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md md:hidden dark:border-slate-700/80 dark:bg-[#1E293B]/95"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid h-16 grid-cols-3">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 transition active:bg-slate-50 dark:active:bg-slate-800/60 ${
                  isActive
                    ? 'text-[#2563EB] dark:text-blue-400'
                    : 'text-[#64748B] dark:text-slate-400'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#2563EB] dark:bg-blue-400" />
                )}
                <div className="relative">
                  <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 1.85} />
                  {tab.id === 'transactions' && uncategorizedCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FEF3C7] px-1 text-[9px] font-bold text-[#B45309] ring-1 ring-white dark:bg-amber-900/90 dark:text-amber-200 dark:ring-[#1E293B]">
                      {uncategorizedCount > 99 ? '99+' : uncategorizedCount}
                    </span>
                  )}
                </div>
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
    </>
  );
}
