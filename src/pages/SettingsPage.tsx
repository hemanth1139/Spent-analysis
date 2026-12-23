import { Check, Download, FileSpreadsheet, FileUp, Plus, RotateCcw, X } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { INCOME_CATEGORY } from '../data/defaults';
import type { AppBackupData, AppSettings, CategoryDef } from '../types';

interface SettingsPageProps {
  categories: CategoryDef[];
  onAddCategory: (name: string, color?: string) => void;
  onRenameCategory: (categoryId: string, newName: string) => void;
  onToggleHideCategory: (categoryId: string) => void;
  onUpdateCategoryColor?: (categoryId: string, color: string) => void;
  onToggleCategoryExcludeFromSpend?: (categoryId: string) => void;
  onExportData: () => void;
  onExportMonthlyCSV: () => void;
  onImportData: (data: AppBackupData) => void;
  onRequestReset: () => void;
  onLoadDemoData: () => void;
  onNotifyError: (title: string, desc?: string) => void;
  fixedBillCategoryIds?: string[];
  onUpdateFixedBills?: (ids: string[]) => void;
  settings?: Partial<AppSettings>;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  onExportInvestmentsJSON?: () => void;
  onExportInvestmentsCSV?: () => void;
  onReorderCategory?: (categoryId: string, direction: 'up' | 'down') => void;
  cloudEmail?: string | null;
  onSignOut?: () => void;
}

export function SettingsPage({
  categories,
  onAddCategory,
  onRenameCategory,
  onToggleHideCategory,
  onExportData,
  onExportMonthlyCSV,
  onImportData,
  onRequestReset,
  onLoadDemoData,
  onNotifyError,
  fixedBillCategoryIds,
  onUpdateFixedBills,
  settings,
  onUpdateSettings,
  onExportInvestmentsJSON,
  onExportInvestmentsCSV,
}: SettingsPageProps) {
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const spendingCategories = categories.filter((c) => c.name !== INCOME_CATEGORY);
  const activeFixedIds = fixedBillCategoryIds ?? settings?.fixedBillCategoryIds ?? [];

  const handleCreateCategory = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    onAddCategory(trimmed);
    setNewCategoryName('');
  };

  const handleSaveRename = (catId: string) => {
    const trimmed = editingCatName.trim();
    if (trimmed) {
      onRenameCategory(catId, trimmed);
    }
    setEditingCatId(null);
  };

  const handleToggleFixedBill = (catId: string) => {
    const exists = activeFixedIds.includes(catId);
    const nextIds = exists
      ? activeFixedIds.filter((id) => id !== catId)
      : [...activeFixedIds, catId];

    if (onUpdateFixedBills) {
      onUpdateFixedBills(nextIds);
    } else if (onUpdateSettings) {
      onUpdateSettings({ fixedBillCategoryIds: nextIds });
    }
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
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Header */}
      <header>
        <h1 className="page-title">Settings</h1>
        <div className="page-title-bar" />
      </header>

      {/* 1. Categories */}
      <section className="card-flat p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-fg">Categories</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Add, rename, or hide spending categories.
        </p>

        <form onSubmit={handleCreateCategory} className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New category name"
            aria-label="New category name"
            className="input-flat flex-1 px-3.5 text-sm"
          />
          <button
            type="submit"
            className="btn-primary inline-flex items-center justify-center gap-1.5 px-5 text-sm"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </form>

        <div className="mt-4 divide-y divide-border rounded-lg border border-border">
          {spendingCategories.map((cat) => {
            const isEditing = editingCatId === cat.id;

            return (
              <div
                key={cat.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-2">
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
                      aria-label={`Rename ${cat.name}`}
                      className="input-flat flex-1 px-3 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveRename(cat.id)}
                      aria-label="Save rename"
                      className="btn-primary inline-flex min-w-[44px] items-center justify-center px-3"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCatId(null)}
                      aria-label="Cancel rename"
                      className="btn-secondary inline-flex min-w-[44px] items-center justify-center px-3"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className={`truncate text-sm font-medium ${
                          cat.hidden ? 'text-fg-muted line-through' : 'text-fg'
                        }`}
                      >
                        {cat.name}
                      </span>
                      {cat.hidden && (
                        <span className="text-xs text-fg-muted">(Hidden)</span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditingCatName(cat.name);
                        }}
                        className="btn-secondary px-3 text-sm"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHideCategory(cat.id)}
                        className="btn-secondary px-3 text-sm"
                      >
                        {cat.hidden ? 'Show' : 'Hide'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Fixed bills */}
      <section className="card-flat p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-fg">Fixed bills</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Choose which categories are copied when you use &ldquo;Copy fixed bills&rdquo; on Add
          spending.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {spendingCategories.map((cat) => {
            const checked = activeFixedIds.includes(cat.id);

            return (
              <label
                key={cat.id}
                className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border border-border px-3.5 py-2 hover:bg-bg/50"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleFixedBill(cat.id)}
                  className="h-4 w-4 accent-primary"
                />
                <span className={`text-sm font-medium ${cat.hidden ? 'text-fg-muted' : 'text-fg'}`}>
                  {cat.name}
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* 3. Export & data */}
      <section className="card-flat p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-fg">Export &amp; data</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Download backups, import a saved file, or reset your data.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onExportData}
            className="btn-secondary inline-flex items-center gap-2 px-4 text-sm"
          >
            <Download className="h-4 w-4 text-fg-muted" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={onExportMonthlyCSV}
            className="btn-secondary inline-flex items-center gap-2 px-4 text-sm"
          >
            <FileSpreadsheet className="h-4 w-4 text-fg-muted" />
            Export CSV
          </button>

          {onExportInvestmentsJSON && (
            <button
              type="button"
              onClick={onExportInvestmentsJSON}
              className="btn-secondary inline-flex items-center gap-2 px-4 text-sm"
            >
              <Download className="h-4 w-4 text-fg-muted" />
              Investments JSON
            </button>
          )}

          {onExportInvestmentsCSV && (
            <button
              type="button"
              onClick={onExportInvestmentsCSV}
              className="btn-secondary inline-flex items-center gap-2 px-4 text-sm"
            >
              <FileSpreadsheet className="h-4 w-4 text-fg-muted" />
              Investments CSV
            </button>
          )}

          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="btn-secondary inline-flex items-center gap-2 px-4 text-sm"
          >
            <FileUp className="h-4 w-4 text-fg-muted" />
            Import backup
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
            className="btn-secondary inline-flex items-center gap-2 px-4 text-sm"
          >
            Load demo data
          </button>

          <button
            type="button"
            onClick={onRequestReset}
            className="btn-secondary inline-flex items-center gap-2 border-error/40 px-4 text-sm text-error hover:border-error hover:bg-error/5"
          >
            <RotateCcw className="h-4 w-4" />
            Reset all data
          </button>
        </div>
      </section>
    </div>
  );
}
