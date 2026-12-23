import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileUp,
  HandCoins,
  LogOut,
  Palette,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CategoryIconTile } from '../components/ui/CategoryIconTile';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { CATEGORY_COLOR_PALETTE, INCOME_CATEGORY } from '../data/defaults';
import { THEME_LIST, type ThemeMeta } from '../theme/themeConfig';
import { useTheme } from '../theme/ThemeProvider';
import type { AppBackupData, AppSettings, CategoryDef } from '../types';
import { setNumberFormatLocale, type NumberFormatLocale } from '../utils/format';

interface SettingsPageProps {
  categories: CategoryDef[];
  onAddCategory: (name: string, color?: string) => void;
  onRenameCategory: (categoryId: string, newName: string) => void;
  onToggleHideCategory: (categoryId: string) => void;
  onUpdateCategoryColor: (categoryId: string, color: string) => void;
  onToggleCategoryExcludeFromSpend: (categoryId: string) => void;
  onExportData: () => void;
  onExportMonthlyCSV: () => void;
  onImportData: (data: AppBackupData) => void;
  onRequestReset: () => void;
  onLoadDemoData: () => void;
  onNotifyError: (title: string, desc?: string) => void;
  settings?: Partial<AppSettings>;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  onExportInvestmentsJSON?: () => void;
  onExportInvestmentsCSV?: () => void;
  onReorderCategory?: (categoryId: string, direction: 'up' | 'down') => void;
  cloudEmail?: string | null;
  onSignOut?: () => void;
}

function ThemeGalleryPreview({ item }: { item: ThemeMeta }) {
  return (
    <div
      data-theme={item.id}
      data-mode={item.mode}
      className="relative flex h-20 w-full flex-col justify-between overflow-hidden rounded-xl border border-border bg-bg p-2.5"
    >
      {/* Top miniature hero / gradient header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {item.swatches.map((swatch, idx) => (
            <span
              key={idx}
              className={`h-2.5 w-2.5 rounded-full border border-border ${swatch}`}
            />
          ))}
        </div>
        <span className="fx-btn-primary px-2 py-0.5 text-[9px] leading-tight">
          +₹
        </span>
      </div>

      {/* Bottom miniature card preview */}
      <div className="fx-card flex items-center justify-between gap-2 rounded-lg px-2 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-income" />
          <span className="h-1.5 w-10 rounded-full bg-fg/75" />
        </div>
        <span className="h-1.5 w-6 rounded-full bg-accent-2" />
      </div>
    </div>
  );
}

