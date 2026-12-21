import {
  ArrowLeftRight,
  Home,
  Monitor,
  Moon,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type { PageId, ThemePreference } from '../types';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  uncategorizedCount: number;
  transactionCount: number;
  themePreference: ThemePreference;
  isDark: boolean;
  onCycleTheme: () => void;
}

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  uncategorizedCount,
  transactionCount,
  themePreference,
  isDark,
  onCycleTheme,
}: SidebarProps) {
  const handleSelect = (page: PageId) => {
    onNavigate(page);
    onCloseMobile();
  };

  const renderThemeIcon = () => {
    if (themePreference === 'system') {
      return <Monitor className="h-3.5 w-3.5 text-[#64748B] dark:text-slate-400" />;
    }
    if (isDark) {
      return <Moon className="h-3.5 w-3.5 text-blue-400" />;
    }
    return <Sun className="h-3.5 w-3.5 text-amber-600" />;
  };

  const navContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-4 dark:border-slate-700/80">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
            <Wallet className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-[#0F172A] dark:text-white">
              Kotak Ledger
            </h1>
            <p className="text-[10px] font-medium text-[#64748B] dark:text-slate-400">
              811 Personal Finance
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Nav Links (3 items only) */}
      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] transition ${
                isActive
                  ? 'bg-blue-50 font-semibold text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400'
                  : 'font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition ${
                  isActive
                    ? 'text-[#2563EB] dark:text-blue-400'
                    : 'text-slate-400 group-hover:text-[#0F172A] dark:text-slate-500 dark:group-hover:text-slate-200'
                }`}
                strokeWidth={isActive ? 2.2 : 1.85}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {item.id === 'transactions' && uncategorizedCount > 0 && (
                <span className="tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FEF3C7] px-1.5 text-[10px] font-semibold text-[#B45309] dark:bg-amber-900/50 dark:text-amber-300">
                  {uncategorizedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer: Theme Indicator Button + Local Privacy Status */}
      <div className="space-y-3 border-t border-[#E2E8F0] p-3 dark:border-slate-700/80">
        <button
          type="button"
          onClick={onCycleTheme}
          title="Cycle theme: System, Light, Dark"
          aria-label={`Theme: ${THEME_LABELS[themePreference]}. Click to cycle theme.`}
          className="flex w-full items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <span className="inline-flex items-center gap-2">
            {renderThemeIcon()}
            <span>{THEME_LABELS[themePreference]}</span>
          </span>
          <span className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400">
            {themePreference === 'system' ? (isDark ? 'Dark' : 'Light') : 'Theme'}
          </span>
        </button>

        <div className="px-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#64748B] dark:text-slate-400">Local Storage</span>
            <span className="inline-flex items-center gap-1 font-semibold text-[#047857] dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-[#047857] dark:bg-emerald-400" />
              Synced
            </span>
          </div>
          <p className="mt-0.5 text-[10px] text-[#64748B] dark:text-slate-500">
            <span className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-300">
              {transactionCount.toLocaleString('en-IN')}
            </span>{' '}
            rows stored privately in browser.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Slim Fixed Sidebar (240px) */}
      <aside className="hidden w-[240px] shrink-0 border-r border-[#E2E8F0] bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:block dark:border-slate-700/80 dark:bg-[#1E293B]">
        {navContent}
      </aside>

      {/* Tablet Slide-Over Drawer (768px - 1023px) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 hidden md:block lg:hidden">
          <div
            className="animate-fade-in fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] dark:bg-black/60"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[240px] border-r border-[#E2E8F0] bg-white shadow-xl dark:border-slate-700 dark:bg-[#1E293B]">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
