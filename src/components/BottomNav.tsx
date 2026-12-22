import { ArrowLeftRight, Home, PlusCircle, Settings, TrendingUp } from 'lucide-react';
import type { PageId } from '../types';

interface BottomNavProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenAddModal: () => void;
  uncategorizedCount: number;
  unassignedInvestmentsCount?: number;
}

export function BottomNav({
  activePage,
  onNavigate,
  onOpenAddModal,
  uncategorizedCount,
  unassignedInvestmentsCount = 0,
}: BottomNavProps) {
  const navItems: Array<
    | { kind: 'page'; id: PageId; label: string; icon: typeof Home }
    | { kind: 'action'; id: 'add'; label: string; icon: typeof PlusCircle }
  > = [
    { kind: 'page', id: 'home', label: 'Home', icon: Home },
    { kind: 'page', id: 'transactions', label: 'Txns', icon: ArrowLeftRight },
    { kind: 'action', id: 'add', label: 'Add', icon: PlusCircle },
    { kind: 'page', id: 'investments', label: 'Invest', icon: TrendingUp },
    { kind: 'page', id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md md:hidden dark:border-[#2A3346] dark:bg-[#181F2E]/95"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="grid h-16 grid-cols-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.kind === 'page' && activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.kind === 'action') {
                  onOpenAddModal();
                } else {
                  onNavigate(item.id);
                }
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 transition active:bg-slate-50 dark:active:bg-[#2A3346]/40 ${
                isActive
                  ? 'text-[#3B82F6]'
                  : item.kind === 'action'
                    ? 'text-[#0F172A] dark:text-slate-200'
                    : 'text-[#64748B] dark:text-slate-400'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#3B82F6]" />
              )}
              <div className="relative">
                <Icon
                  className={`h-5 w-5 ${
                    item.kind === 'action' ? 'text-[#3B82F6]' : ''
                  }`}
                  strokeWidth={isActive || item.kind === 'action' ? 2.2 : 1.85}
                />
                {item.id === 'transactions' && uncategorizedCount > 0 && (
                  <span className="tabular-nums absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FEF3C7] px-1 text-[9px] font-bold text-[#B45309] ring-1 ring-white dark:bg-amber-900/90 dark:text-amber-200 dark:ring-[#181F2E]">
                    {uncategorizedCount > 99 ? '99+' : uncategorizedCount}
                  </span>
                )}
                {item.id === 'investments' && unassignedInvestmentsCount > 0 && (
                  <span className="tabular-nums absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-100 px-1 text-[9px] font-bold text-[#3B82F6] ring-1 ring-white dark:bg-[#3B82F6] dark:text-white dark:ring-[#181F2E]">
                    {unassignedInvestmentsCount > 99 ? '99+' : unassignedInvestmentsCount}
                  </span>
                )}
              </div>
              <span
                className={`text-[11px] leading-none ${
                  isActive || item.kind === 'action' ? 'font-semibold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
