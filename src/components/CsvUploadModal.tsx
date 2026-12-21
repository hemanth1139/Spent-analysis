import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { CsvColumnMappingPreset } from '../types';
import { generateId } from '../utils/format';
import {
  type CsvPreview,
  inspectCsvPreview,
  suggestColumnMapping,
} from '../utils/genericCsvParser';

export interface CsvUploadModalProps {
  open: boolean;
  csvPresets: CsvColumnMappingPreset[];
  onClose: () => void;
  onUploadKotakCSV: (csvText: string, fileName: string) => void;
  onUploadGenericCSV: (
    csvText: string,
    fileName: string,
    mapping: CsvColumnMappingPreset,
    savePreset: boolean
  ) => void;
  onNotifyError: (title: string, desc?: string) => void;
}

type UploadMode = 'kotak' | 'other';
type AmountMode = 'single' | 'split';

export function CsvUploadModal(props: CsvUploadModalProps) {
  if (!props.open) return null;
  return <CsvUploadModalInner {...props} />;
}

function CsvUploadModalInner({
  csvPresets,
  onClose,
  onUploadKotakCSV,
  onUploadGenericCSV,
  onNotifyError,
}: Omit<CsvUploadModalProps, 'open'>) {
  const [mode, setMode] = useState<UploadMode>('kotak');
  const [isDragging, setIsDragging] = useState(false);

  // Other bank CSV state
  const [genericCsvText, setGenericCsvText] = useState('');
  const [genericFileName, setGenericFileName] = useState('');
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [genericError, setGenericError] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState('');
  const [presetName, setPresetName] = useState('');
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [dateColumn, setDateColumn] = useState(-1);
  const [dateFormat, setDateFormat] = useState<CsvColumnMappingPreset['dateFormat']>('DMY');
  const [descriptionColumn, setDescriptionColumn] = useState(-1);
  const [refColumn, setRefColumn] = useState(-1);
  const [balanceColumn, setBalanceColumn] = useState(-1);
  const [amountMode, setAmountMode] = useState<AmountMode>('split');
  const [amountColumn, setAmountColumn] = useState(-1);
  const [typeColumn, setTypeColumn] = useState(-1);
  const [debitColumn, setDebitColumn] = useState(-1);
  const [creditColumn, setCreditColumn] = useState(-1);
  const [savePreset, setSavePreset] = useState(true);

  const kotakInputRef = useRef<HTMLInputElement>(null);
  const genericInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const applySuggestedMapping = (headers: string[], rowIdx: number) => {
    const suggested = suggestColumnMapping(headers, rowIdx);
    setHeaderRowIndex(suggested.headerRowIndex);
    setDateColumn(suggested.dateColumn);
    setDateFormat(suggested.dateFormat);
    setDescriptionColumn(suggested.descriptionColumn);
    setRefColumn(suggested.refColumn);
    setBalanceColumn(suggested.balanceColumn);
    setAmountColumn(suggested.amountColumn);
    setTypeColumn(suggested.typeColumn);
    setDebitColumn(suggested.debitColumn);
    setCreditColumn(suggested.creditColumn);
    if (suggested.debitColumn >= 0 || suggested.creditColumn >= 0) {
      setAmountMode('split');
    } else {
      setAmountMode('single');
    }
  };

  const applyPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = csvPresets.find((p) => p.id === presetId);
    if (!preset) return;
    setPresetName(preset.name);
    if (preview && preset.headerRowIndex >= 0 && preset.headerRowIndex < preview.rows.length) {
      setHeaderRowIndex(preset.headerRowIndex);
    }
    setDateColumn(preset.dateColumn);
    setDateFormat(preset.dateFormat);
    setDescriptionColumn(preset.descriptionColumn);
    setRefColumn(preset.refColumn);
    setBalanceColumn(preset.balanceColumn);
    setAmountColumn(preset.amountColumn);
    setTypeColumn(preset.typeColumn);
    setDebitColumn(preset.debitColumn);
    setCreditColumn(preset.creditColumn);
    if (preset.debitColumn >= 0 || preset.creditColumn >= 0) {
      setAmountMode('split');
    } else {
      setAmountMode('single');
    }
  };

  const handleReadFile = async (file: File, targetMode: UploadMode) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && file.type !== 'text/csv') {
      onNotifyError('Invalid file type', 'Please select a .csv statement file.');
      return;
    }

    let text = '';
    try {
      text = await file.text();
    } catch {
      onNotifyError('Could not read file', 'Please try selecting the CSV file again.');
      return;
    }

    if (!text.trim()) {
      onNotifyError('Empty CSV file', 'The selected file contains no data.');
      return;
    }

    if (targetMode === 'kotak') {
      onUploadKotakCSV(text, file.name);
      onClose();
      return;
    }

    const nextPreview = inspectCsvPreview(text);
    if (nextPreview.error) {
      setGenericError(nextPreview.error);
      setPreview(null);
      setGenericCsvText('');
      setGenericFileName('');
      onNotifyError('Could not preview CSV', nextPreview.error);
      return;
    }

    setGenericError(null);
    setGenericCsvText(text);
    setGenericFileName(file.name);
    setPreview(nextPreview);
    setSelectedPresetId('');
    setPresetName(file.name.replace(/\.csv$/i, '').slice(0, 40));
    applySuggestedMapping(nextPreview.headers, nextPreview.suggestedHeaderRowIndex);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, targetMode: UploadMode) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleReadFile(file, targetMode);
    }
  };

  const activeHeaders = useMemo(() => {
    if (!preview) return [];
    return preview.rows[headerRowIndex] ?? [];
  }, [preview, headerRowIndex]);

  const maxColumns = useMemo(() => {
    if (!preview) return 0;
    return preview.rows.reduce(
      (max, row) => Math.max(max, row.length),
      activeHeaders.length
    );
  }, [preview, activeHeaders.length]);

  const columnOptions = useMemo(() => {
    return Array.from({ length: maxColumns }, (_, idx) => {
      const label = activeHeaders[idx]?.trim();
      return {
        idx,
        label: label ? `Col ${idx + 1}: ${label}` : `Col ${idx + 1} (empty header)`,
      };
    });
  }, [maxColumns, activeHeaders]);

  const sampleDataRows = useMemo(() => {
    if (!preview) return [];
    return preview.rows.slice(headerRowIndex + 1, headerRowIndex + 4);
  }, [preview, headerRowIndex]);

  const handleHeaderRowChange = (nextIdx: number) => {
    setHeaderRowIndex(nextIdx);
    if (preview) {
      const nextHeaders = preview.rows[nextIdx] ?? [];
      applySuggestedMapping(nextHeaders, nextIdx);
    }
  };

  const handleSubmitGeneric = () => {
    if (!genericCsvText || !preview) {
      setGenericError('Please upload a CSV file first.');
      return;
    }
    if (dateColumn < 0) {
      setGenericError('Please select a Date column.');
      return;
    }
    if (descriptionColumn < 0) {
      setGenericError('Please select a Description column.');
      return;
    }
    if (amountMode === 'single' && amountColumn < 0) {
      setGenericError('Please select an Amount column.');
      return;
    }
    if (amountMode === 'split' && debitColumn < 0 && creditColumn < 0) {
      setGenericError('Please map at least a Debit or Credit column.');
      return;
    }

    const mapping: CsvColumnMappingPreset = {
      id: selectedPresetId || generateId('preset'),
      name: presetName.trim() || genericFileName.replace(/\.csv$/i, '') || 'Other Bank',
      headerRowIndex,
      dateColumn,
      descriptionColumn,
      refColumn,
      amountColumn: amountMode === 'single' ? amountColumn : -1,
      typeColumn: amountMode === 'single' ? typeColumn : -1,
      debitColumn: amountMode === 'split' ? debitColumn : -1,
      creditColumn: amountMode === 'split' ? creditColumn : -1,
      balanceColumn,
      dateFormat,
    };

    setGenericError(null);
    onUploadGenericCSV(genericCsvText, genericFileName, mapping, savePreset);
    onClose();
  };

  const selectClassName =
    'w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-2 text-xs font-medium text-[#0F172A] outline-none transition focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100';

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-[2px] sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-upload-title"
      onClick={onClose}
    >
      <div
        className="animate-modal flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-700 dark:bg-[#1E293B]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-slate-700">
          <div>
            <h2
              id="csv-upload-title"
              className="text-base font-semibold text-[#0F172A] dark:text-slate-100"
            >
              Upload Bank Statement
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Import transactions from Kotak 811 or map columns from any other bank CSV.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            aria-label="Close upload modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 pt-3 dark:border-slate-700 dark:bg-[#0F172A]/60">
          <div className="flex gap-2">
            {(
              [
                { id: 'kotak', label: 'Kotak 811 CSV' },
                { id: 'other', label: 'Other Bank CSV' },
              ] as Array<{ id: UploadMode; label: string }>
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setIsDragging(false);
                  }}
                  className={`border-b-2 px-3 pb-2.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#2563EB] text-[#2563EB] dark:border-blue-400 dark:text-blue-400'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {mode === 'kotak' ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => handleDrop(e, 'kotak')}
                onClick={() => kotakInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    kotakInputRef.current?.click();
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
                  isDragging
                    ? 'border-[#2563EB] bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB]/60 hover:bg-blue-50/30 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:hover:border-blue-500/60'
                }`}
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Drop your Kotak 811 CSV here
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  or <span className="font-semibold text-[#2563EB] dark:text-blue-400">browse files</span> from your device
                </p>
                <input
                  ref={kotakInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleReadFile(file, 'kotak');
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#64748B] dark:border-slate-700 dark:bg-[#0F172A]/60 dark:text-slate-400">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857] dark:text-emerald-400" />
                <p className="leading-relaxed">
                  Automatic header detection, balance-based duplicate protection, and a
                  pre-save review step before any rows are added to your ledger.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File Dropzone / Selected File Bar */}
              {!preview ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => handleDrop(e, 'other')}
                  onClick={() => genericInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      genericInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
                    isDragging
                      ? 'border-[#2563EB] bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB]/60 hover:bg-blue-50/30 dark:border-slate-700 dark:bg-[#0F172A]/60 dark:hover:border-blue-500/60'
                  }`}
                >
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                    Drop any bank CSV statement here
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                    Supports HDFC, ICICI, SBI, Axis, or any custom CSV export.
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 dark:border-slate-700 dark:bg-[#0F172A]/70">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                    <span className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                      {genericFileName}
                    </span>
                    <span className="shrink-0 text-[11px] text-[#64748B] dark:text-slate-400">
                      {preview.rows.length} rows previewed
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => genericInputRef.current?.click()}
                    className="shrink-0 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Change file
                  </button>
                </div>
              )}

              <input
                ref={genericInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleReadFile(file, 'other');
                  e.target.value = '';
                }}
              />

              {genericError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-[#B91C1C] dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{genericError}</span>
                </div>
              )}

              {preview && (
                <div className="space-y-4">
                  {/* Saved Preset Selector + Bank Name */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {csvPresets.length > 0 && (
                      <div>
                        <label
                          htmlFor="csv-saved-preset"
                          className="mb-1 block text-[11px] font-semibold text-[#64748B] dark:text-slate-400"
                        >
                          Saved Preset
                        </label>
                        <select
                          id="csv-saved-preset"
                          value={selectedPresetId}
                          onChange={(e) => applyPreset(e.target.value)}
                          className={selectClassName}
                        >
                          <option value="">Auto-detect / Custom</option>
                          {csvPresets.map((preset) => (
                            <option key={preset.id} value={preset.id}>
                              {preset.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className={csvPresets.length > 0 ? '' : 'sm:col-span-2'}>
                      <label
                        htmlFor="csv-preset-name"
                        className="mb-1 block text-[11px] font-semibold text-[#64748B] dark:text-slate-400"
                      >
                        Bank / Preset Name
                      </label>
                      <input
                        id="csv-preset-name"
                        type="text"
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        placeholder="e.g. HDFC Savings"
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-base text-[#0F172A] outline-none transition focus:border-[#2563EB] sm:text-xs dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  {/* Header Row Selector */}
                  <div>
                    <label
                      htmlFor="csv-header-row"
                      className="mb-1 block text-[11px] font-semibold text-[#64748B] dark:text-slate-400"
                    >
                      Header Row
                    </label>
                    <select
                      id="csv-header-row"
                      value={headerRowIndex}
                      onChange={(e) => handleHeaderRowChange(Number(e.target.value))}
                      className={selectClassName}
                    >
                      {preview.rows.map((row, idx) => {
                        const snippet = row.filter(Boolean).slice(0, 5).join(' · ');
                        return (
                          <option key={idx} value={idx}>
                            Row {idx + 1}: {snippet.slice(0, 72) || '(empty)'}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Core Column Mapping Grid */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="csv-date-col"
                        className="mb-1 block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200"
                      >
                        Date Column *
                      </label>
                      <select
                        id="csv-date-col"
                        value={dateColumn}
                        onChange={(e) => setDateColumn(Number(e.target.value))}
                        className={selectClassName}
                      >
                        <option value={-1}>Select column...</option>
                        {columnOptions.map((c) => (
                          <option key={c.idx} value={c.idx}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="csv-date-format"
                        className="mb-1 block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200"
                      >
                        Date Format
                      </label>
                      <select
                        id="csv-date-format"
                        value={dateFormat}
                        onChange={(e) =>
                          setDateFormat(
                            e.target.value as CsvColumnMappingPreset['dateFormat']
                          )
                        }
                        className={selectClassName}
                      >
                        <option value="DMY">DD/MM/YYYY (DMY)</option>
                        <option value="MDY">MM/DD/YYYY (MDY)</option>
                        <option value="YMD">YYYY-MM-DD (YMD)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="csv-desc-col"
                        className="mb-1 block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200"
                      >
                        Description / Narration Column *
                      </label>
                      <select
                        id="csv-desc-col"
                        value={descriptionColumn}
                        onChange={(e) => setDescriptionColumn(Number(e.target.value))}
                        className={selectClassName}
                      >
                        <option value={-1}>Select column...</option>
                        {columnOptions.map((c) => (
                          <option key={c.idx} value={c.idx}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="csv-ref-col"
                        className="mb-1 block text-[11px] font-semibold text-[#64748B] dark:text-slate-400"
                      >
                        Reference Column (optional)
                      </label>
                      <select
                        id="csv-ref-col"
                        value={refColumn}
                        onChange={(e) => setRefColumn(Number(e.target.value))}
                        className={selectClassName}
                      >
                        <option value={-1}>None</option>
                        {columnOptions.map((c) => (
                          <option key={c.idx} value={c.idx}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="csv-bal-col"
                        className="mb-1 block text-[11px] font-semibold text-[#64748B] dark:text-slate-400"
                      >
                        Balance Column (optional)
                      </label>
                      <select
                        id="csv-bal-col"
                        value={balanceColumn}
                        onChange={(e) => setBalanceColumn(Number(e.target.value))}
                        className={selectClassName}
                      >
                        <option value={-1}>None</option>
                        {columnOptions.map((c) => (
                          <option key={c.idx} value={c.idx}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Amount Mode Toggle + Columns */}
                  <div className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-700 dark:bg-[#0F172A]/60">
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/60 p-1 dark:bg-slate-800">
                      <button
                        type="button"
                        onClick={() => setAmountMode('single')}
                        className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                          amountMode === 'single'
                            ? 'bg-white text-[#0F172A] shadow-2xs dark:bg-[#1E293B] dark:text-slate-100'
                            : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        Single Amount Column
                      </button>
                      <button
                        type="button"
                        onClick={() => setAmountMode('split')}
                        className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                          amountMode === 'split'
                            ? 'bg-white text-[#0F172A] shadow-2xs dark:bg-[#1E293B] dark:text-slate-100'
                            : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
                        }`}
                      >
                        Separate Debit &amp; Credit
                      </button>
                    </div>

                    {amountMode === 'single' ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="csv-amount-col"
                            className="mb-1 block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200"
                          >
                            Amount Column *
                          </label>
                          <select
                            id="csv-amount-col"
                            value={amountColumn}
                            onChange={(e) => setAmountColumn(Number(e.target.value))}
                            className={selectClassName}
                          >
                            <option value={-1}>Select column...</option>
                            {columnOptions.map((c) => (
                              <option key={c.idx} value={c.idx}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="csv-type-col"
                            className="mb-1 block text-[11px] font-semibold text-[#64748B] dark:text-slate-400"
                          >
                            DR/CR Type Column (optional)
                          </label>
                          <select
                            id="csv-type-col"
                            value={typeColumn}
                            onChange={(e) => setTypeColumn(Number(e.target.value))}
                            className={selectClassName}
                          >
                            <option value={-1}>Auto / signed amount</option>
                            {columnOptions.map((c) => (
                              <option key={c.idx} value={c.idx}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="csv-debit-col"
                            className="mb-1 block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200"
                          >
                            Debit / Withdrawal Column
                          </label>
                          <select
                            id="csv-debit-col"
                            value={debitColumn}
                            onChange={(e) => setDebitColumn(Number(e.target.value))}
                            className={selectClassName}
                          >
                            <option value={-1}>None</option>
                            {columnOptions.map((c) => (
                              <option key={c.idx} value={c.idx}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="csv-credit-col"
                            className="mb-1 block text-[11px] font-semibold text-[#0F172A] dark:text-slate-200"
                          >
                            Credit / Deposit Column
                          </label>
                          <select
                            id="csv-credit-col"
                            value={creditColumn}
                            onChange={(e) => setCreditColumn(Number(e.target.value))}
                            className={selectClassName}
                          >
                            <option value={-1}>None</option>
                            {columnOptions.map((c) => (
                              <option key={c.idx} value={c.idx}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Save Preset Checkbox */}
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#0F172A] dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={savePreset}
                      onChange={(e) => setSavePreset(e.target.checked)}
                      className="h-4 w-4 rounded border-[#E2E8F0] accent-[#2563EB]"
                    />
                    Save mapping preset for next time
                  </label>

                  {/* Mini 3-Row Preview Table */}
                  {sampleDataRows.length > 0 && (
                    <div className="overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-slate-700">
                      <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-[10px] font-semibold tracking-wider text-[#64748B] uppercase dark:border-slate-700 dark:bg-[#0F172A]/70 dark:text-slate-400">
                        Preview (first {sampleDataRows.length} data{' '}
                        {sampleDataRows.length === 1 ? 'row' : 'rows'})
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead className="border-b border-[#E2E8F0] bg-white text-[10px] font-semibold text-[#64748B] dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-400">
                            <tr>
                              <th className="px-3 py-1.5">Date</th>
                              <th className="px-3 py-1.5">Description</th>
                              {refColumn >= 0 && <th className="px-3 py-1.5">Ref</th>}
                              <th className="px-3 py-1.5 text-right">
                                {amountMode === 'single' ? 'Amount' : 'DR / CR'}
                              </th>
                              {balanceColumn >= 0 && (
                                <th className="px-3 py-1.5 text-right">Balance</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-700/60">
                            {sampleDataRows.map((row, rIdx) => {
                              const dateVal =
                                dateColumn >= 0 ? row[dateColumn] || '—' : '—';
                              const descVal =
                                descriptionColumn >= 0
                                  ? row[descriptionColumn] || '—'
                                  : '—';
                              const refVal =
                                refColumn >= 0 ? row[refColumn] || '—' : '';
                              const balVal =
                                balanceColumn >= 0 ? row[balanceColumn] || '—' : '';

                              let amtDisplay = '—';
                              if (amountMode === 'single') {
                                const rawAmt =
                                  amountColumn >= 0 ? row[amountColumn] || '' : '';
                                const rawType =
                                  typeColumn >= 0 ? row[typeColumn] || '' : '';
                                amtDisplay = [rawAmt, rawType]
                                  .filter(Boolean)
                                  .join(' ') || '—';
                              } else {
                                const dr =
                                  debitColumn >= 0 ? row[debitColumn] || '' : '';
                                const cr =
                                  creditColumn >= 0 ? row[creditColumn] || '' : '';
                                if (dr && !cr) amtDisplay = `DR ${dr}`;
                                else if (cr && !dr) amtDisplay = `CR ${cr}`;
                                else if (dr && cr) amtDisplay = `${dr} / ${cr}`;
                              }

                              return (
                                <tr
                                  key={rIdx}
                                  className="bg-white dark:bg-[#1E293B]"
                                >
                                  <td className="whitespace-nowrap px-3 py-1.5 text-[#64748B] dark:text-slate-400">
                                    {dateVal}
                                  </td>
                                  <td className="max-w-[200px] truncate px-3 py-1.5 text-[#0F172A] dark:text-slate-100">
                                    {descVal}
                                  </td>
                                  {refColumn >= 0 && (
                                    <td className="max-w-[100px] truncate px-3 py-1.5 font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                                      {refVal}
                                    </td>
                                  )}
                                  <td className="tabular-nums whitespace-nowrap px-3 py-1.5 text-right font-medium text-[#0F172A] dark:text-slate-100">
                                    {amtDisplay}
                                  </td>
                                  {balanceColumn >= 0 && (
                                    <td className="tabular-nums whitespace-nowrap px-3 py-1.5 text-right text-[#64748B] dark:text-slate-400">
                                      {balVal}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer (Other Bank mode) */}
        {mode === 'other' && (
          <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 dark:border-slate-700 dark:bg-[#0F172A]/60">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmitGeneric}
              disabled={!preview}
              className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Parse &amp; Review
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
