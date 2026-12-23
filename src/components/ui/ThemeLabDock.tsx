import { Check, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getThemeMeta, THEME_LIST } from '../../theme/themeConfig';
import { useTheme } from '../../theme/ThemeProvider';

export function ThemeLabDock() {
  const { theme, setTheme, fxEnabled, toggleFx } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeMeta = getThemeMeta(theme);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="fixed bottom-24 right-4 z-40 md:bottom-5 md:right-5"
    >
      {open && (
        <div
          role="dialog"
          aria-label="Theme Lab Switcher"
          className="animate-modal fx-card mb-2.5 w-76 p-3.5 shadow-2xl"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-accent" />
              <span className="text-xs font-bold tracking-wide text-fg">
                Theme Lab
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Theme Lab"
              className="rounded-lg p-1 text-fg-muted transition hover:bg-surface-hover hover:text-fg"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            {THEME_LIST.map((item) => {
              const isSelected = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'border-accent bg-nav-active-bg text-fg'
                      : 'border-border bg-surface/60 text-fg-muted hover:border-border-hover hover:bg-surface-hover hover:text-fg'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      data-theme={item.id}
                      data-mode={item.mode}
                      className="flex h-7 w-10 shrink-0 items-center justify-center gap-0.5 rounded-lg border border-border bg-bg p-1"
                    >
                      <span className="h-3.5 w-2 rounded-xs bg-surface" />
                      <span className="h-3.5 w-2 rounded-xs bg-accent" />
                      <span className="h-3.5 w-2 rounded-xs bg-accent-2" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-fg">
                        {item.label}
                      </div>
                      <div className="truncate text-[10px] text-fg-subtle">
                        {item.tagline}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
                      <Check className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5">
            <div>
              <p className="text-xs font-semibold text-fg">Ambient FX</p>
              <p className="text-[10px] text-fg-subtle">Orbs, sheen & shimmer</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={fxEnabled}
              onClick={toggleFx}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                fxEnabled
                  ? 'border-accent bg-accent'
                  : 'border-border bg-surface-hover'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-accent-fg transition ${
                  fxEnabled ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open Theme Lab switcher"
        className="fx-dock inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-semibold text-fg transition hover:border-border-hover active:scale-[0.97]"
      >
        <Sparkles className="h-3.5 w-3.5 text-accent" />
        <span>{activeMeta.label}</span>
      </button>
    </div>
  );
}