export function SettingsPage({
  categories,
  onAddCategory,
  onRenameCategory,
  onToggleHideCategory,
  onUpdateCategoryColor,
  onToggleCategoryExcludeFromSpend,
  onExportData,
  onExportMonthlyCSV,
  onImportData,
  onRequestReset,
  onLoadDemoData,
  onNotifyError,
  settings,
  onUpdateSettings,
  onExportInvestmentsJSON,
  onExportInvestmentsCSV,
  onReorderCategory,
  cloudEmail,
  onSignOut,
}: SettingsPageProps) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState(CATEGORY_COLOR_PALETTE[0]);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const { theme, setTheme, fxEnabled, toggleFx, setPrivacyMode } = useTheme();

  const [budgetInput, setBudgetInput] = useState(
    settings?.monthlyBudget ? String(settings.monthlyBudget) : ''
  );
  const [privacyDefault, setPrivacyDefault] = useState<boolean>(
    Boolean(settings?.privacyModeDefault)
  );
  const [numberFormat, setNumberFormat] = useState<NumberFormatLocale>(
    settings?.numberFormat ?? 'en-IN'
  );
  const [monthStartDay, setMonthStartDay] = useState<number>(settings?.monthStartDay ?? 1);

  useEffect(() => {
    setBudgetInput(settings?.monthlyBudget ? String(settings.monthlyBudget) : '');
  }, [settings?.monthlyBudget]);

  useEffect(() => {
    if (settings?.privacyModeDefault !== undefined) {
      setPrivacyDefault(settings.privacyModeDefault);
    }
  }, [settings?.privacyModeDefault]);

  useEffect(() => {
    if (settings?.numberFormat) {
      setNumberFormat(settings.numberFormat);
    }
  }, [settings?.numberFormat]);

  useEffect(() => {
    if (settings?.monthStartDay !== undefined) {
      setMonthStartDay(settings.monthStartDay);
    }
  }, [settings?.monthStartDay]);

  const handleCreateCategory = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    onAddCategory(trimmed, newCategoryColor);
    setNewCategoryName('');
  };

  const handleSaveRename = (catId: string) => {
    const trimmed = editingCatName.trim();
    if (trimmed) {
      onRenameCategory(catId, trimmed);
    }
    setEditingCatId(null);
  };

  const handleSaveBudget = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (trimmed === '') {
      onUpdateSettings?.({ monthlyBudget: undefined });
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    onUpdateSettings?.({ monthlyBudget: parsed });
  };

  const handleTogglePrivacyDefault = () => {
    const next = !privacyDefault;
    setPrivacyDefault(next);
    setPrivacyMode(next);
    onUpdateSettings?.({ privacyModeDefault: next });
  };

  const handleNumberFormatChange = (locale: NumberFormatLocale) => {
    setNumberFormat(locale);
    setNumberFormatLocale(locale);
    onUpdateSettings?.({ numberFormat: locale });
  };

  const handleMonthStartChange = (day: number) => {
    const clamped = Math.min(28, Math.max(1, day));
    setMonthStartDay(clamped);
    onUpdateSettings?.({ monthStartDay: clamped });
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppBackupData;
        if (!parsed || !Array.isArray(parsed.transactions)) {
          onNotifyError('Invalid file', 'Backup file must contain transactions.');
          return;
        }
        onImportData(parsed);
      } catch {
        onNotifyError('Invalid JSON', 'Could not read the selected file.');
      }
    };
    reader.readAsText(file);
  };

  const spendingCategories = categories.filter((c) => c.name !== INCOME_CATEGORY);

  return (
    <div className="fx-enter mx-auto w-full max-w-5xl space-y-4 sm:space-y-6">
      {/* 1. Appearance: Theme Gallery + Ambient FX */}
      <SpotlightCard className="p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-fg-muted" />
          <h2 className="fx-heading text-sm font-semibold text-fg">Appearance</h2>
        </div>
        <p className="mt-1 text-xs text-fg-muted">
          Choose a theme personality with live surface physics, gradients, and ambient effects.
        </p>

        <div
          role="group"
          aria-label="Theme gallery"
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {THEME_LIST.map((item) => {
            const isActive = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setTheme(item.id)}
                className={`flex flex-col gap-2.5 rounded-xl border p-3 text-left transition-all duration-150 active:scale-[0.98] ${
                  isActive
                    ? 'border-accent bg-nav-active-bg ring-1 ring-accent'
                    : 'border-border bg-bg/60 hover:border-border-hover hover:bg-surface-hover/50'
                }`}
              >
                <ThemeGalleryPreview item={item} />
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                      <span className="truncate">{item.label}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-fg-muted">
                      {item.tagline}
                    </p>
                  </div>
                  {isActive && (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Ambient Effects & Grain Switch */}
        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-border bg-bg/50 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-accent" />
            <div>
              <p className="text-xs font-semibold text-fg">Ambient Effects &amp; Grain</p>
              <p className="mt-0.5 text-[11px] text-fg-muted">
                Drifting background orbs, hero sheen, allocation shimmer, and subtle film grain.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={fxEnabled}
            onClick={toggleFx}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 ${
              fxEnabled
                ? 'border-accent bg-accent'
                : 'border-border bg-surface-elevated'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-150 ${
                fxEnabled
                  ? 'translate-x-6 bg-accent-fg'
                  : 'translate-x-1 bg-fg-muted'
              }`}
            />
          </button>
        </div>
      </SpotlightCard>

      {/* 2. Display Preferences */}
      <SpotlightCard className="p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-fg-muted" />
          <h2 className="fx-heading text-sm font-semibold text-fg">Display Preferences</h2>
        </div>
        <p className="mt-1 text-xs text-fg-muted">
          Customize privacy defaults, ₹ number grouping, and your monthly cycle start day.
        </p>

        <div className="mt-4 divide-y divide-border rounded-xl border border-border bg-bg/50">
          {/* Privacy Mode Default */}
          <div className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div>
              <p className="text-xs font-semibold text-fg">Privacy Mode default</p>
              <p className="mt-0.5 text-[11px] text-fg-muted">
                Blur all ₹ amounts automatically when opening RupeeLog.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={privacyDefault}
              onClick={handleTogglePrivacyDefault}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 ${
                privacyDefault
                  ? 'border-accent bg-accent'
                  : 'border-border bg-surface-elevated'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform duration-150 ${
                  privacyDefault
                    ? 'translate-x-6 bg-accent-fg'
                    : 'translate-x-1 bg-fg-muted'
                }`}
              />
            </button>
          </div>

          {/* Number Grouping */}
          <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-fg">₹ Number grouping</p>
              <p className="mt-0.5 text-[11px] text-fg-muted">
                Choose Indian (lakhs/crores) or international (thousands/millions) commas.
              </p>
            </div>
            <div
              role="group"
              aria-label="Number grouping format"
              className="inline-flex rounded-xl border border-border bg-surface p-1"
            >
              <button
                type="button"
                aria-pressed={numberFormat === 'en-IN'}
                onClick={() => handleNumberFormatChange('en-IN')}
                className={`tabular-nums min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  numberFormat === 'en-IN'
                    ? 'bg-accent text-accent-fg'
                    : 'text-fg-muted hover:text-fg'
                }`}
              >
                ₹1,25,000
              </button>
              <button
                type="button"
                aria-pressed={numberFormat === 'en-US'}
                onClick={() => handleNumberFormatChange('en-US')}
                className={`tabular-nums min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  numberFormat === 'en-US'
                    ? 'bg-accent text-accent-fg'
                    : 'text-fg-muted hover:text-fg'
                }`}
              >
                ₹125,000
              </button>
            </div>
          </div>

          {/* Start Day of Month */}
          <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <label htmlFor="month-start-day" className="text-xs font-semibold text-fg">
                Start day of month
              </label>
              <p className="mt-0.5 text-[11px] text-fg-muted">
                Day 1–28 for salary or billing cycles.
              </p>
            </div>
            <select
              id="month-start-day"
              value={monthStartDay}
              onChange={(e) => handleMonthStartChange(Number(e.target.value))}
              className="fx-input tabular-nums min-h-[40px] w-28 px-3 py-1.5 text-xs font-semibold"
            >
              {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                <option key={day} value={day}>
                  Day {day}
                </option>
              ))}
            </select>
          </div>
        </div>
      </SpotlightCard>

      {/* 3. Categories & Budget */}
      <SpotlightCard className="p-4 sm:p-6">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-fg-muted" />
          <h2 className="fx-heading text-sm font-semibold text-fg">Categories &amp; Budget</h2>
        </div>
        <p className="mt-1 text-xs text-fg-muted">
          Set an optional monthly spending cap and organize categories used across Entry and
          Transactions.
        </p>

        {/* Optional Monthly Spending Budget */}
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-border bg-bg/60 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label htmlFor="monthly-budget-input" className="text-xs font-semibold text-fg">
              Monthly Spending Budget
            </label>
            <p className="mt-0.5 text-[11px] text-fg-muted">
              Powers the Home budget progress bar. Leave blank to hide.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3 text-xs font-semibold text-fg-muted">
                ₹
              </span>
              <input
                id="monthly-budget-input"
                type="number"
                inputMode="decimal"
                min="0"
                step="100"
                placeholder="No limit"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                onBlur={() => handleSaveBudget(budgetInput)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveBudget(budgetInput);
                  }
                }}
                className="fx-input tabular-nums min-h-[40px] w-40 py-1.5 pr-3 pl-7 text-xs font-semibold"
              />
            </div>
            {budgetInput !== '' && (
              <button
                type="button"
                onClick={() => {
                  setBudgetInput('');
                  handleSaveBudget('');
                }}
                className="min-h-[40px] rounded-lg border border-border px-2.5 text-xs font-medium text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Add Category Form */}
        <form onSubmit={handleCreateCategory} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New category name..."
            className="fx-input min-h-[44px] flex-1 px-3.5 py-2 text-xs"
          />
          <input
            type="color"
            aria-label="Category color"
            value={newCategoryColor}
            onChange={(e) => setNewCategoryColor(e.target.value)}
            className="fx-input h-[44px] w-14 cursor-pointer p-1"
          />
          <button
            type="submit"
            className="fx-btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 px-4 py-2 text-xs"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        {/* Category Grid */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {spendingCategories.map((cat, idx) => {
            const isEditing = editingCatId === cat.id;
            return (
              <div
                key={cat.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors duration-150 ${
                  cat.hidden
                    ? 'border-border bg-bg/60 opacity-70'
                    : cat.excludeFromSpend
                      ? 'border-cashback/40 bg-cashback/10'
                      : 'border-border bg-bg/50 hover:border-border-hover'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <CategoryIconTile category={cat.name} size="sm" />
                  <input
                    type="color"
                    aria-label={`Color for ${cat.name}`}
                    value={cat.color}
                    onChange={(e) => onUpdateCategoryColor(cat.id, e.target.value)}
                    className="h-7 w-7 shrink-0 cursor-pointer rounded-md border border-border bg-surface p-0.5"
                  />
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-1.5">
                      <input
                        type="text"
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveRename(cat.id);
                          } else if (e.key === 'Escape') {
                            setEditingCatId(null);
                          }
                        }}
                        autoFocus
                        className="fx-input min-h-[38px] flex-1 px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(cat.id)}
                        aria-label="Save rename"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-accent text-accent-fg transition-all duration-150 hover:bg-accent-hover active:scale-[0.98]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        aria-label="Cancel rename"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-border bg-surface text-fg-muted transition-all duration-150 hover:border-border-hover hover:text-fg active:scale-[0.98]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`truncate text-xs font-medium sm:text-sm ${
                        cat.hidden ? 'text-fg-subtle line-through' : 'text-fg'
                      }`}
                    >
                      {cat.name}
                    </span>
                  )}
                </div>

                {!isEditing && (
                  <div className="flex shrink-0 items-center gap-1">
                    {onReorderCategory && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onReorderCategory(cat.id, 'up')}
                          aria-label={`Move ${cat.name} up`}
                          title="Move up"
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-surface text-fg-muted transition-all duration-150 hover:border-border-hover hover:bg-surface-hover hover:text-fg disabled:opacity-40 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === spendingCategories.length - 1}
                          onClick={() => onReorderCategory(cat.id, 'down')}
                          aria-label={`Move ${cat.name} down`}
                          title="Move down"
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-surface text-fg-muted transition-all duration-150 hover:border-border-hover hover:bg-surface-hover hover:text-fg disabled:opacity-40 sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleCategoryExcludeFromSpend(cat.id)}
                      aria-label={
                        cat.excludeFromSpend
                          ? `Count ${cat.name} as spending`
                          : `Exclude ${cat.name} from spending (cashback/refund)`
                      }
                      title={
                        cat.excludeFromSpend
                          ? 'Refund/cashback — excluded from spend. Click to count as spending.'
                          : 'Mark as cashback/refund (excluded from spend totals)'
                      }
                      className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border transition-all duration-150 active:scale-[0.98] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0 ${
                        cat.excludeFromSpend
                          ? 'border-cashback/40 bg-cashback/15 text-cashback'
                          : 'border-border bg-surface text-fg-muted hover:border-border-hover hover:bg-surface-hover hover:text-fg'
                      }`}
                    >
                      <HandCoins className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setEditingCatName(cat.name);
                      }}
                      aria-label={`Rename ${cat.name}`}
                      className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-surface text-fg-muted transition-all duration-150 hover:border-border-hover hover:bg-surface-hover hover:text-fg active:scale-[0.98] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleHideCategory(cat.id)}
                      aria-label={cat.hidden ? `Show ${cat.name}` : `Archive ${cat.name}`}
                      title={cat.hidden ? 'Show in Entry & Transactions' : 'Archive (hide)'}
                      className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border transition-all duration-150 active:scale-[0.98] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0 ${
                        cat.hidden
                          ? 'border-cashback/40 bg-cashback/10 text-cashback'
                          : 'border-border bg-surface text-fg-muted hover:border-border-hover hover:bg-surface-hover hover:text-fg'
                      }`}
                    >
                      {cat.hidden ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SpotlightCard>

      {/* 4. Data & Account */}
      <SpotlightCard className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="fx-heading text-sm font-semibold text-fg">Data &amp; Account</h2>
            <p className="mt-1 text-xs text-fg-muted">
              Export backups for transactions and investments, import JSON, or manage your session.
            </p>
          </div>
          {cloudEmail && (
            <div className="flex items-center gap-2 rounded-full border border-border bg-bg px-3 py-1.5 text-xs">
              <User className="h-3.5 w-3.5 text-fg-muted" />
              <span className="max-w-[200px] truncate font-medium text-fg">{cloudEmail}</span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-expense hover:underline"
                >
                  <LogOut className="h-3 w-3" />
                  Sign out
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={onExportData}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 py-2.5 text-xs font-semibold text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98]"
          >
            <Download className="h-4 w-4 text-fg-muted" />
            Transactions JSON
          </button>
          <button
            type="button"
            onClick={onExportMonthlyCSV}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 py-2.5 text-xs font-semibold text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98]"
          >
            <FileSpreadsheet className="h-4 w-4 text-income" />
            Transactions CSV
          </button>
          <button
            type="button"
            disabled={!onExportInvestmentsJSON}
            onClick={onExportInvestmentsJSON}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 py-2.5 text-xs font-semibold text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-stocks" />
            Investments JSON
          </button>
          <button
            type="button"
            disabled={!onExportInvestmentsCSV}
            onClick={onExportInvestmentsCSV}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 py-2.5 text-xs font-semibold text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-mf" />
            Investments CSV
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-bg px-3 py-2.5 text-xs font-semibold text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98]"
          >
            <FileUp className="h-4 w-4 text-fg-muted" />
            Import Backup
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={onLoadDemoData}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-border bg-surface-elevated px-3 py-2.5 text-xs font-semibold text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98]"
          >
            <Sparkles className="h-4 w-4 text-fg-muted" />
            Load demo data
          </button>
          <button
            type="button"
            onClick={onRequestReset}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-expense/30 bg-expense/10 px-3 py-2.5 text-xs font-semibold text-expense transition-all duration-150 hover:border-expense/50 hover:bg-expense/15 active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" />
            Reset all data
          </button>
        </div>
      </SpotlightCard>
    </div>
  );
}
