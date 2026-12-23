import {
  CalendarPlus,
  Home,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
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
import { AppLogo, BrandLockup } from '../Logo';

interface ResponsiveShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  cloudSession?: { email: string; onSignOut: () => void | Promise<void> };
  children: ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'rupeelog-sidebar';

function readStoredSidebarExpanded(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'collapsed';
  } catch {
    return true;
  }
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
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() =>
    readStoredSidebarExpanded()
  );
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
    if (!accountMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopAccountRef.current?.contains(target);
      const inMobile = mobileAccountRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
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

  const toggleSidebar = () => {
    setSidebarExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(
          SIDEBAR_STORAGE_KEY,
          next ? 'expanded' : 'collapsed'
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const userInitial = cloudSession?.email?.trim().charAt(0).toUpperCase() || 'R';
  const displayName = (() => {
    const email = cloudSession?.email?.trim();
    if (!email) return 'Account';
    const local = email.split('@')[0] ?? email;
    const cleaned = local.replace(/\d+$/g, '').replace(/[._-]+/g, ' ').trim();
    const base = cleaned || local;
    return base.charAt(0).toUpperCase() + base.slice(1);
  })();

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-fg">
      {/* Desktop (>= 1024px): Floating Deep Green (#0B3D2E) Sidebar */}
      <aside
        aria-label="Desktop navigation"
        className={`fixed top-4 bottom-4 left-4 z-40 hidden flex-col rounded-[20px] bg-[#0B3D2E] text-white shadow-[0_16px_40px_-12px_rgba(11,61,46,0.35)] transition-[width] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:flex ${
          sidebarExpanded ? 'w-[250px]' : 'w-[80px]'
        }`}
      >
        {/* Top: Logo on white tile + RupeeLog (pure Logo -> Nav Icons) */}
        <div className="px-4 pt-5 pb-4">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="RupeeLog Home"
            className={`group flex min-h-[44px] w-full items-center gap-2.5 overflow-hidden text-left ${
              sidebarExpanded ? '' : 'justify-center'
            }`}
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
              <AppLogo className="h-full w-full" />
            </span>
            {sidebarExpanded && (
              <span className="inline-flex items-baseline whitespace-nowrap text-[20px] leading-none tracking-[-0.03em]">
                <span className="font-extrabold text-white">Rupee</span>
                <span className="relative inline-block font-semibold text-white/90">
                  Log
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0 -bottom-[3px] h-[3px] w-full origin-left scale-x-[0.72] rounded-full bg-accent-bar transition-transform duration-200 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
                  />
                </span>
              </span>
            )}
          </button>
        </div>

        {/* Middle: Navigation Items with Sliding White Active Pill */}
        <nav aria-label="Main navigation" className="flex-1 px-3 py-2">
          <div className="relative space-y-1.5">
            {/* Sliding white active pill */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 rounded-xl bg-white shadow-xs transition-[top,height,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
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
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group relative z-10 flex h-11 w-full items-center rounded-xl transition-colors duration-200 motion-reduce:transition-none ${
                    sidebarExpanded ? 'justify-between px-3' : 'justify-center'
                  } ${
                    isActive
                      ? 'font-semibold text-[#0F5C45]'
                      : 'font-medium text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className="h-5 w-5 shrink-0" strokeWidth={2} />
                    {sidebarExpanded && (
                      <span className="truncate whitespace-nowrap text-sm">
                        {item.label}
                      </span>
                    )}
                  </span>

                  {sidebarExpanded && isActive && (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full bg-[#F2B134]"
                    />
                  )}

                  {!sidebarExpanded && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-fg opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                    >
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom: Collapse/Expand control + User Profile */}
        <div
          ref={desktopAccountRef}
          className="relative border-t border-white/15 p-3 space-y-1.5"
        >
          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={sidebarExpanded}
            aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className={`group relative flex h-10 w-full items-center gap-3 rounded-xl px-2 text-white/70 transition-colors duration-150 hover:bg-white/10 hover:text-white active:scale-[0.98] motion-reduce:transition-none ${
              sidebarExpanded ? 'justify-start' : 'justify-center px-0'
            }`}
          >
            {sidebarExpanded ? (
              <PanelLeftClose className="h-4 w-4 shrink-0" />
            ) : (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            )}
            {sidebarExpanded && (
              <span className="text-xs font-medium whitespace-nowrap">
                Collapse sidebar
              </span>
            )}
            {!sidebarExpanded && (
              <span
                role="tooltip"
                className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-fg opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
              >
                Expand sidebar
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-label="Account menu"
            aria-expanded={accountMenuOpen}
            className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors duration-150 hover:bg-white/10 motion-reduce:transition-none ${
              sidebarExpanded ? 'justify-start' : 'justify-center px-0'
            }`}
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-sm font-bold text-white">
              {userInitial}
            </span>
            {sidebarExpanded && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white leading-tight">
                  {displayName}
                </span>
                {cloudSession?.email && (
                  <span className="block truncate text-[11px] text-white/60 leading-tight mt-0.5">
                    {cloudSession.email}
                  </span>
                )}
              </span>
            )}
          </button>

          {accountMenuOpen && (
            <div
              role="menu"
              className="card-flat absolute bottom-3 left-[calc(100%+12px)] z-50 w-60 p-1.5 text-fg shadow-[0_12px_28px_-8px_rgba(20,35,28,0.16)]"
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
      </aside>

      {/* Below 1024px (< lg): Slim Top Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-surface/85 backdrop-blur-md lg:hidden">
        <div className="flex h-14 items-center justify-between px-4 sm:px-6">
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

      {/* Main Content Wrapper: moves smoothly with sidebar on lg+ so content never sits underneath it */}
      {/* Main Content Wrapper: moves smoothly with sidebar on lg+ with min-w-0 so content never clips */}
      <div
        className={`flex min-w-0 w-full flex-1 flex-col overflow-x-hidden transition-[padding-left] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          sidebarExpanded ? 'lg:pl-[282px]' : 'lg:pl-[112px]'
        }`}
      >
        <main className="mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-4 py-6 pb-28 sm:px-6 lg:pr-6 lg:pl-0 lg:py-6 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Below 1024px (< lg): Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="grid grid-cols-3 items-end px-2 py-1.5">
          {NAV_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activePage === tab.id;
            const isCenter = tab.id === 'monthly';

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
