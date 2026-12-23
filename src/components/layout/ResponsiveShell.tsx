import {
  CalendarPlus,
  Eye,
  EyeOff,
  Home,
  ListOrdered,
  LogOut,
  Plus,
  Search,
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
  onOpenSearch: () => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  cloudSession?: { email: string; onSignOut: () => void | Promise<void> };
  children: ReactNode;
}

const DESKTOP_NAV: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'monthly', label: 'Entry', icon: CalendarPlus },
  { id: 'transactions', label: 'Transactions', icon: ListOrdered },
  { id: 'investments', label: 'Invest', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'monthly', label: 'Entry', icon: CalendarPlus },
  { id: 'transactions', label: 'Log', icon: ListOrdered },
  { id: 'investments', label: 'Invest', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function ResponsiveShell({
  activePage,
  onNavigate,
  onOpenSearch,
  privacyMode,
  onTogglePrivacy,
  cloudSession,
  children,
}: ResponsiveShellProps) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  return (
    <div className="flex min-h-screen flex-col text-fg">
      <header className="fx-dock sticky top-0 z-40 rounded-none border-x-0 border-t-0">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 md:h-16 md:gap-4">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex shrink-0 items-center gap-2.5 text-left transition-opacity duration-150 hover:opacity-90 motion-reduce:transition-none"
          >
            <AppLogo className="h-7 w-7 shrink-0 rounded-lg" />
            <span className="text-base font-bold tracking-tight text-fg">
              RupeeLog
            </span>
          </button>

          {/* Center: Desktop Nav (md+) */}
          <nav
            className="hidden items-center gap-1 md:flex lg:gap-1.5"
            aria-label="Main navigation"
          >
            {DESKTOP_NAV.map((link) => {
              const Icon = link.icon;
              const isActive = activePage === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13.5px] transition-all duration-150 active:scale-[0.98] motion-reduce:transition-none ${
                    isActive
                      ? 'border border-border-hover/60 bg-nav-active-bg font-semibold text-nav-active-fg'
                      : 'font-medium text-fg-muted hover:bg-surface-hover/60 hover:text-fg'
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0"
                    strokeWidth={isActive ? 2.1 : 1.75}
                  />
                  <span>{link.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Actions */}
          <div className="flex items-center gap-2">
            {/* Mobile Search Icon (< md) */}
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search"
              className="fx-input inline-flex h-9 w-9 items-center justify-center rounded-xl bg-surface text-fg-muted transition-colors duration-150 hover:text-fg md:hidden motion-reduce:transition-none"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Desktop Search Trigger (md+) */}
            <button
              type="button"
              onClick={onOpenSearch}
              className="fx-input hidden h-9 items-center gap-2.5 rounded-xl bg-surface px-3 text-xs text-fg-muted transition-colors duration-150 hover:text-fg md:inline-flex md:w-44 lg:w-52 motion-reduce:transition-none"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
              <span className="flex-1 text-left">Search...</span>
              <kbd className="rounded-md border border-border bg-surface-elevated px-1.5 py-0.5 font-sans text-[10px] font-medium text-fg-subtle">
                Ctrl K
              </kbd>
            </button>

            {/* Privacy Eye Toggle */}
            <button
              type="button"
              onClick={onTogglePrivacy}
              aria-label="Toggle privacy mode"
              aria-pressed={privacyMode}
              title={privacyMode ? 'Show amounts' : 'Hide amounts'}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors duration-150 motion-reduce:transition-none ${
                privacyMode
                  ? 'border-border-hover bg-nav-active-bg text-nav-active-fg'
                  : 'border-border bg-surface text-fg-muted hover:border-border-hover hover:text-fg'
              }`}
            >
              {privacyMode ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>

            {/* Quick + Log entry (md+) */}
            <button
              type="button"
              onClick={() => onNavigate('monthly')}
              className="fx-btn-primary hidden h-9 items-center gap-1.5 px-3.5 text-xs md:inline-flex"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>Log entry</span>
            </button>

            {/* Avatar / Account Menu or Local Settings Button */}
            {cloudSession ? (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-label="Account menu"
                  aria-expanded={profileMenuOpen}
                  title={cloudSession.email}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full border text-xs font-semibold transition-colors duration-150 motion-reduce:transition-none ${
                    profileMenuOpen
                      ? 'border-border-hover bg-nav-active-bg text-nav-active-fg'
                      : 'border-border bg-surface-hover text-fg hover:border-border-hover'
                  }`}
                >
                  {cloudSession.email.charAt(0).toUpperCase() || (
                    <User className="h-4 w-4" />
                  )}
                </button>

                {profileMenuOpen && (
                  <div className="fx-card animate-modal absolute right-0 mt-2 w-56 overflow-hidden rounded-xl p-1.5 shadow-xl">
                    <div className="border-b border-border px-2.5 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-fg-subtle">
                        Signed in as
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-fg">
                        {cloudSession.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onNavigate('settings');
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-fg transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none"
                    >
                      <Settings className="h-3.5 w-3.5 text-fg-muted" />
                      Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        void cloudSession.onSignOut();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-expense transition-colors duration-150 hover:bg-expense/10 motion-reduce:transition-none"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                aria-label="Settings"
                title="Settings"
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors duration-150 motion-reduce:transition-none ${
                  activePage === 'settings'
                    ? 'border-border-hover bg-nav-active-bg text-nav-active-fg'
                    : 'border-border bg-surface-hover text-fg-muted hover:border-border-hover hover:text-fg'
                }`}
              >
                <User className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 sm:px-6 md:pb-12">
        {children}
      </main>

      {/* Mobile Floating Frosted Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="fx-dock fixed inset-x-3 bottom-3 z-30 rounded-2xl pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid h-16 grid-cols-5">
          {MOBILE_NAV.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl transition-colors duration-150 active:bg-surface-hover motion-reduce:transition-none ${
                  isActive ? 'text-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                {isActive && (
                  <span className="absolute top-1 h-0.5 w-6 rounded-full bg-accent" />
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
    </div>
  );
}
