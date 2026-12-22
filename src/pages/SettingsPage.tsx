import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileUp,
  History,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_EXCLUDED_CATEGORIES,
  UNCATEGORIZED_CATEGORY,
} from '../data/defaults';
import type {
  AppBackupData,
  CategoryDef,
  CategoryRule,
  CsvColumnMappingPreset,
  ImportLogEntry,
  ThemePreference,
  Transaction,
} from '../types';
import { ruleMatchesTransaction } from '../utils/categorizer';

export interface SettingsPageProps {
  transactions: Transaction[];
  rules: CategoryRule[];
  categories: CategoryDef[];
  importHistory: ImportLogEntry[];
  excludedCategories: string[];
  themePreference: ThemePreference;
  isDark: boolean;
  lastBackupAt?: string;
  csvPresets: CsvColumnMappingPreset[];
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  onInstallPwa: () => void;
  onChangeThemePreference: (pref: ThemePreference) => void;
  onChangeExcludedCategories: (cats: string[]) => void;
  onAddRule: (keyword: string, category: string) => void;
  onUpdateRule: (id: string, keyword: string, category: string) => void;
  onDeleteRule: (id: string) => void;
  onMoveRule: (id: string, direction: 'up' | 'down') => void;
  onRerunRules: (includeLocked: boolean) => void;
  onAddCategory: (name: string, color?: string) => CategoryDef | null;
  onRenameCategory: (id: string, newName: string) => void;
  onUpdateCategoryColor: (id: string, color: string) => void;
  onDeleteCategory: (cat: CategoryDef) => void;
  onDeleteCsvPreset: (id: string) => void;
  onExportJSON: () => void;
  onImportJSON: (data: AppBackupData) => void;
  onExportCSV: () => void;
  onOpenUpload: () => void;
  onRequestReset: () => void;
  onLoadMockData?: () => void;
  onNotifyError: (title: string, desc?: string) => void;
}

type SettingsTab = 'general' | 'rules' | 'categories' | 'backups';

const TABS: Array<{ id: SettingsTab; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'rules', label: 'Rules' },
  { id: 'categories', label: 'Categories' },
  { id: 'backups', label: 'Backups' },
];

const THEME_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  icon: typeof Monitor;
}> = [
  { id: 'system', label: 'System', icon: Monitor },
  { id: 'light', label: 'Light', icon: Sun },
  { id: 'dark', label: 'Dark', icon: Moon },
];

function formatBackupTimestamp(iso?: string): {
  formatted: string;
  daysAgo: number;
} | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  const diffMs = Math.max(0, Date.now() - date.getTime());
  return {
    formatted: date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    daysAgo: Math.floor(diffMs / 86_400_000),
  };
}

