import {
  Check,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileUp,
  HandCoins,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CATEGORY_COLOR_PALETTE, INCOME_CATEGORY } from '../data/defaults';
import type { AppBackupData, CategoryDef, ThemePreference } from '../types';

interface SettingsPageProps {
  categories: CategoryDef[];
  themePreference: ThemePreference;
  onChangeThemePreference: (pref: ThemePreference) => void;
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
}

export function SettingsPage({
  categories,
  themePreference,
  onChangeThemePreference,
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
}: SettingsPageProps) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState(CATEGORY_COLOR_PALETTE[0]);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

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
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
      {/* Top row: Appearance + Data Backup & Safety */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Appearance */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Appearance
          </h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'system', label: 'System', icon: Monitor },
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themePreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeThemePreference(opt.id)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-[#C9A22E] bg-[#F5ECD2] text-[#8A6D1F] dark:border-[#E7C86A] dark:bg-[#E7C86A]/15 dark:text-[#E7C86A]'
                      : 'border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] dark:border-[#2B261C] dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Data Backup & Safety */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Data backup &amp; safety
          </h2>
          <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
            Keep a manual copy of all your entries, categories, and investments.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={onExportData}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:hover:border-[#E7C86A]"
            >
              <Download className="h-4 w-4 text-[#8A6D1F] dark:text-[#E7C86A]" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={onExportMonthlyCSV}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:hover:border-[#E7C86A]"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#047857] dark:text-emerald-400" />
              Monthly CSV
            </button>
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:hover:border-[#E7C86A]"
            >
              <FileUp className="h-4 w-4 text-[#8A6D1F] dark:text-[#E7C86A]" />
              Import JSON
            </button>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={onLoadDemoData}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E0CEA0] bg-[#F5ECD2]/60 px-3 py-2.5 text-xs font-semibold text-[#8A6D1F] transition hover:border-[#C9A22E] dark:border-[#E7C86A]/40 dark:bg-[#E7C86A]/10 dark:text-[#E7C86A] dark:hover:border-[#E7C86A]"
            >
              <Sparkles className="h-4 w-4" />
              Load demo data
            </button>
            <button
              type="button"
              onClick={onRequestReset}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/50 px-3 py-2.5 text-xs font-semibold text-[#B91C1C] transition hover:border-red-300 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-400"
            >
              <RotateCcw className="h-4 w-4" />
              Reset all data
            </button>
          </div>
        </section>
      </div>

      {/* Categories: Add, Rename, Color, Hide, Refund flag (without losing old data) */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-[#8A6D1F] dark:text-[#E7C86A]" />
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Categories
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
          Add, rename, recolor, hide, or mark cashback/refund categories — past
          data is never lost.
        </p>

        {/* Add Category Form */}
        <form onSubmit={handleCreateCategory} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New category name..."
            className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
          />
          <input
            type="color"
            aria-label="Category color"
            value={newCategoryColor}
            onChange={(e) => setNewCategoryColor(e.target.value)}
            className="h-[44px] w-14 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white p-1 dark:border-[#2B261C] dark:bg-[#0C0B09]"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#1C1503] transition hover:bg-[#C9A22E] dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        {/* Category Grid: 2 cols on desktop, 1 on mobile */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {spendingCategories.map((cat) => {
            const isEditing = editingCatId === cat.id;
            return (
              <div
                key={cat.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                  cat.hidden
                    ? 'border-[#E2E8F0] bg-[#F8FAFC]/60 opacity-70 dark:border-[#2B261C] dark:bg-[#0C0B09]/60'
                    : cat.excludeFromSpend
                      ? 'border-amber-200 bg-amber-50/50 dark:border-amber-800/50 dark:bg-amber-950/20'
                      : 'border-[#E2E8F0] bg-[#F8FAFC]/50 dark:border-[#2B261C] dark:bg-[#0C0B09]/50'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <input
                    type="color"
                    aria-label={`Color for ${cat.name}`}
                    value={cat.color}
                    onChange={(e) => onUpdateCategoryColor(cat.id, e.target.value)}
                    className="h-7 w-8 shrink-0 cursor-pointer rounded-md border border-[#E2E8F0] bg-white p-0.5 dark:border-[#2B261C] dark:bg-[#16140F]"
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
                        className="min-h-[38px] flex-1 rounded-lg border border-[#C9A22E] bg-white px-2.5 text-xs text-[#0F172A] outline-none dark:border-[#E7C86A] dark:bg-[#0C0B09] dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(cat.id)}
                        aria-label="Save rename"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#D4AF37] text-[#1C1503] dark:bg-[#E7C86A] dark:text-[#1C1503]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingCatId(null)}
                        aria-label="Cancel rename"
                        className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] dark:border-[#2B261C] dark:bg-[#16140F]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span
                      className={`truncate text-xs font-medium sm:text-sm ${
                        cat.hidden
                          ? 'text-[#64748B] line-through dark:text-slate-500'
                          : 'text-[#0F172A] dark:text-slate-100'
                      }`}
                    >
                      {cat.name}
                    </span>
                  )}
                </div>

                {!isEditing && (
                  <div className="flex shrink-0 items-center gap-1">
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
                      className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border transition sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0 ${
                        cat.excludeFromSpend
                          ? 'border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300'
                          : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#2B261C] dark:bg-[#16140F] dark:text-slate-400 dark:hover:text-slate-200'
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
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0 dark:border-[#2B261C] dark:bg-[#16140F] dark:text-slate-400 dark:hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleHideCategory(cat.id)}
                      aria-label={cat.hidden ? `Show ${cat.name}` : `Hide ${cat.name}`}
                      title={cat.hidden ? 'Show in Monthly Entry' : 'Hide from Monthly Entry'}
                      className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border transition sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0 ${
                        cat.hidden
                          ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#2B261C] dark:bg-[#16140F] dark:text-slate-400 dark:hover:text-white'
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
      </section>
    </div>
  );
}
