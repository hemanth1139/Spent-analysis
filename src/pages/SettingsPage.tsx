import {
  Check,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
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
  onExportData: () => void;
  onImportData: (data: AppBackupData) => void;
  onRequestReset: () => void;
  onNotifyError: (title: string, desc?: string) => void;
}

export function SettingsPage({
  categories,
  themePreference,
  onChangeThemePreference,
  onAddCategory,
  onRenameCategory,
  onToggleHideCategory,
  onExportData,
  onImportData,
  onRequestReset,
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

  return (
    <div className="mx-auto max-w-2xl space-y-4 sm:space-y-6">
      {/* Appearance */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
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
                    ? 'border-[#6D28D9] bg-violet-50 text-[#6D28D9] dark:border-[#8B5CF6] dark:bg-[#8B5CF6]/15 dark:text-[#8B5CF6]'
                    : 'border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] dark:border-[#2A3346] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Categories: Add, Rename, Hide (without losing old data) */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-[#6D28D9] dark:text-[#8B5CF6]" />
          <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Categories
          </h2>
        </div>
        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
          Add, rename, or hide categories without losing any past monthly data.
        </p>

        {/* Add Category Form */}
        <form onSubmit={handleCreateCategory} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New category name..."
            className="min-h-[44px] flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] outline-none focus:border-[#6D28D9] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:focus:border-[#8B5CF6]"
          />
          <input
            type="color"
            aria-label="Category color"
            value={newCategoryColor}
            onChange={(e) => setNewCategoryColor(e.target.value)}
            className="h-[44px] w-14 cursor-pointer rounded-xl border border-[#E2E8F0] bg-white p-1 dark:border-[#2A3346] dark:bg-[#0F1420]"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED]"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        {/* Category List */}
        <div className="mt-4 divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
          {categories
            .filter((c) => c.name !== INCOME_CATEGORY)
            .map((cat) => {
              const isEditing = editingCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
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
                          className="min-h-[38px] flex-1 rounded-lg border border-[#6D28D9] bg-[#F8FAFC] px-2.5 text-xs text-[#0F172A] outline-none dark:border-[#8B5CF6] dark:bg-[#0F1420] dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveRename(cat.id)}
                          aria-label="Save rename"
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#6D28D9] text-white dark:bg-[#8B5CF6]"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatId(null)}
                          aria-label="Cancel rename"
                          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] dark:border-[#2A3346]"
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
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditingCatName(cat.name);
                        }}
                        aria-label={`Rename ${cat.name}`}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2A3346] dark:text-slate-400 dark:hover:bg-[#2A3346]/60 dark:hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleHideCategory(cat.id)}
                        aria-label={cat.hidden ? `Show ${cat.name}` : `Hide ${cat.name}`}
                        title={cat.hidden ? 'Show in Monthly Entry' : 'Hide from Monthly Entry'}
                        className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border transition sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 ${
                          cat.hidden
                            ? 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] dark:border-[#2A3346] dark:text-slate-400 dark:hover:bg-[#2A3346]/60 dark:hover:text-white'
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

      {/* Export & Data */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
        <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
          Data
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={onExportData}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#6D28D9] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:hover:border-[#8B5CF6]"
          >
            <Download className="h-4 w-4 text-[#6D28D9] dark:text-[#8B5CF6]" />
            Export data
          </button>

          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs font-semibold text-[#0F172A] transition hover:border-[#6D28D9] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:hover:border-[#8B5CF6]"
          >
            <FileUp className="h-4 w-4 text-[#047857] dark:text-emerald-400" />
            Import data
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
            onClick={onRequestReset}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/50 px-4 py-3 text-xs font-semibold text-[#B91C1C] transition hover:border-red-300 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-400"
          >
            <RotateCcw className="h-4 w-4" />
            Reset data
          </button>
        </div>
      </section>
    </div>
  );
}
