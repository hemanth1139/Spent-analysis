import {
  CalendarPlus,
  Home,
  LogOut,
  Settings,
  TrendingUp,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PageId } from '../../types';
import { AppLogo } from '../Logo';

interface ResponsiveShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  cloudSession?: { email: string; onSignOut: () => void | Promise<void> };
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'monthly', label: 'Add spending', icon: CalendarPlus },
  { id: 'investments', label: 'Investments', icon: TrendingUp },
];

export function ResponsiveShell({
  activePage,
  onNavigate,
  cloudSession,
  children,
}: ResponsiveShellProps) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-4 sm:px-6">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex min-h-[44px] shrink-0 items-center gap-2.5 text-left"
          >
            <AppLogo className="h-8 w-8 shrink-0" />
            <span className="text-lg font-bold text-fg">RupeeLog</span>
          </button>

          {/* Centre: Desktop Nav (md+) */}
          <nav
            className="hidden items-center gap-6 md:flex"
            aria-label="Main navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center border-b-2 px-1 text-sm transition-colors duration-150 motion-reduce:transition-none ${
                    isActive
                      ? 'border-primary font-semibold text-primary'
                      : 'border-transparent font-medium text-fg-muted hover:text-fg'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Account menu */}
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-label="Account menu"
              aria-expanded={accountMenuOpen}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border bg-surface text-fg transition-colors duration-150 hover:bg-bg motion-reduce:transition-none"
            >
              <User className="h-5 w-5" />
            </button>

            {accountMenuOpen && (
              <div className="card-flat absolute right-0 mt-2 w-60 overflow-hidden p-1.5">
                <div className="border-b border-border px-3 py-2.5">
                  <p className="text-xs font-medium text-fg-muted">
                    {cloudSession ? 'Signed in as' : 'Account'}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-fg">
                    {cloudSession ? cloudSession.email : 'Local mode'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    onNavigate('settings');
                  }}
                  className="mt-1 flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-fg transition-colors duration-150 hover:bg-bg motion-reduce:transition-none"
                >
                  <Settings className="h-4 w-4 text-fg-muted" />
                  Settings
                </button>

                {cloudSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void cloudSession.onSignOut();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-error transition-colors duration-150 hover:bg-bg motion-reduce:transition-none"
                  >
                    <LogOut className="h-4 w-4" />
                    Log out
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1100px] flex-1 px-4 py-6 pb-24 sm:px-6 md:py-8 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-3">
          {NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 transition-colors duration-150 motion-reduce:transition-none ${
                  isActive
                    ? 'font-semibold text-primary'
                    : 'font-medium text-fg-muted hover:text-fg'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="text-xs leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