export function SettingsPage({
  transactions,
  rules,
  categories,
  importHistory,
  excludedCategories,
  themePreference,
  isDark,
  lastBackupAt,
  csvPresets,
  canInstallPwa,
  isPwaInstalled,
  onInstallPwa,
  onChangeThemePreference,
  onChangeExcludedCategories,
  onAddRule,
  onUpdateRule,
  onDeleteRule,
  onMoveRule,
  onRerunRules,
  onAddCategory,
  onRenameCategory,
  onUpdateCategoryColor,
  onDeleteCategory,
  onDeleteCsvPreset,
  onExportJSON,
  onImportJSON,
  onExportCSV,
  onOpenUpload,
  onRequestReset,
  onLoadMockData,
  onNotifyError,
}: SettingsPageProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');

  // Rules tab state
  const [ruleSearch, setRuleSearch] = useState('');
  const [newKeyword, setNewKeyword] = useState('');
  const [newRuleCategory, setNewRuleCategory] = useState(
    categories.find((c) => c.name !== UNCATEGORIZED_CATEGORY)?.name ??
      UNCATEGORIZED_CATEGORY
  );
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editKeyword, setEditKeyword] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [includeLocked, setIncludeLocked] = useState(false);

  // Categories tab state
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(CATEGORY_COLOR_PALETTE[0]);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');

  // Backups tab state
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  const ruleMatchCounts = useMemo(() => {
    const map = new Map<string, number>();
    rules.forEach((rule) => {
      let count = 0;
      transactions.forEach((tx) => {
        if (ruleMatchesTransaction(rule, tx.description, tx.merchant)) {
          count += 1;
        }
      });
      map.set(rule.id, count);
    });
    return map;
  }, [rules, transactions]);

  const categoryTxCounts = useMemo(() => {
    const map = new Map<string, number>();
    transactions.forEach((tx) => {
      map.set(tx.category, (map.get(tx.category) ?? 0) + 1);
    });
    return map;
  }, [transactions]);

  const filteredRules = useMemo(() => {
    const q = ruleSearch.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.keyword.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)
    );
  }, [rules, ruleSearch]);

  const excludedSet = useMemo(
    () => new Set(excludedCategories),
    [excludedCategories]
  );

  const backupMeta = useMemo(
    () => formatBackupTimestamp(lastBackupAt),
    [lastBackupAt]
  );

  const handleToggleExcludedCategory = (name: string) => {
    if (excludedSet.has(name)) {
      onChangeExcludedCategories(excludedCategories.filter((c) => c !== name));
    } else {
      onChangeExcludedCategories([...excludedCategories, name]);
    }
  };

  const handleCreateRule = (e: FormEvent) => {
    e.preventDefault();
    if (!newKeyword.trim()) return;
    onAddRule(newKeyword, newRuleCategory);
    setNewKeyword('');
  };

  const startEditRule = (rule: CategoryRule) => {
    setEditingRuleId(rule.id);
    setEditKeyword(rule.keyword);
    setEditCategory(rule.category);
  };

  const saveEditRule = () => {
    if (!editingRuleId || !editKeyword.trim()) return;
    onUpdateRule(editingRuleId, editKeyword, editCategory);
    setEditingRuleId(null);
  };

  const handleCreateCategory = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const created = onAddCategory(trimmed, newCatColor);
    if (created) {
      setNewCatName('');
      const nextIdx =
        (CATEGORY_COLOR_PALETTE.indexOf(newCatColor) + 1) %
        CATEGORY_COLOR_PALETTE.length;
      setNewCatColor(CATEGORY_COLOR_PALETTE[nextIdx]);
    }
  };

  const startEditCategory = (cat: CategoryDef) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
  };

  const saveEditCategory = () => {
    if (!editingCatId || !editCatName.trim()) return;
    onRenameCategory(editingCatId, editCatName.trim());
    setEditingCatId(null);
  };

  const handleJSONFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppBackupData;
        if (
          !parsed ||
          !Array.isArray(parsed.transactions) ||
          !Array.isArray(parsed.rules) ||
          !Array.isArray(parsed.categories)
        ) {
          onNotifyError(
            'Invalid backup JSON',
            'Backup file must contain transactions, rules, and categories arrays.'
          );
          return;
        }
        onImportJSON(parsed);
      } catch {
        onNotifyError(
          'Corrupted JSON file',
          'Could not parse the selected backup file.'
        );
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Section Tabs: pill strip on mobile, clean horizontal tabs on desktop */}
      <nav aria-label="Settings sections">
        <div className="flex gap-1.5 overflow-x-auto pb-1 sm:hidden">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#475569] dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-300'
                }`}
              >
                {tab.label}
                {tab.id === 'rules' ? ` (${rules.length})` : ''}
                {tab.id === 'categories' ? ` (${categories.length})` : ''}
              </button>
            );
          })}
        </div>

        <div className="hidden gap-6 border-b border-[#E2E8F0] sm:flex dark:border-slate-700">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative -mb-px border-b-2 pb-3 text-sm font-semibold transition ${
                  active
                    ? 'border-[#2563EB] text-[#2563EB] dark:text-blue-400'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
                {tab.id === 'rules' && (
                  <span className="tabular-nums ml-1.5 text-xs font-medium opacity-75">
                    {rules.length}
                  </span>
                )}
                {tab.id === 'categories' && (
                  <span className="tabular-nums ml-1.5 text-xs font-medium opacity-75">
                    {categories.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* GENERAL TAB */}
      {activeTab === 'general' && (
        <div className="space-y-4">
          {/* Spending Exclusions */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Spending exclusions
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Excluded categories are hidden from your Home totals, category bars, and monthly trend. By default,{' '}
                  <strong className="text-[#0F172A] dark:text-slate-200">
                    Transfers
                  </strong>{' '}
                  and{' '}
                  <strong className="text-[#0F172A] dark:text-slate-200">
                    Investments
                  </strong>{' '}
                  are excluded.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeExcludedCategories([...DEFAULT_EXCLUDED_CATEGORIES])
                }
                className="shrink-0 text-xs font-semibold text-[#2563EB] hover:underline dark:text-blue-400"
              >
                Reset to defaults
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => {
                const checked = excludedSet.has(cat.name);
                return (
                  <label
                    key={cat.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition ${
                      checked
                        ? 'border-[#2563EB]/40 bg-blue-50/50 dark:border-blue-500/40 dark:bg-blue-950/30'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100/70 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleExcludedCategory(cat.name)}
                      className="h-4 w-4 shrink-0 rounded accent-[#2563EB]"
                    />
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate font-medium text-[#0F172A] dark:text-slate-100">
                      {cat.name}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* Appearance */}
          <section className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-[#1E293B]">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Appearance
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                {themePreference === 'system'
                  ? `Follows your device preference (currently ${isDark ? 'Dark' : 'Light'}).`
                  : `Always using ${isDark ? 'Dark' : 'Light'} mode.`}
              </p>
            </div>

            <div
              role="group"
              aria-label="Theme preference"
              className="grid grid-cols-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 sm:inline-flex dark:border-slate-700 dark:bg-[#0F172A]"
            >
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = themePreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeThemePreference(opt.id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Install App (Offline PWA) */}
          <section className="flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
                <Smartphone className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Install App (Offline PWA)
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  {isPwaInstalled
                    ? 'Kotak Ledger is installed and works offline.'
                    : canInstallPwa
                      ? 'Install on your device for instant offline access.'
                      : 'Open your browser menu and choose "Install app" or "Add to Home Screen" for offline use.'}
                </p>
              </div>
            </div>

            {isPwaInstalled ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Installed
              </span>
            ) : canInstallPwa ? (
              <button
                type="button"
                onClick={onInstallPwa}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                Install Kotak Ledger
              </button>
            ) : null}
          </section>

          {/* Other Bank CSV Presets */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Other bank CSV presets
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Saved column mappings for non-Kotak bank statements.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenUpload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Upload CSV
              </button>
            </div>

            {csvPresets.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-5 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-400">
                No saved presets yet. When you map another bank&apos;s CSV during upload, it will appear here.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] dark:divide-slate-700 dark:border-slate-700">
                {csvPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                        {preset.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                        Date format: {preset.dateFormat} •{' '}
                        {preset.debitColumn >= 0 || preset.creditColumn >= 0
                          ? 'Separate Debit / Credit columns'
                          : 'Single Amount column'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCsvPreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="rounded-lg p-1.5 text-[#64748B] transition hover:bg-red-50 hover:text-[#B91C1C] dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* RULES TAB */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B] dark:text-slate-400" />
              <input
                type="text"
                placeholder="Filter rules..."
                value={ruleSearch}
                onChange={(e) => setRuleSearch(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2 pr-3 pl-9 text-xs text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={includeLocked}
                  onChange={(e) => setIncludeLocked(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#2563EB]"
                />
                Include locked rows
              </label>
              <button
                type="button"
                onClick={() => onRerunRules(includeLocked)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-[#2563EB] dark:hover:bg-blue-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Re-run Rules on All Transactions
              </button>
            </div>
          </div>

          {/* Add New Rule Card */}
          <form
            onSubmit={handleCreateRule}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-700 dark:bg-[#1E293B]"
          >
            <h2 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
              Add keyword rule
            </h2>
            <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
              Matched case-insensitively in priority order (top wins). Locked rows are skipped unless checked above.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                placeholder="Keyword (e.g., SWIGGY, DMART, ZERODHA)"
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#2563EB] focus:bg-white dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
              />
              <select
                aria-label="Category for new rule"
                value={newRuleCategory}
                onChange={(e) => setNewRuleCategory(e.target.value)}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </button>
            </div>
          </form>

          {/* Mobile Rule Cards */}
          <div className="space-y-2 md:hidden">
            {filteredRules.length === 0 ? (
              <div className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-8 text-center text-xs text-[#64748B] dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-400">
                No rules match your search.
              </div>
            ) : (
              filteredRules.map((rule) => {
                const originalIndex = rules.findIndex((r) => r.id === rule.id);
                const isEditing = editingRuleId === rule.id;
                const matchCount = ruleMatchCounts.get(rule.id) ?? 0;
                const dotColor = categoryColorMap.get(rule.category) ?? '#94A3B8';

                return (
                  <div
                    key={rule.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 dark:border-slate-700 dark:bg-[#1E293B]"
                  >
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={editKeyword}
                          onChange={(e) => setEditKeyword(e.target.value)}
                          className="w-full rounded-lg border border-[#2563EB] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none dark:bg-[#0F172A] dark:text-slate-100"
                        />
                        <select
                          aria-label="Edit rule category"
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="w-full rounded-lg border border-[#2563EB] bg-white px-3 py-2 text-sm text-[#0F172A] outline-none dark:bg-[#0F172A] dark:text-slate-100"
                        >
                          {categories.map((cat) => (
                            <option key={cat.id} value={cat.name}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRuleId(null)}
                            className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#475569] dark:border-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={saveEditRule}
                            className="rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="tabular-nums text-[10px] font-semibold text-[#64748B] dark:text-slate-400">
                              #{originalIndex + 1}
                            </span>
                            <span className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-xs font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100">
                              {rule.keyword}
                              {/\s$/.test(rule.keyword) && (
                                <span className="ml-0.5 text-[#64748B]">␣</span>
                              )}
                            </span>
                            <span
                              className={`tabular-nums inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                matchCount > 0
                                  ? 'bg-emerald-50 text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-400'
                                  : 'bg-slate-100 text-[#64748B] dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {matchCount} hits
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-200">
                              {rule.category}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={originalIndex <= 0}
                            onClick={() => onMoveRule(rule.id, 'up')}
                            aria-label="Move rule up"
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={originalIndex >= rules.length - 1}
                            onClick={() => onMoveRule(rule.id, 'down')}
                            aria-label="Move rule down"
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <ArrowDown className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditRule(rule)}
                            aria-label="Edit rule"
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#2563EB] dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRule(rule.id)}
                            aria-label="Delete rule"
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-[#B91C1C] dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Rules Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white md:block dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-2.5 dark:border-slate-700">
              <span className="text-xs font-medium text-[#475569] dark:text-slate-300">
                Rule priority list
              </span>
              <span className="tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
                {filteredRules.length} of {rules.length} rules
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-400">
                    <th className="w-24 px-4 py-2.5">Priority</th>
                    <th className="px-4 py-2.5">Keyword (contains)</th>
                    <th className="px-4 py-2.5">Assigned Category</th>
                    <th className="w-24 px-4 py-2.5 text-right">Matches</th>
                    <th className="w-24 px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-700/60">
                  {filteredRules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-xs text-[#64748B] dark:text-slate-400"
                      >
                        No rules match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredRules.map((rule) => {
                      const originalIndex = rules.findIndex((r) => r.id === rule.id);
                      const isEditing = editingRuleId === rule.id;
                      const matchCount = ruleMatchCounts.get(rule.id) ?? 0;
                      const dotColor =
                        categoryColorMap.get(rule.category) ?? '#94A3B8';

                      return (
                        <tr
                          key={rule.id}
                          className="transition hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-0.5">
                              <span className="tabular-nums w-6 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                                #{originalIndex + 1}
                              </span>
                              <button
                                type="button"
                                disabled={originalIndex <= 0}
                                onClick={() => onMoveRule(rule.id, 'up')}
                                title="Higher priority"
                                aria-label="Move rule up"
                                className="rounded p-1 text-[#64748B] hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={originalIndex >= rules.length - 1}
                                onClick={() => onMoveRule(rule.id, 'down')}
                                title="Lower priority"
                                aria-label="Move rule down"
                                className="rounded p-1 text-[#64748B] hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                            </div>
                          </td>

                          <td className="px-4 py-2">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editKeyword}
                                onChange={(e) => setEditKeyword(e.target.value)}
                                className="w-full max-w-xs rounded-md border border-[#2563EB] bg-white px-2 py-1 font-mono text-xs text-[#0F172A] outline-none dark:bg-[#0F172A] dark:text-slate-100"
                              />
                            ) : (
                              <span className="inline-flex items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F172A] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100">
                                {rule.keyword}
                                {/\s$/.test(rule.keyword) && (
                                  <span
                                    title="Trailing space preserved for word boundary match"
                                    className="ml-0.5 text-[#64748B]"
                                  >
                                    ␣
                                  </span>
                                )}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-2">
                            {isEditing ? (
                              <select
                                aria-label="Edit rule category"
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                                className="rounded-md border border-[#2563EB] bg-white px-2 py-1 text-xs text-[#0F172A] outline-none dark:bg-[#0F172A] dark:text-slate-100"
                              >
                                {categories.map((cat) => (
                                  <option key={cat.id} value={cat.name}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: dotColor }}
                                />
                                <span className="font-medium text-[#0F172A] dark:text-slate-200">
                                  {rule.category}
                                </span>
                              </div>
                            )}
                          </td>

                          <td className="px-4 py-2 text-right">
                            <span
                              className={`tabular-nums inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                matchCount > 0
                                  ? 'bg-emerald-50 text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-400'
                                  : 'bg-slate-100 text-[#64748B] dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              {matchCount}
                            </span>
                          </td>

                          <td className="px-4 py-2 text-right">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={saveEditRule}
                                  aria-label="Save rule"
                                  className="rounded-md bg-[#2563EB] p-1 text-white hover:bg-blue-700"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingRuleId(null)}
                                  aria-label="Cancel edit"
                                  className="rounded-md border border-[#E2E8F0] p-1 text-[#64748B] dark:border-slate-600 dark:text-slate-400"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => startEditRule(rule)}
                                  title="Edit rule"
                                  aria-label="Edit rule"
                                  className="rounded-md p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#2563EB] dark:text-slate-400 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteRule(rule.id)}
                                  title="Delete rule"
                                  aria-label="Delete rule"
                                  className="rounded-md p-1.5 text-[#64748B] hover:bg-red-50 hover:text-[#B91C1C] dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORIES TAB */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateCategory}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-700 dark:bg-[#1E293B]"
          >
            <h2 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
              Add custom category
            </h2>
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newCatColor}
                  onChange={(e) => setNewCatColor(e.target.value)}
                  aria-label="Category color"
                  className="h-9 w-11 cursor-pointer rounded-lg border border-[#E2E8F0] bg-transparent p-0.5 dark:border-slate-700"
                />
                <div className="hidden gap-1 md:flex">
                  {CATEGORY_COLOR_PALETTE.slice(0, 7).map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setNewCatColor(color)}
                      className={`h-4 w-4 rounded-full transition ${
                        newCatColor === color
                          ? 'ring-2 ring-[#2563EB] ring-offset-1 dark:ring-offset-[#1E293B]'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: color }}
                      aria-label={`Select color ${color}`}
                    />
                  ))}
                </div>
              </div>
              <input
                type="text"
                placeholder="Category name (e.g., Subscriptions, Rent)"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="flex-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Tag className="h-3.5 w-3.5" />
                Add Category
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => {
              const count = categoryTxCounts.get(cat.name) ?? 0;
              const isEditing = editingCatId === cat.id;

              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 dark:border-slate-700 dark:bg-[#1E293B]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <input
                      type="color"
                      value={cat.color}
                      onChange={(e) =>
                        onUpdateCategoryColor(cat.id, e.target.value)
                      }
                      title="Change category color"
                      aria-label={`Change color for ${cat.name}`}
                      className="h-7 w-7 shrink-0 cursor-pointer rounded-md border border-[#E2E8F0] bg-transparent p-0.5 dark:border-slate-700"
                    />
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editCatName}
                          onChange={(e) => setEditCatName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEditCategory();
                            if (e.key === 'Escape') setEditingCatId(null);
                          }}
                          className="w-full rounded-md border border-[#2563EB] bg-white px-2 py-0.5 text-xs font-semibold text-[#0F172A] outline-none dark:bg-[#0F172A] dark:text-slate-100"
                        />
                      ) : (
                        <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                          {cat.name}
                        </p>
                      )}
                      <p className="tabular-nums text-[10px] text-[#64748B] dark:text-slate-400">
                        {count} {count === 1 ? 'tx' : 'txns'}
                        {cat.isSystem ? ' • System' : ''}
                      </p>
                    </div>
                  </div>

                  {!cat.isSystem && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={saveEditCategory}
                            aria-label="Save name"
                            className="rounded-md bg-[#2563EB] p-1 text-white hover:bg-blue-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCatId(null)}
                            aria-label="Cancel rename"
                            className="rounded-md border border-[#E2E8F0] p-1 text-[#64748B] dark:border-slate-600 dark:text-slate-400"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditCategory(cat)}
                            title="Rename"
                            aria-label={`Rename ${cat.name}`}
                            className="rounded-md p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#2563EB] dark:text-slate-400 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCategory(cat)}
                            title="Delete"
                            aria-label={`Delete ${cat.name}`}
                            className="rounded-md p-1.5 text-[#64748B] hover:bg-red-50 hover:text-[#B91C1C] dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BACKUPS TAB */}
      {activeTab === 'backups' && (
        <div className="space-y-4">
          {/* Last backup status card */}
          {backupMeta ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-[#1E293B]">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                    Last backup saved
                  </h2>
                  <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-400">
                    {backupMeta.formatted} (
                    {backupMeta.daysAgo === 0
                      ? 'today'
                      : `${backupMeta.daysAgo} ${backupMeta.daysAgo === 1 ? 'day' : 'days'} ago`}
                    )
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onExportJSON}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-[#FEF3C7]/70 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/60 dark:bg-amber-900/30">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309] dark:text-amber-300" />
                <div>
                  <h2 className="text-sm font-semibold text-[#B45309] dark:text-amber-300">
                    No backup exported yet
                  </h2>
                  <p className="mt-0.5 text-xs text-[#92400E] dark:text-amber-200/80">
                    All data lives locally in this browser. Export a JSON snapshot regularly so nothing is lost.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onExportJSON}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON Backup
              </button>
            </div>
          )}

          {/* Actions Grid */}
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Backup, export &amp; data management
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">
                  {transactions.length}
                </strong>{' '}
                transactions •{' '}
                <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">
                  {rules.length}
                </strong>{' '}
                rules •{' '}
                <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">
                  {categories.length}
                </strong>{' '}
                categories stored locally.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={onExportJSON}
                className="flex flex-col items-start rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition hover:border-[#2563EB]/50 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:hover:border-blue-500/60"
              >
                <Download className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                <span className="mt-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  Export JSON Backup
                </span>
                <span className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                  Full snapshot of all data
                </span>
              </button>

              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="flex flex-col items-start rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition hover:border-emerald-500/60 dark:border-slate-700 dark:bg-[#0F172A]/60"
              >
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleJSONFileChange}
                  className="hidden"
                />
                <FileUp className="h-4 w-4 text-[#047857] dark:text-emerald-400" />
                <span className="mt-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  Import JSON Backup
                </span>
                <span className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                  Restore from a saved file
                </span>
              </button>

              <button
                type="button"
                onClick={onExportCSV}
                disabled={transactions.length === 0}
                className="flex flex-col items-start rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition hover:border-[#2563EB]/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-[#0F172A]/60"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#0369A1] dark:text-sky-400" />
                <span className="mt-2.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  Export Cleaned CSV
                </span>
                <span className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                  Categorized transactions sheet
                </span>
              </button>

              {onLoadMockData && (
                <button
                  type="button"
                  onClick={onLoadMockData}
                  className="flex flex-col items-start rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 text-left transition hover:border-blue-300 dark:border-[#3B82F6]/40 dark:bg-[#3B82F6]/10"
                >
                  <Sparkles className="h-4 w-4 text-[#3B82F6]" />
                  <span className="mt-2.5 text-xs font-semibold text-[#3B82F6] dark:text-blue-400">
                    Load Mock Data
                  </span>
                  <span className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    Replace data with sample months
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onRequestReset}
                className="flex flex-col items-start rounded-xl border border-red-200 bg-red-50/50 p-3.5 text-left transition hover:border-red-300 dark:border-red-900/60 dark:bg-red-950/20"
              >
                <RotateCcw className="h-4 w-4 text-[#B91C1C] dark:text-red-400" />
                <span className="mt-2.5 text-xs font-semibold text-[#B91C1C] dark:text-red-400">
                  Reset All Data
                </span>
                <span className="mt-0.5 text-[11px] text-[#B91C1C]/80 dark:text-red-400/80">
                  Clear rows &amp; restore defaults
                </span>
              </button>
            </div>
          </section>

          {/* Import History */}
          <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] px-4 py-3.5 sm:px-5 dark:border-slate-700">
              <History className="h-4 w-4 text-[#64748B] dark:text-slate-400" />
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Import history
              </h2>
            </div>

            {/* Mobile Import History Cards */}
            <div className="divide-y divide-[#E2E8F0] md:hidden dark:divide-slate-700/60">
              {importHistory.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
                  No CSV imports yet.
                </div>
              ) : (
                importHistory.map((entry) => (
                  <div key={entry.id} className="space-y-1.5 px-4 py-3">
                    <div className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                      {entry.fileName}
                    </div>
                    <div className="text-[11px] text-[#64748B] dark:text-slate-400">
                      {new Date(entry.importedAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                      <span className="tabular-nums font-semibold text-[#047857] dark:text-emerald-400">
                        +{entry.importedCount} new
                      </span>
                      <span className="tabular-nums text-[#64748B] dark:text-slate-400">
                        • {entry.duplicateCount} dupes
                      </span>
                      <span className="tabular-nums font-semibold text-[#B45309] dark:text-amber-300">
                        • {entry.uncategorizedCount} review
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Import History Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[560px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-400">
                    <th className="px-4 py-2.5 sm:px-5">File Name</th>
                    <th className="px-4 py-2.5 sm:px-5">Imported At</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Parsed</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">New</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Dupes</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-700/60">
                  {importHistory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-8 text-center text-xs text-[#64748B] dark:text-slate-400"
                      >
                        No CSV imports yet.
                      </td>
                    </tr>
                  ) : (
                    importHistory.map((entry) => (
                      <tr
                        key={entry.id}
                        className="hover:bg-[#F8FAFC] dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-2.5 font-semibold text-[#0F172A] sm:px-5 dark:text-slate-100">
                          {entry.fileName}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[#64748B] sm:px-5 dark:text-slate-400">
                          {new Date(entry.importedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right text-[#475569] sm:px-5 dark:text-slate-300">
                          {entry.totalRows}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-semibold text-[#047857] sm:px-5 dark:text-emerald-400">
                          +{entry.importedCount}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right text-[#64748B] sm:px-5 dark:text-slate-400">
                          {entry.duplicateCount}
                        </td>
                        <td className="tabular-nums px-4 py-2.5 text-right font-semibold text-[#B45309] sm:px-5 dark:text-amber-300">
                          {entry.uncategorizedCount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
