import {
  CalendarPlus,
  Home,
  LogOut,
  Settings,
  TrendingUp,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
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
  { id: 'monthly', label: 'Monthly entry', icon: CalendarPlus },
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

  const navRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{
    left: number;
    width: number;
    visible: boolean;
  }>({ left: 0, width: 0, visible: false });

  const updatePill = useCallback(() => {
    const activeEl = tabRefs.current[activePage];
    if (!activeEl) {
      setPillStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    setPillStyle({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      visible: true,
    });
  }, [activePage]);

  useLayoutEffect(() => {
    updatePill();
  }, [updatePill]);

  useEffect(() => {
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [updatePill]);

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

  const userInitial = cloudSession?.email?.trim().charAt(0).toUpperCase() || 'R';

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-fg">
      {/* Full-bleed Sticky Top Bar (Desktop & Mobile) */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-4 md:h-16 md:px-6">
          {/* Left group: Brand + Desktop Nav Pill */}
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex min-h-[44px] shrink-0 items-center gap-2.5 rounded-full pr-2 text-left"
            >
              <AppLogo className="h-8 w-8 shrink-0" />
              <span className="text-lg font-bold text-fg">RupeeLog</span>
            </button>

            {/* Desktop Nav Pill with sliding #0F5C45 active pill (md+) */}
            <nav
              aria-label="Main navigation"
              className="hidden items-center md:flex"
            >
              <div
                ref={navRef}
                className="relative flex items-center gap-1 rounded-full bg-[#EDF1EE] p-1"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-1 rounded-full bg-primary transition-[left,width,opacity] duration-250 ease-out motion-reduce:transition-none"
                  style={{
                    left: pillStyle.left,
                    width: pillStyle.width,
                    opacity: pillStyle.visible ? 1 : 0,
                  }}
                />
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        tabRefs.current[item.id] = el;
                      }}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative z-10 inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-250 motion-reduce:transition-none ${
                        isActive ? 'text-white' : 'text-fg-muted hover:text-fg'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>

          {/* Right: Circular Account Initial Button & Dropdown */}
          <div className="relative" ref={accountMenuRef}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-label="Account menu"
              aria-expanded={accountMenuOpen}
              className={`inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border text-sm font-bold transition-colors duration-150 motion-reduce:transition-none ${
                accountMenuOpen
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-[#EDF1EE] text-fg hover:border-input-border'
              }`}
            >
              {userInitial}
            </button>

            {accountMenuOpen && (
              <div
                role="menu"
                className="card-flat absolute right-0 mt-2 w-60 p-1.5 shadow-[0_12px_28px_-8px_rgba(20,35,28,0.12)]"
              >
                <div className="border-b border-border px-3 py-2.5">
                  <p className="text-xs font-medium text-fg-muted">Account</p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-fg">
                    {cloudSession?.email ?? 'Local mode'}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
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
                    role="menuitem"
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

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 pb-28 md:px-6 md:py-8 md:pb-12">
        {children}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (< md) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid grid-cols-3 items-end px-2 py-1.5">
          {NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            const isCenterMonthly = tab.id === 'monthly';

            if (isCenterMonthly) {
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex min-h-[48px] flex-col items-center justify-end gap-1 px-2 py-0.5 transition-colors duration-150 motion-reduce:transition-none"
                >
                  <span
                    className={`-mt-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-sm transition-transform duration-150 motion-reduce:transition-none ${
                      isActive ? 'ring-2 ring-primary/25' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <span
                    className={`text-[11px] leading-none ${
                      isActive
                        ? 'font-semibold text-primary'
                        : 'font-medium text-fg-muted'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-end gap-1 rounded-lg px-2 py-0.5 transition-colors duration-150 motion-reduce:transition-none ${
                  isActive
                    ? 'font-semibold text-primary'
                    : 'font-medium text-fg-muted hover:text-fg'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={2} />
                <span className="text-[11px] leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
