import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Home,
  LogOut,
  Settings,
  SlidersHorizontal,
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
import { AppLogo, BrandLockup } from '../Logo';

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

const MOBILE_NAV_ITEMS: Array<{ id: PageId; label: string; icon: typeof Home }> = [
  NAV_ITEMS[1], // Monthly entry (left)
  NAV_ITEMS[0], // Home (centre)
  NAV_ITEMS[2], // Investments (right)
];

export function ResponsiveShell({
  activePage,
  onNavigate,
  cloudSession,
  children,
}: ResponsiveShellProps) {
  // Default collapsed (72px) on load; expands to 240px overlay
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const desktopAccountRef = useRef<HTMLDivElement>(null);
  const mobileAccountRef = useRef<HTMLDivElement>(null);

  const navItemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{
    top: number;
    height: number;
    visible: boolean;
  }>({ top: 0, height: 0, visible: false });

  const updatePill = useCallback(() => {
    const activeEl = navItemRefs.current[activePage];
    if (!activeEl) {
      setPillStyle((prev) =>
        prev.visible ? { ...prev, visible: false } : prev
      );
      return;
    }
    setPillStyle({
      top: activeEl.offsetTop,
      height: activeEl.offsetHeight,
      visible: true,
    });
  }, [activePage]);

  useLayoutEffect(() => {
    updatePill();
  }, [updatePill, sidebarExpanded]);

  useEffect(() => {
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [updatePill]);

  useEffect(() => {
    if (!sidebarExpanded && !accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopAccountRef.current?.contains(target);
      const inMobile = mobileAccountRef.current?.contains(target);
      if (accountMenuOpen && !inDesktop && !inMobile) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (accountMenuOpen) setAccountMenuOpen(false);
        if (sidebarExpanded) setSidebarExpanded(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sidebarExpanded, accountMenuOpen]);

  const userInitial = cloudSession?.email?.trim().charAt(0).toUpperCase() || 'H';
  const displayName = (() => {
    const email = cloudSession?.email?.trim();
    if (!email) return 'Account';
    const local = email.split('@')[0] ?? email;
    const cleaned = local.replace(/\d+$/g, '').replace(/[._-]+/g, ' ').trim();
    const base = cleaned || local;
    return base.charAt(0).toUpperCase() + base.slice(1);
  })();

  const handleNavClick = (id: PageId) => {
    onNavigate(id);
    if (sidebarExpanded) setSidebarExpanded(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-fg">
      {/* Desktop/Laptop (>= 768px): Click-outside dismiss backdrop when expanded */}
      {sidebarExpanded && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarExpanded(false)}
          className="fixed inset-0 z-30 hidden bg-transparent md:block"
        />
      )}

      {/* Desktop/Laptop (>= 768px): Crisp White Docked Collapsible Left Sidebar */}
      <aside
        aria-label="Desktop navigation"
        className={`fixed top-0 left-0 z-40 hidden h-screen flex-col rounded-none border-r border-border bg-surface transition-[width] duration-220 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none md:flex ${
          sidebarExpanded
            ? 'w-[240px] shadow-[8px_0_24px_-8px_rgba(20,35,28,0.10)]'
            : 'w-[72px]'
        }`}
      >
        {/* Top Header: Brand Link + Collapse Toggle (when expanded) */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-[19px] pt-5 pb-4">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            aria-label="RupeeLog Home"
            className="group flex h-[34px] min-w-0 items-center gap-2.5 overflow-hidden text-left"
          >
            <AppLogo className="h-[34px] w-[34px] shrink-0" />
            <span
              className={`inline-flex items-baseline whitespace-nowrap text-[20px] leading-none tracking-[-0.03em] transition-opacity duration-150 motion-reduce:transition-none ${
                sidebarExpanded
                  ? 'opacity-100'
                  : 'pointer-events-none w-0 opacity-0'
              }`}
            >
              <span className="font-extrabold text-fg">Rupee</span>
              <span className="relative inline-block font-semibold text-primary">
                Log
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 -bottom-[3px] h-[3px] w-full origin-left scale-x-[0.72] rounded-full bg-accent-bar transition-transform duration-200 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
                />
              </span>
            </span>
          </button>

          {sidebarExpanded && (
            <button
              type="button"
              onClick={() => setSidebarExpanded(false)}
              aria-expanded={true}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-bg hover:text-fg active:scale-95 motion-reduce:transition-none"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Middle: Navigation Items with Soft Sage Active Pill */}
        <nav aria-label="Main navigation" className="flex-1 px-[14px] py-3">
          <div className="relative space-y-1.5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 rounded-xl bg-primary/10 transition-[top,height,opacity] duration-220 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none"
              style={{
                top: pillStyle.top,
                height: pillStyle.height,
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
                    navItemRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative z-10 flex h-[44px] w-full items-center rounded-xl transition-colors duration-150 motion-reduce:transition-none ${
                    isActive
                      ? 'font-semibold text-primary'
                      : 'font-medium text-fg-muted hover:bg-bg hover:text-fg'
                  }`}
                >
                  <span className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center">
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </span>
                  <span
                    className={`whitespace-nowrap pr-3 text-sm transition-opacity duration-150 motion-reduce:transition-none ${
                      sidebarExpanded
                        ? 'opacity-100'
                        : 'w-0 overflow-hidden pr-0 opacity-0'
                    }`}
                  >
                    {item.label}
                  </span>

                  {!sidebarExpanded && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-fg opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                    >
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Footer: Expand Chevron (when collapsed) + User Profile */}
        <div
          ref={desktopAccountRef}
          className="relative space-y-1.5 border-t border-border p-[14px]"
        >
          {!sidebarExpanded && (
            <button
              type="button"
              onClick={() => setSidebarExpanded(true)}
              aria-expanded={false}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="group relative flex h-[44px] w-full items-center justify-center rounded-xl text-fg-muted transition-colors duration-150 hover:bg-bg hover:text-fg active:scale-95 motion-reduce:transition-none"
            >
              <ChevronRight className="h-4 w-4" />
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-fg opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
              >
                Expand sidebar
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-label="Account menu"
            aria-expanded={accountMenuOpen}
            className="flex h-[44px] w-full items-center rounded-xl text-left transition-colors duration-150 hover:bg-bg motion-reduce:transition-none"
          >
            <span className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                {userInitial}
              </span>
            </span>

            {sidebarExpanded && (
              <span className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold leading-tight text-fg">
                    {displayName}
                  </span>
                  <span className="mt-0.5 block text-xs leading-tight text-fg-muted">
                    Account
                  </span>
                </span>
                <SlidersHorizontal className="h-4 w-4 shrink-0 text-fg-muted" />
              </span>
            )}
          </button>

          {accountMenuOpen && (
            <div
              role="menu"
              className="card-flat absolute bottom-3 left-[calc(100%+10px)] z-50 w-60 p-1.5 text-fg shadow-[0_12px_28px_-8px_rgba(20,35,28,0.12)]"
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
                  handleNavClick('settings');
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
      </aside>

      {/* Mobile (< 768px): Slim Top Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-surface/85 backdrop-blur-md md:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="RupeeLog Home"
            className="group inline-flex min-h-[44px] shrink-0 items-center rounded-lg pr-1 text-left"
          >
            <BrandLockup />
          </button>

          <div className="relative" ref={mobileAccountRef}>
            <button
              type="button"
              onClick={() => setAccountMenuOpen((prev) => !prev)}
              aria-label="Account menu"
              aria-expanded={accountMenuOpen}
              className="inline-flex h-10 w-10 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-primary text-sm font-bold text-white transition-opacity duration-150 hover:opacity-90 motion-reduce:transition-none"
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

      {/* Main Content Wrapper: permanently offset by 72px on desktop so expanded 240px sidebar glides over cleanly */}
      <div className="flex min-w-0 w-full flex-1 flex-col md:ml-[72px] md:w-[calc(100%-72px)]">
        <main className="mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-4 py-6 pb-28 md:px-6 md:py-6 md:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile (< 768px): Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-3 items-end px-2 py-1.5">
          {MOBILE_NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            const isCenter = tab.id === 'home';

            if (isCenter) {
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onNavigate(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 transition-colors duration-150 motion-reduce:transition-none ${
                    isActive
                      ? 'font-semibold text-primary'
                      : 'font-medium text-fg-muted hover:text-fg'
                  }`}
                >
                  <span className="-mt-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-sm">
                    <Icon className="h-5 w-5" strokeWidth={2.1} />
                  </span>
                  <span className="text-[11px] leading-none">{tab.label}</span>
                </button>
              );
            }

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-2 py-1 transition-colors duration-150 motion-reduce:transition-none ${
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
