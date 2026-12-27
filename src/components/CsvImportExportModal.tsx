import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Layers,
  Upload,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  Kind,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import type { BatchEntryDraft } from '../engine/workspaceHelpers';
import { formatUnitLabel } from '../engine/normalize';
import {
  autoMapCsvHeaders,
  buildCsvImportPreview,
  csvPreviewToBatchDrafts,
  csvPreviewToFormulas,
  exportKindSnapshotsToCsv,
  parseCsv,
  type CsvColumnTarget,
} from '../utils/csvTableCodec';
import { ModalSheet } from './UiPrimitives';

interface CsvImportExportModalProps {
  open: boolean;
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  allSnapshots: EntrySnapshot[];
  index: CompiledStoryIndex;
  initialKindId?: string | null;
  initialTab?: 'export' | 'import';
  onApplyFormulas: (script: string, chapter: UnitNumber) => void;
  onOpenDraftsInBatch?: (drafts: BatchEntryDraft[], chapter: UnitNumber) => void;
  onClose: () => void;
}

export function CsvImportExportModal({
  open,
  story,
  kinds,
  relationTypes,
  entries,
  allSnapshots,
  index,
  initialKindId = null,
  initialTab = 'export',
  onApplyFormulas,
  onOpenDraftsInBatch,
  onClose,
}: CsvImportExportModalProps) {
  const activeKinds = useMemo(
    () => [...kinds].sort((a, b) => a.sort - b.sort),
    [kinds],
  );
  const [tab, setTab] = useState<'export' | 'import'>(initialTab);
  const [exportKindId, setExportKindId] = useState<string>(initialKindId ?? '__all__');
  const [importKindId, setImportKindId] = useState<string>(
    initialKindId && activeKinds.some((k) => k.id === initialKindId)
      ? initialKindId
      : activeKinds[0]?.id ?? '',
  );
  const [importChapter, setImportChapter] = useState<string>(String(story.viewChapter));
  const [rawCsv, setRawCsv] = useState('');
  const [mappingOverrides, setMappingOverrides] = useState<Record<number, CsvColumnTarget>>({});
  const [exportedFeedback, setExportedFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const selectedExportKind = useMemo(
    () => (exportKindId === '__all__' ? null : activeKinds.find((k) => k.id === exportKindId) ?? null),
    [exportKindId, activeKinds],
  );
  const selectedImportKind = useMemo(
    () => activeKinds.find((k) => k.id === importKindId) ?? activeKinds[0] ?? null,
    [importKindId, activeKinds],
  );

  const exportSnapshots = useMemo(() => {
    if (!selectedExportKind) return allSnapshots;
    return allSnapshots.filter((s) => s.entry.kindId === selectedExportKind.id);
  }, [allSnapshots, selectedExportKind]);

  const parsedCsv = useMemo(() => parseCsv(rawCsv), [rawCsv]);

  const autoMapping = useMemo(() => {
    if (!selectedImportKind || parsedCsv.headers.length === 0) return {};
    return autoMapCsvHeaders(parsedCsv.headers, selectedImportKind);
  }, [parsedCsv.headers, selectedImportKind]);

  const effectiveMapping = useMemo<Record<number, CsvColumnTarget>>(
    () => ({ ...autoMapping, ...mappingOverrides }),
    [autoMapping, mappingOverrides],
  );

  const previewRows = useMemo(() => {
    if (!selectedImportKind || parsedCsv.rows.length === 0) return [];
    return buildCsvImportPreview({
      rows: parsedCsv.rows,
      mapping: effectiveMapping,
      kind: selectedImportKind,
      existingEntries: entries,
    });
  }, [parsedCsv.rows, effectiveMapping, selectedImportKind, entries]);

  const newRowCount = previewRows.filter((r) => !r.matchedEntry).length;
  const updateRowCount = previewRows.length - newRowCount;

  if (!open) return null;

  const handleDownloadCsv = () => {
    const csv = exportKindSnapshotsToCsv({
      snapshots: exportSnapshots,
      kind: selectedExportKind,
      index,
      entriesById,
      relationTypes,
      viewChapter: story.viewChapter,
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (selectedExportKind ? selectedExportKind.plural : 'all-entries')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    a.href = url;
    a.download = `${story.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${slug}-ch${story.viewChapter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportedFeedback(`Downloaded ${exportSnapshots.length} rows`);
    window.setTimeout(() => setExportedFeedback(null), 2500);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawCsv(reader.result);
        setMappingOverrides({});
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const resolvedChapter = Number.isFinite(Number(importChapter))
    ? Number(importChapter)
    : story.viewChapter;

  const handleApplyDirectly = () => {
    if (!selectedImportKind || previewRows.length === 0) return;
    const formulas = csvPreviewToFormulas(previewRows, selectedImportKind);
    if (formulas.length === 0) return;
    onApplyFormulas(formulas.join('\n'), resolvedChapter);
    onClose();
  };

  const handleOpenInBatch = () => {
    if (!selectedImportKind || previewRows.length === 0 || !onOpenDraftsInBatch) return;
    const drafts = csvPreviewToBatchDrafts(previewRows, selectedImportKind);
    onOpenDraftsInBatch(drafts, resolvedChapter);
    onClose();
  };

  const columnTargetOptions: Array<{ value: CsvColumnTarget; label: string }> = [
    { value: 'ignore', label: 'Ignore column' },
    { value: 'name', label: 'Entry Name' },
    { value: 'aliases', label: 'Aliases (; or , separated)' },
    { value: 'description', label: 'Description' },
    { value: 'note', label: 'Note' },
    { value: 'quote', label: 'Quote' },
    ...(selectedImportKind
      ? selectedImportKind.fields
          .filter((f) => !f.archived)
          .map((f) => ({
            value: `field:${f.id}` as CsvColumnTarget,
            label: `Field: ${f.label}`,
          }))
      : []),
  ];

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="CSV Spreadsheet Import & Export"
      maxWidthClass="max-w-3xl"
    >
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-2)] p-1 border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setTab('export')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'export'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                tab === 'import'
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Import CSV
            </button>
          </div>

          <span className="text-xs text-[var(--muted)] font-mono-code tabular-nums">
            Horizon: {formatUnitLabel(story.vocabulary.unitShort, story.viewChapter)}
          </span>
        </div>

        {/* EXPORT TAB */}
        {tab === 'export' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <label
                    htmlFor="csv-export-kind"
                    className="block text-xs font-semibold text-[var(--text)]"
                  >
                    Kind to export
                  </label>
                  <p className="text-xs text-[var(--muted)]">
                    Includes Name, Aliases, Description, all Kind fields, Active Links, and First Seen.
                  </p>
                </div>
                <select
                  id="csv-export-kind"
                  value={exportKindId}
                  onChange={(e) => setExportKindId(e.target.value)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                >
                  <option value="__all__">All Kinds ({allSnapshots.length})</option>
                  {activeKinds.map((k) => {
                    const count = allSnapshots.filter((s) => s.entry.kindId === k.id).length;
                    return (
                      <option key={k.id} value={k.id}>
                        {k.plural} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
                <span className="text-xs text-[var(--muted)] tabular-nums">
                  Ready to export <strong className="text-[var(--text)]">{exportSnapshots.length}</strong>{' '}
                  {exportSnapshots.length === 1 ? 'row' : 'rows'} as UTF-8 CSV (Excel & Google Sheets compatible).
                </span>
                <button
                  type="button"
                  disabled={exportSnapshots.length === 0}
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {exportedFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {exportedFeedback}
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Download CSV
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* IMPORT TAB */}
        {tab === 'import' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="csv-import-kind" className="block text-xs font-medium text-[var(--muted)]">
                  Target Kind
                </label>
                <select
                  id="csv-import-kind"
                  value={importKindId}
                  onChange={(e) => {
                    setImportKindId(e.target.value);
                    setMappingOverrides({});
                  }}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                >
                  {activeKinds.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} ({k.sigil})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="csv-import-chapter" className="block text-xs font-medium text-[var(--muted)]">
                  Log at {story.vocabulary.unitSingular}
                </label>
                <input
                  id="csv-import-chapter"
                  type="number"
                  step="any"
                  value={importChapter}
                  onChange={(e) => setImportChapter(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono-code tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex items-end">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload .csv file
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="csv-raw-input" className="block text-xs font-medium text-[var(--muted)]">
                Or paste CSV rows (first row must be column headers)
              </label>
              <textarea
                id="csv-raw-input"
                rows={5}
                value={rawCsv}
                onChange={(e) => {
                  setRawCsv(e.target.value);
                  setMappingOverrides({});
                }}
                placeholder={`Name,Aliases,Description${
                  selectedImportKind?.fields[0] ? `,${selectedImportKind.fields[0].label}` : ''
                }\nTanigaki Genjirou,Matagi,Hunter from Akita${
                  selectedImportKind?.fields[0] ? ',Alive' : ''
                }`}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-3 py-2 font-mono-code text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            {/* Column mapping */}
            {parsedCsv.headers.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text)]">Column Mapping</span>
                  <span className="text-[var(--muted)] tabular-nums">
                    {parsedCsv.headers.length} columns · {previewRows.length} valid rows ({newRowCount} new,{' '}
                    {updateRowCount} updating existing)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {parsedCsv.headers.map((header, idx) => (
                    <div
                      key={`${header}-${idx}`}
                      className="flex flex-col gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2"
                    >
                      <span className="text-[11px] font-medium text-[var(--muted)] truncate" title={header}>
                        {header || `Column ${idx + 1}`}
                      </span>
                      <select
                        value={effectiveMapping[idx] ?? 'ignore'}
                        onChange={(e) =>
                          setMappingOverrides((prev) => ({
                            ...prev,
                            [idx]: e.target.value as CsvColumnTarget,
                          }))
                        }
                        aria-label={`Map CSV column ${header || idx + 1}`}
                        className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      >
                        {columnTargetOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview table */}
            {previewRows.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                <div className="max-h-52 overflow-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[var(--surface-2)] sticky top-0 border-b border-[var(--border)]">
                      <tr>
                        <th className="px-3 py-2 font-semibold text-[var(--muted)]">Status</th>
                        <th className="px-3 py-2 font-semibold text-[var(--muted)]">Name</th>
                        <th className="px-3 py-2 font-semibold text-[var(--muted)]">Description</th>
                        <th className="px-3 py-2 font-semibold text-[var(--muted)]">Fields</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
                      {previewRows.slice(0, 20).map((row) => {
                        const fieldPairs = Object.entries(row.fields)
                          .map(([fid, val]) => {
                            const f = selectedImportKind?.fields.find((item) => item.id === fid);
                            return `${f?.label ?? fid}: ${val}`;
                          })
                          .join(' · ');
                        return (
                          <tr key={row.rowIndex}>
                            <td className="px-3 py-1.5 whitespace-nowrap font-medium">
                              {row.matchedEntry ? (
                                <span className="text-[var(--accent)]">Update</span>
                              ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">New</span>
                              )}
                            </td>
                            <td className="px-3 py-1.5 font-medium text-[var(--text)] whitespace-nowrap">
                              {row.name}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--muted)] max-w-[200px] truncate">
                              {row.description || '—'}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--muted)] max-w-[240px] truncate">
                              {fieldPairs || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {previewRows.length > 20 && (
                  <div className="px-3 py-1.5 text-[11px] text-[var(--muted)] bg-[var(--surface-2)]/50 border-t border-[var(--border)]">
                    Showing first 20 of {previewRows.length} rows…
                  </div>
                )}
              </div>
            )}

            {/* Import Action Footer */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Cancel
              </button>
              {onOpenDraftsInBatch && (
                <button
                  type="button"
                  disabled={previewRows.length === 0}
                  onClick={handleOpenInBatch}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Open {previewRows.length} in Batch Capture
                </button>
              )}
              <button
                type="button"
                disabled={previewRows.length === 0}
                onClick={handleApplyDirectly}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                Apply {previewRows.length} Rows at {formatUnitLabel(story.vocabulary.unitShort, resolvedChapter)}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}
