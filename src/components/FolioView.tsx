/**
 * Chronicle Folio — 100% Schema-Agnostic Interactive Charts, Graphs & Ledgers Studio.
 * Includes a persistent Filing Cabinet (Folders & Boards), Visual Multi-Connection Widget Builder,
 * Cross-Filtering, Selection Drill-Down Inspector, and PNG / SVG / CSV / Markdown / JSON Exports.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileJson,
  Filter,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Library,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  Entry,
  FolioBoard,
  FolioFolder,
  FolioWidget,
  Kind,
  MediaItem,
  RelationType,
  Story,
} from '../types/chronicle';
import { createId, formatUnitLabel, normalizeName } from '../engine/normalize';
import {
  buildDefaultLedgerColumns,
  buildSmartStarterBoards,
  computeBarChartData,
  computeCrossTabMatrix,
  computeDimensionGrouping,
  computeLeaderboard,
  DEFAULT_SCHEMA_QUERY,
  downloadTextFile,
  evaluateSchemaQuery,
  exportSvgElementToPngFile,
  exportSvgElementToSvgFile,
  FOLIO_CHART_PALETTE,
  resolveWidgetEffectiveChapter,
  serializeLedgerToCsv,
  serializeLedgerToMarkdown,
  slugifyExportName,
  type FolioCrossFilter,
  type FolioEngineContext,
} from '../utils/folioEngine';
import { clampChapterForSpoilerLock, getEffectiveWorkspaceSettings } from '../utils/temporalAnalytics';
import { FolioWidgetBody } from './FolioCharts';
import { FolioWidgetBuilderModal } from './FolioWidgetBuilderModal';
import { EntryAvatar } from './KindIcon';
import { SearchInput } from './UiPrimitives';

interface FolioViewProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  media: MediaItem[];
  index: CompiledStoryIndex;
  activeBoardIdHint?: string | null;
  onUpdateFolio: (folders: FolioFolder[], boards: FolioBoard[]) => void;
  onPeekEntry: (entryId: string) => void;
  onOpenEntry: (entryId: string) => void;
  onOpenLibraryWithKind?: (kindId: string | null, searchText?: string) => void;
  onOpenMindmapFocus?: (entryId: string) => void;
}

const SVG_WIDGET_TYPES = new Set(['pie', 'donut', 'bar', 'hbar', 'evolution']);

export function FolioView({
  story,
  kinds,
  relationTypes,
  entries,
  media,
  index,
  activeBoardIdHint,
  onUpdateFolio,
  onPeekEntry,
  onOpenEntry,
  onOpenLibraryWithKind,
  onOpenMindmapFocus,
}: FolioViewProps) {
  const ctx: FolioEngineContext = useMemo(
    () => ({ story, kinds, relationTypes, entries, index }),
    [story, kinds, relationTypes, entries, index],
  );

  const mediaById = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);
  const entriesById = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const ws = useMemo(() => getEffectiveWorkspaceSettings(story), [story]);
  const effectiveStoryChapter = clampChapterForSpoilerLock(story, story.viewChapter);

  const folders = story.folioFolders ?? [];
  const boards = story.folioBoards ?? [];

  // Auto-seed schema-tailored starter boards once per story when empty
  const seededStoryRef = useRef<string | null>(null);
  useEffect(() => {
    if (boards.length === 0 && seededStoryRef.current !== story.id) {
      seededStoryRef.current = story.id;
      const starters = buildSmartStarterBoards(ctx);
      onUpdateFolio(folders, starters);
    }
  }, [story.id, boards.length, ctx, folders, onUpdateFolio]);

  const [activeBoardId, setActiveBoardId] = useState<string | null>(
    () => activeBoardIdHint ?? boards[0]?.id ?? null,
  );

  useEffect(() => {
    if (activeBoardIdHint && boards.some((b) => b.id === activeBoardIdHint)) {
      setActiveBoardId(activeBoardIdHint);
    }
  }, [activeBoardIdHint, boards]);

  useEffect(() => {
    if (boards.length > 0 && (!activeBoardId || !boards.some((b) => b.id === activeBoardId))) {
      setActiveBoardId(boards[0].id);
    }
  }, [boards, activeBoardId]);

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) ?? boards[0] ?? null,
    [boards, activeBoardId],
  );

  // Filing cabinet UI state (open by default on desktop lg+, collapsed on mobile/tablet so charts appear first)
  const [cabinetOpen, setCabinetOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true),
  );
  const [cabinetSearch, setCabinetSearch] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState(FOLIO_CHART_PALETTE[0]);
  const [creatingBoard, setCreatingBoard] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [newBoardFolderId, setNewBoardFolderId] = useState<string>('');
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);
  const [renameBoardDraft, setRenameBoardDraft] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [exportToast, setExportToast] = useState<string | null>(null);

  // Widget builder & menus state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<FolioWidget | null>(null);
  const [openWidgetMenuId, setOpenWidgetMenuId] = useState<string | null>(null);
  const [crossFilter, setCrossFilter] = useState<FolioCrossFilter | null>(null);
  const [drillExpanded, setDrillExpanded] = useState(true);

  const svgRefs = useRef<Map<string, SVGSVGElement | null>>(new Map());
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Reset cross-filter when switching boards
  useEffect(() => {
    setCrossFilter(null);
    setOpenWidgetMenuId(null);
  }, [activeBoard?.id]);

  const flashToast = (msg: string) => {
    setExportToast(msg);
    window.setTimeout(() => {
      setExportToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  // Board & Folder mutation helpers
  const saveBoard = (updated: FolioBoard) => {
    const next = boards.map((b) =>
      b.id === updated.id ? { ...updated, updatedAt: Date.now() } : b,
    );
    onUpdateFolio(folders, next);
  };

  const handleCreateFolder = () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    const folder: FolioFolder = {
      id: createId('ff'),
      storyId: story.id,
      name: clean,
      color: newFolderColor,
      sort: folders.length,
      createdAt: Date.now(),
    };
    onUpdateFolio([...folders, folder], boards);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleDeleteFolder = (folderId: string) => {
    const nextFolders = folders.filter((f) => f.id !== folderId);
    const nextBoards = boards.map((b) => (b.folderId === folderId ? { ...b, folderId: null } : b));
    onUpdateFolio(nextFolders, nextBoards);
  };

  const handleRenameFolder = (folderId: string) => {
    const clean = renameFolderDraft.trim();
    if (!clean) {
      setRenamingFolderId(null);
      return;
    }
    onUpdateFolio(
      folders.map((f) => (f.id === folderId ? { ...f, name: clean } : f)),
      boards,
    );
    setRenamingFolderId(null);
  };

  const handleCreateBoard = () => {
    const clean = newBoardName.trim();
    if (!clean) return;
    const now = Date.now();
    const board: FolioBoard = {
      id: createId('fb'),
      storyId: story.id,
      folderId: newBoardFolderId || null,
      name: clean,
      description: '',
      pinned: false,
      crossFilterEnabled: true,
      widgets: [],
      createdAt: now,
      updatedAt: now,
    };
    onUpdateFolio(folders, [...boards, board]);
    setActiveBoardId(board.id);
    setNewBoardName('');
    setCreatingBoard(false);
  };

  const handleDuplicateBoard = (board: FolioBoard) => {
    const now = Date.now();
    const copy: FolioBoard = {
      ...board,
      id: createId('fb'),
      name: `${board.name} (Copy)`,
      widgets: board.widgets.map((w) => ({ ...w, id: createId('fw'), pinnedToOverview: false })),
      createdAt: now,
      updatedAt: now,
    };
    onUpdateFolio(folders, [...boards, copy]);
    setActiveBoardId(copy.id);
    flashToast(`Duplicated "${board.name}"`);
  };

  const handleDeleteBoard = (boardId: string) => {
    const next = boards.filter((b) => b.id !== boardId);
    onUpdateFolio(folders, next);
    if (activeBoardId === boardId) {
      setActiveBoardId(next[0]?.id ?? null);
    }
  };

  const handleRenameBoard = (boardId: string) => {
    const clean = renameBoardDraft.trim();
    if (!clean) {
      setRenamingBoardId(null);
      return;
    }
    onUpdateFolio(
      folders,
      boards.map((b) => (b.id === boardId ? { ...b, name: clean, updatedAt: Date.now() } : b)),
    );
    setRenamingBoardId(null);
  };

  const handleMoveBoardToFolder = (boardId: string, folderId: string | null) => {
    onUpdateFolio(
      folders,
      boards.map((b) => (b.id === boardId ? { ...b, folderId, updatedAt: Date.now() } : b)),
    );
  };

  const handleGenerateStarters = () => {
    const fresh = buildSmartStarterBoards(ctx);
    onUpdateFolio(folders, [...boards, ...fresh]);
    if (fresh[0]) setActiveBoardId(fresh[0].id);
    flashToast(`Added ${fresh.length} starter board${fresh.length === 1 ? '' : 's'} tailored to your schema`);
  };

  const handleExportBoardJson = (board: FolioBoard) => {
    const payload = {
      format: 'chronicle-folio-board-v1',
      exportedAt: new Date().toISOString(),
      storyName: story.name,
      board: {
        ...board,
        widgets: board.widgets.map((w) => ({ ...w })),
      },
    };
    downloadTextFile(
      `${slugifyExportName(board.name)}.folio.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    flashToast(`Exported "${board.name}" as JSON`);
  };

  const handleImportBoardJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '{}'));
        const rawBoard: Partial<FolioBoard> | undefined = parsed.board ?? parsed;
        if (!rawBoard || typeof rawBoard.name !== 'string' || !Array.isArray(rawBoard.widgets)) {
          setImportError('Invalid Folio board file. Expected a Chronicle .folio.json export.');
          return;
        }
        const now = Date.now();
        const imported: FolioBoard = {
          id: createId('fb'),
          storyId: story.id,
          folderId: null,
          name: rawBoard.name,
          description: rawBoard.description ?? '',
          pinned: false,
          crossFilterEnabled: rawBoard.crossFilterEnabled ?? true,
          widgets: rawBoard.widgets.map((w) => ({
            ...w,
            id: createId('fw'),
            query: w.query ?? { ...DEFAULT_SCHEMA_QUERY },
          })),
          createdAt: now,
          updatedAt: now,
        };
        setImportError(null);
        onUpdateFolio(folders, [...boards, imported]);
        setActiveBoardId(imported.id);
        flashToast(`Imported board "${imported.name}"`);
      } catch {
        setImportError('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
  };

  // Widget actions
  const handleSaveWidget = (widget: FolioWidget) => {
    if (!activeBoard) return;
    const exists = activeBoard.widgets.some((w) => w.id === widget.id);
    const nextWidgets = exists
      ? activeBoard.widgets.map((w) => (w.id === widget.id ? widget : w))
      : [...activeBoard.widgets, widget];
    saveBoard({ ...activeBoard, widgets: nextWidgets });
    setBuilderOpen(false);
    setEditingWidget(null);
  };

  const handlePatchWidget = (widgetId: string, patch: Partial<FolioWidget>) => {
    if (!activeBoard) return;
    saveBoard({
      ...activeBoard,
      widgets: activeBoard.widgets.map((w) => (w.id === widgetId ? { ...w, ...patch } : w)),
    });
  };

  const handleDuplicateWidget = (widget: FolioWidget) => {
    if (!activeBoard) return;
    const idx = activeBoard.widgets.findIndex((w) => w.id === widget.id);
    const copy: FolioWidget = {
      ...widget,
      id: createId('fw'),
      title: `${widget.title} (Copy)`,
      pinnedToOverview: false,
    };
    const next = [...activeBoard.widgets];
    next.splice(idx + 1, 0, copy);
    saveBoard({ ...activeBoard, widgets: next });
    setOpenWidgetMenuId(null);
  };

  const handleMoveWidget = (widgetId: string, dir: -1 | 1) => {
    if (!activeBoard) return;
    const idx = activeBoard.widgets.findIndex((w) => w.id === widgetId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= activeBoard.widgets.length) return;
    const next = [...activeBoard.widgets];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    saveBoard({ ...activeBoard, widgets: next });
    setOpenWidgetMenuId(null);
  };

  const handleDeleteWidget = (widgetId: string) => {
    if (!activeBoard) return;
    saveBoard({
      ...activeBoard,
      widgets: activeBoard.widgets.filter((w) => w.id !== widgetId),
    });
    if (crossFilter?.sourceWidgetId === widgetId) setCrossFilter(null);
    setOpenWidgetMenuId(null);
  };

  const handleSelectBucket = (widgetId: string, label: string, entryIds: string[]) => {
    setCrossFilter((prev) => {
      if (prev && prev.sourceWidgetId === widgetId && prev.label === label) {
        return null;
      }
      return { sourceWidgetId: widgetId, label, entryIds };
    });
    setDrillExpanded(true);
  };

  // Export handlers per widget
  const handleExportWidgetCsvOrMd = (widget: FolioWidget, format: 'csv' | 'md') => {
    const effCh = resolveWidgetEffectiveChapter(story, widget.chapterPin);
    const evalRes = evaluateSchemaQuery(widget.query, ctx, effCh);
    const filteredSnaps =
      activeBoard?.crossFilterEnabled && crossFilter && crossFilter.sourceWidgetId !== widget.id
        ? evalRes.snapshots.filter((s) => crossFilter.entryIds.includes(s.entry.id))
        : evalRes.snapshots;

    const baseName = `${slugifyExportName(widget.title)}-ch${effCh}`;

    if (widget.type === 'ledger' || widget.type === 'kpi' || widget.type === 'note') {
      const cols =
        widget.ledgerColumns && widget.ledgerColumns.length > 0
          ? widget.ledgerColumns
          : buildDefaultLedgerColumns(kinds, relationTypes, widget.query.kindIds);
      const content =
        format === 'csv'
          ? serializeLedgerToCsv(filteredSnaps, cols, ctx, evalRes.tables)
          : `# ${widget.title} (${formatUnitLabel(story.vocabulary.unitShort, effCh)})\n\n${serializeLedgerToMarkdown(filteredSnaps, cols, ctx, evalRes.tables)}`;
      downloadTextFile(
        `${baseName}.${format}`,
        content,
        format === 'csv' ? 'text/csv;charset=utf-8' : 'text/markdown;charset=utf-8',
      );
      flashToast(`Downloaded ${baseName}.${format}`);
      return;
    }

    if (widget.type === 'matrix') {
      const m = computeCrossTabMatrix(
        filteredSnaps,
        widget.groupBy ?? { type: 'kind' },
        widget.secondaryGroupBy ?? { type: 'status' },
        ctx,
        evalRes.tables,
        widget.limit ?? 10,
      );
      if (format === 'csv') {
        const header = ['Row', ...m.cols.map((c) => `"${c.label.replace(/"/g, '""')}"`)].join(',');
        const lines = m.rows.map((r) =>
          [
            `"${r.label.replace(/"/g, '""')}"`,
            ...m.cols.map((c) => String(m.cells[`${r.key}::${c.key}`]?.count ?? 0)),
          ].join(','),
        );
        downloadTextFile(`${baseName}.csv`, [header, ...lines].join('\n'), 'text/csv;charset=utf-8');
      } else {
        const header = `| Row | ${m.cols.map((c) => c.label).join(' | ')} |`;
        const sep = `| --- | ${m.cols.map(() => '---').join(' | ')} |`;
        const lines = m.rows.map(
          (r) =>
            `| ${r.label} | ${m.cols.map((c) => m.cells[`${r.key}::${c.key}`]?.count ?? 0).join(' | ')} |`,
        );
        downloadTextFile(
          `${baseName}.md`,
          `# ${widget.title}\n\n${[header, sep, ...lines].join('\n')}`,
          'text/markdown;charset=utf-8',
        );
      }
      flashToast(`Downloaded ${baseName}.${format}`);
      return;
    }

    if (widget.type === 'leaderboard') {
      const rows = computeLeaderboard(
        filteredSnaps,
        widget.metric ?? { type: 'degree' },
        ctx,
        evalRes.tables,
        widget.limit ?? 15,
      );
      const content =
        format === 'csv'
          ? ['Rank,Entry,Kind,Value', ...rows.map((r, i) => `${i + 1},"${r.name.replace(/"/g, '""')}","${r.kindName}",${r.value}`)].join('\n')
          : `# ${widget.title}\n\n| # | Entry | Kind | Value |\n| --- | --- | --- | --- |\n${rows.map((r, i) => `| ${i + 1} | ${r.name} | ${r.kindName} | ${r.displayValue} |`).join('\n')}`;
      downloadTextFile(`${baseName}.${format}`, content);
      flashToast(`Downloaded ${baseName}.${format}`);
      return;
    }

    // Pie / Donut / Bar / HBar summary table export
    const { bars } = computeBarChartData(
      filteredSnaps,
      widget.groupBy ?? { type: 'kind' },
      undefined,
      widget.metric ?? { type: 'count' },
      ctx,
      evalRes.tables,
      widget.limit ?? 12,
    );
    const buckets =
      bars.length > 0
        ? bars.map((b) => ({ label: b.label, value: b.value }))
        : computeDimensionGrouping(filteredSnaps, widget.groupBy ?? { type: 'kind' }, ctx, evalRes.tables).map(
            (b) => ({ label: b.label, value: b.entryIds.length }),
          );
    const content =
      format === 'csv'
        ? ['Category,Value', ...buckets.map((b) => `"${b.label.replace(/"/g, '""')}",${b.value}`)].join('\n')
        : `# ${widget.title}\n\n| Category | Value |\n| --- | --- |\n${buckets.map((b) => `| ${b.label} | ${b.value} |`).join('\n')}`;
    downloadTextFile(`${baseName}.${format}`, content);
    flashToast(`Downloaded ${baseName}.${format}`);
  };

  const handleExportWidgetImage = async (widget: FolioWidget, format: 'svg' | 'png') => {
    const svgEl = svgRefs.current.get(widget.id);
    if (!svgEl) {
      flashToast('Chart visual not ready for image export');
      return;
    }
    const effCh = resolveWidgetEffectiveChapter(story, widget.chapterPin);
    const baseName = `${slugifyExportName(widget.title)}-ch${effCh}`;
    if (format === 'svg') {
      exportSvgElementToSvgFile(svgEl, `${baseName}.svg`, widget.title);
      flashToast(`Downloaded ${baseName}.svg`);
    } else {
      const style = getComputedStyle(document.documentElement);
      const bgColor = style.getPropertyValue('--surface').trim() || '#FAF8F5';
      const textColor = style.getPropertyValue('--ink').trim() || '#1C1917';
      await exportSvgElementToPngFile(svgEl, `${baseName}.png`, {
        title: widget.title,
        subtitle: `${story.name} · ${formatUnitLabel(story.vocabulary.unitSingular, effCh)}`,
        bgColor,
        textColor,
      });
      flashToast(`Downloaded ${baseName}.png`);
    }
  };

  // Filing cabinet search filtering
  const normCabQ = normalizeName(cabinetSearch);
  const filteredBoards = useMemo(() => {
    if (!normCabQ) return boards;
    return boards.filter(
      (b) =>
        normalizeName(b.name).includes(normCabQ) ||
        normalizeName(b.description ?? '').includes(normCabQ) ||
        b.widgets.some((w) => normalizeName(w.title).includes(normCabQ)),
    );
  }, [boards, normCabQ]);

  const unfiledBoards = filteredBoards.filter(
    (b) => !b.folderId || !folders.some((f) => f.id === b.folderId),
  );

  // Drill-down entries for the active cross-filter
  const drillEntries = useMemo(() => {
    if (!crossFilter) return [];
    return crossFilter.entryIds
      .map((id) => {
        const entry = entriesById.get(id);
        if (!entry || entry.deletedAt !== null) return null;
        const kind = kindsById.get(entry.kindId);
        return { entry, kind };
      })
      .filter((x): x is { entry: Entry; kind: Kind | undefined } => Boolean(x))
      .sort((a, b) => a.entry.name.localeCompare(b.entry.name));
  }, [crossFilter, entriesById, kindsById]);

  return (
    <div className="mx-auto max-w-7xl flex flex-col lg:flex-row gap-4 items-start">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportBoardJson}
      />

      {/* Left Filing Cabinet Drawer */}
      {cabinetOpen && (
        <aside
          aria-label="Folio Filing Cabinet"
          className="w-full lg:w-64 xl:w-72 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-3 lg:sticky lg:top-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BarChart3 className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <h2 className="text-sm font-semibold text-[var(--ink)] truncate">Filing Cabinet</h2>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setCreatingFolder((v) => !v)}
                title="New folder"
                aria-label="New folder"
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCreatingBoard((v) => !v)}
                title="New board"
                aria-label="New board"
                className="p-1.5 rounded-lg text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCabinetOpen(false)}
                title="Hide filing cabinet"
                aria-label="Hide filing cabinet"
                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <SearchInput
            value={cabinetSearch}
            onChange={setCabinetSearch}
            placeholder="Search boards & widgets…"
            ariaLabel="Search folio boards"
            size="sm"
            surface="canvas"
          />

          {creatingFolder && (
            <div className="rounded-xl border border-[var(--accent)]/60 bg-[var(--canvas)] p-2.5 space-y-2 text-xs">
              <div className="font-medium text-[var(--ink)]">New Folder</div>
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateFolder();
                }}
                placeholder="e.g. Arc Analyses, Factions…"
                autoFocus
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              <div className="flex items-center gap-1.5">
                {FOLIO_CHART_PALETTE.slice(0, 6).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewFolderColor(c)}
                    aria-label={`Folder color ${c}`}
                    className={`w-4 h-4 rounded-full cursor-pointer ${
                      newFolderColor === c ? 'ring-2 ring-offset-1 ring-[var(--ink)]' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreatingFolder(false)}
                  className="px-2 py-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateFolder}
                  disabled={!newFolderName.trim()}
                  className="px-2.5 py-1 rounded-md bg-[var(--accent)] text-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Create
                </button>
              </div>
            </div>
          )}

          {creatingBoard && (
            <div className="rounded-xl border border-[var(--accent)]/60 bg-[var(--canvas)] p-2.5 space-y-2 text-xs">
              <div className="font-medium text-[var(--ink)]">New Board</div>
              <input
                type="text"
                value={newBoardName}
                onChange={(e) => setNewBoardName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateBoard();
                }}
                placeholder="Board title…"
                autoFocus
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] outline-none focus:border-[var(--accent)]"
              />
              {folders.length > 0 && (
                <select
                  value={newBoardFolderId}
                  onChange={(e) => setNewBoardFolderId(e.target.value)}
                  aria-label="Board folder"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink)]"
                >
                  <option value="">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreatingBoard(false)}
                  className="px-2 py-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateBoard}
                  disabled={!newBoardName.trim()}
                  className="px-2.5 py-1 rounded-md bg-[var(--accent)] text-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Create
                </button>
              </div>
            </div>
          )}

          {/* Folder list */}
          <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-0.5">
            {folders.map((folder) => {
              const folderBoards = filteredBoards.filter((b) => b.folderId === folder.id);
              const isCollapsed = Boolean(collapsedFolders[folder.id]);
              return (
                <div key={folder.id} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg hover:bg-[var(--surface-subtle)] group">
                    {renamingFolderId === folder.id ? (
                      <div className="flex items-center gap-1 flex-1 min-w-0">
                        <input
                          type="text"
                          value={renameFolderDraft}
                          onChange={(e) => setRenameFolderDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRenameFolder(folder.id);
                            if (e.key === 'Escape') setRenamingFolderId(null);
                          }}
                          autoFocus
                          className="flex-1 min-w-0 rounded border border-[var(--accent)] bg-[var(--canvas)] px-1.5 py-0.5 text-xs text-[var(--ink)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameFolder(folder.id)}
                          className="p-0.5 text-[var(--accent)] cursor-pointer"
                          aria-label="Save folder name"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedFolders((prev) => ({
                              ...prev,
                              [folder.id]: !prev[folder.id],
                            }))
                          }
                          className="flex items-center gap-1.5 flex-1 min-w-0 text-left text-xs font-semibold text-[var(--ink)] cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                          )}
                          {isCollapsed ? (
                            <Folder className="w-3.5 h-3.5 shrink-0" style={{ color: folder.color }} />
                          ) : (
                            <FolderOpen
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: folder.color }}
                            />
                          )}
                          <span className="truncate">{folder.name}</span>
                          <span className="text-[10px] font-mono tabular-nums text-[var(--ink-muted)] ml-auto">
                            {folderBoards.length}
                          </span>
                        </button>
                        <div className="flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingFolderId(folder.id);
                              setRenameFolderDraft(folder.name);
                            }}
                            aria-label={`Rename folder ${folder.name}`}
                            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFolder(folder.id)}
                            aria-label={`Delete folder ${folder.name}`}
                            className="p-1 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {!isCollapsed && (
                    <div className="pl-4 space-y-0.5">
                      {folderBoards.length === 0 ? (
                        <div className="px-2 py-1 text-[11px] text-[var(--ink-muted)] italic">
                          Empty folder
                        </div>
                      ) : (
                        folderBoards.map((board) => renderBoardRow(board))
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Unfiled Boards */}
            {unfiledBoards.length > 0 && (
              <div className="space-y-0.5 pt-1">
                {folders.length > 0 && (
                  <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Unfiled Boards
                  </div>
                )}
                {unfiledBoards.map((board) => renderBoardRow(board))}
              </div>
            )}

            {filteredBoards.length === 0 && (
              <div className="py-5 text-center text-xs text-[var(--ink-muted)]">
                No boards match your filter.
              </div>
            )}
          </div>

          {/* Cabinet Footer Actions */}
          <div className="pt-2.5 border-t border-[var(--border)] flex flex-col gap-1.5 text-xs">
            <button
              type="button"
              onClick={handleGenerateStarters}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Add Smart Starter Boards
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Board (.json)
            </button>
            {importError && (
              <p className="text-[11px] text-[var(--danger)] leading-snug">{importError}</p>
            )}
          </div>
        </aside>
      )}

      {/* Right Main Board Workspace */}
      <div className="flex-1 min-w-0 w-full space-y-4">
        {/* Top Board Header */}
        <header className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-start gap-2.5 min-w-0">
            {!cabinetOpen && (
              <button
                type="button"
                onClick={() => setCabinetOpen(true)}
                title="Show filing cabinet"
                aria-label={`Show filing cabinet (${boards.length} boards)`}
                className="self-start sm:mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-2 rounded-lg border border-[var(--border)] bg-[var(--canvas)] text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0 whitespace-nowrap"
              >
                <PanelLeftOpen className="w-4 h-4" />
                <span className="lg:hidden">Boards ({boards.length})</span>
              </button>
            )}
            <div className="min-w-0 space-y-0.5">
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-[var(--ink)] truncate">
                {activeBoard ? activeBoard.name : 'Folio Studio'}
              </h1>
              <p className="text-xs text-[var(--ink-muted)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span className="font-mono tabular-nums font-medium text-[var(--ink)]">
                  {formatUnitLabel(story.vocabulary.unitShort, effectiveStoryChapter)}
                  {ws.spoilerLocked ? ' (Spoiler Locked)' : ''}
                </span>
                {activeBoard?.description && (
                  <>
                    <span aria-hidden="true" className="hidden sm:inline">·</span>
                    <span className="w-full sm:w-auto">{activeBoard.description}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {activeBoard && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  saveBoard({
                    ...activeBoard,
                    crossFilterEnabled: !activeBoard.crossFilterEnabled,
                  })
                }
                aria-pressed={activeBoard.crossFilterEnabled}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  activeBoard.crossFilterEnabled
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--canvas)] text-[var(--ink-muted)]'
                }`}
                title="When active, clicking a chart slice filters sibling charts & ledgers on this board"
              >
                <Filter className="w-3.5 h-3.5" />
                Cross-filter {activeBoard.crossFilterEnabled ? 'On' : 'Off'}
              </button>

              <button
                type="button"
                onClick={() => handleExportBoardJson(activeBoard)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                title="Download board definition as reusable JSON file"
              >
                <FileJson className="w-3.5 h-3.5" />
                Export Board
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingWidget(null);
                  setBuilderOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Widget
              </button>
            </div>
          )}
        </header>

        {/* Export Feedback Toast */}
        {exportToast && (
          <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent)] flex items-center justify-between gap-2">
            <span>{exportToast}</span>
            <button
              type="button"
              onClick={() => setExportToast(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Cross-Filter & Selection Drill-Down Panel */}
        {crossFilter && (
          <section className="rounded-2xl border border-[var(--accent)]/60 bg-[var(--surface)] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <Filter className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="font-semibold text-[var(--ink)]">
                  Selected: {crossFilter.label}
                </span>
                <span className="font-mono tabular-nums text-[var(--ink-muted)]">
                  ({drillEntries.length} {drillEntries.length === 1 ? 'entry' : 'entries'})
                </span>
                {activeBoard?.crossFilterEnabled && (
                  <span className="text-[11px] text-[var(--accent)]">
                    · Filtering sibling widgets
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setDrillExpanded((v) => !v)}
                  className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {drillExpanded ? 'Hide entries' : 'Inspect entries'}
                </button>
                <button
                  type="button"
                  onClick={() => setCrossFilter(null)}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Clear filter
                </button>
              </div>
            </div>

            {drillExpanded && (
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pt-1 border-t border-[var(--border)]/70">
                {drillEntries.map(({ entry, kind }) => (
                  <div
                    key={entry.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--canvas)] pl-1.5 pr-1 py-1 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onPeekEntry(entry.id)}
                      className="inline-flex items-center gap-1.5 hover:text-[var(--accent)] cursor-pointer"
                    >
                      {kind && (
                        <EntryAvatar
                          name={entry.name}
                          kind={kind}
                          mediaItem={null}
                          size="xs"
                        />
                      )}
                      <span className="font-medium text-[var(--ink)]">{entry.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEntry(entry.id)}
                      title={`Open ${entry.name} full sheet`}
                      aria-label={`Open ${entry.name} full sheet`}
                      className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                    {onOpenMindmapFocus && (
                      <button
                        type="button"
                        onClick={() => onOpenMindmapFocus(entry.id)}
                        title={`Focus ${entry.name} on Mindmap`}
                        aria-label={`Focus ${entry.name} on Mindmap`}
                        className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <GitBranch className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Widgets Grid */}
        {!activeBoard ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] py-14 text-center space-y-3">
            <p className="text-sm text-[var(--ink-muted)]">
              Create your first Folio board or generate smart starter boards from your story database.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleGenerateStarters}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Smart Boards
              </button>
            </div>
          </div>
        ) : activeBoard.widgets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] py-14 text-center space-y-3">
            <p className="text-sm font-medium text-[var(--ink)]">This board is empty</p>
            <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
              Add interactive pie charts, ranked bar charts, cross-tab matrices, chapter graphs, or customizable ledgers built directly from your story&apos;s Kinds, Fields, and Relations.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingWidget(null);
                setBuilderOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Widget
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            {activeBoard.widgets.map((widget, wIdx) => {
              const isMenuOpen = openWidgetMenuId === widget.id;
              const canExportImage = SVG_WIDGET_TYPES.has(widget.type);
              const effCh = resolveWidgetEffectiveChapter(story, widget.chapterPin);

              return (
                <article
                  key={widget.id}
                  className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 flex flex-col gap-3 ${
                    widget.width === 'full' ? 'xl:col-span-2' : ''
                  }`}
                >
                  {/* Widget Card Header */}
                  <div className="flex items-start justify-between gap-2 border-b border-[var(--border)]/70 pb-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-[var(--ink)] truncate">
                          {widget.title}
                        </h3>
                        {widget.chapterPin !== null && widget.chapterPin !== undefined && (
                          <span className="text-[11px] font-mono tabular-nums text-[var(--accent)]">
                            · Frozen {formatUnitLabel(story.vocabulary.unitShort, effCh)}
                          </span>
                        )}
                        {widget.pinnedToOverview && (
                          <Pin
                            className="w-3 h-3 text-[var(--accent)] shrink-0"
                            aria-label="Pinned to Overview"
                          />
                        )}
                      </div>
                      {widget.subtitle && (
                        <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 truncate">
                          {widget.subtitle}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 relative">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingWidget(widget);
                          setBuilderOpen(true);
                        }}
                        title="Customize widget"
                        aria-label={`Customize ${widget.title}`}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handlePatchWidget(widget.id, {
                            pinnedToOverview: !widget.pinnedToOverview,
                          })
                        }
                        title={
                          widget.pinnedToOverview ? 'Unpin from Overview' : 'Pin to Story Overview'
                        }
                        aria-label={
                          widget.pinnedToOverview
                            ? `Unpin ${widget.title} from Overview`
                            : `Pin ${widget.title} to Overview`
                        }
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          widget.pinnedToOverview
                            ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                            : 'text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handlePatchWidget(widget.id, {
                            width: widget.width === 'full' ? 'half' : 'full',
                          })
                        }
                        title={widget.width === 'full' ? 'Half width' : 'Full width'}
                        aria-label={`Toggle width for ${widget.title}`}
                        className="hidden xl:inline-flex p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        {widget.width === 'full' ? (
                          <Minimize2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenWidgetMenuId(isMenuOpen ? null : widget.id)
                        }
                        title="Export & widget actions"
                        aria-label={`More actions for ${widget.title}`}
                        className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>

                      {isMenuOpen && (
                        <div className="absolute right-0 top-8 z-30 w-52 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl py-1.5 text-xs">
                          {canExportImage && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenWidgetMenuId(null);
                                  void handleExportWidgetImage(widget, 'png');
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                                Download PNG (2x)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenWidgetMenuId(null);
                                  void handleExportWidgetImage(widget, 'svg');
                                }}
                                className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                                Download SVG vector
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenWidgetMenuId(null);
                              handleExportWidgetCsvOrMd(widget, 'csv');
                            }}
                            className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                            Export CSV (.csv)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenWidgetMenuId(null);
                              handleExportWidgetCsvOrMd(widget, 'md');
                            }}
                            className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                            Export Markdown (.md)
                          </button>
                          {onOpenLibraryWithKind && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenWidgetMenuId(null);
                                onOpenLibraryWithKind(
                                  widget.query.kindIds.length === 1 ? widget.query.kindIds[0] : null,
                                  widget.query.searchText || undefined,
                                );
                              }}
                              className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                            >
                              <Library className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                              Open in Library
                            </button>
                          )}
                          <div className="my-1 border-t border-[var(--border)]" />
                          <button
                            type="button"
                            onClick={() => handleDuplicateWidget(widget)}
                            className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                            Duplicate widget
                          </button>
                          {wIdx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMoveWidget(widget.id, -1)}
                              className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                              Move earlier
                            </button>
                          )}
                          {wIdx < activeBoard.widgets.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleMoveWidget(widget.id, 1)}
                              className="w-full px-3 py-1.5 text-left hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                              Move later
                            </button>
                          )}
                          <div className="my-1 border-t border-[var(--border)]" />
                          <button
                            type="button"
                            onClick={() => handleDeleteWidget(widget.id)}
                            className="w-full px-3 py-1.5 text-left text-[var(--danger)] hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete widget
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Widget Body */}
                  <FolioWidgetBody
                    widget={widget}
                    ctx={ctx}
                    mediaById={mediaById}
                    crossFilter={crossFilter}
                    crossFilterEnabled={Boolean(activeBoard.crossFilterEnabled)}
                    svgRef={(el) => {
                      svgRefs.current.set(widget.id, el);
                    }}
                    onSelectBucket={(label, ids) => handleSelectBucket(widget.id, label, ids)}
                    onPeekEntry={onPeekEntry}
                    onOpenEntry={onOpenEntry}
                    onUpdateWidget={(patch) => handlePatchWidget(widget.id, patch)}
                  />
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Visual Widget & Multi-Connection Query Builder Modal */}
      {builderOpen && (
        <FolioWidgetBuilderModal
          open={builderOpen}
          ctx={ctx}
          initialWidget={editingWidget}
          onSave={handleSaveWidget}
          onClose={() => {
            setBuilderOpen(false);
            setEditingWidget(null);
          }}
        />
      )}
    </div>
  );

  function renderBoardRow(board: FolioBoard) {
    const isActive = activeBoard?.id === board.id;
    const isRenaming = renamingBoardId === board.id;

    return (
      <div
        key={board.id}
        className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-xs group transition-colors ${
          isActive
            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
            : 'text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
        }`}
      >
        {isRenaming ? (
          <div className="flex items-center gap-1 flex-1 min-w-0">
            <input
              type="text"
              value={renameBoardDraft}
              onChange={(e) => setRenameBoardDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRenameBoard(board.id);
                if (e.key === 'Escape') setRenamingBoardId(null);
              }}
              autoFocus
              className="flex-1 min-w-0 rounded border border-[var(--accent)] bg-[var(--canvas)] px-1.5 py-0.5 text-xs text-[var(--ink)]"
            />
            <button
              type="button"
              onClick={() => handleRenameBoard(board.id)}
              aria-label="Save board name"
              className="p-0.5 text-[var(--accent)] cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveBoardId(board.id);
                if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                  setCabinetOpen(false);
                }
              }}
              className="flex-1 min-w-0 text-left truncate cursor-pointer"
            >
              {board.name}
            </button>
            <span className={`text-[10px] font-mono tabular-nums text-[var(--ink-muted)] shrink-0 ${isActive ? 'hidden sm:inline group-hover:hidden' : 'group-hover:hidden'}`}>
              {board.widgets.length}
            </span>
            <div className={`${isActive ? 'flex sm:hidden sm:group-hover:flex' : 'hidden group-hover:flex'} items-center gap-0.5 shrink-0`}>
              {folders.length > 0 && (
                <select
                  value={board.folderId ?? ''}
                  onChange={(e) => handleMoveBoardToFolder(board.id, e.target.value || null)}
                  title="Move to folder"
                  aria-label={`Move ${board.name} to folder`}
                  className="max-w-[70px] rounded border border-[var(--border)] bg-[var(--canvas)] text-[10px] text-[var(--ink)] px-1 py-0.5"
                >
                  <option value="">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => {
                  setRenamingBoardId(board.id);
                  setRenameBoardDraft(board.name);
                }}
                title="Rename board"
                aria-label={`Rename ${board.name}`}
                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDuplicateBoard(board)}
                title="Duplicate board"
                aria-label={`Duplicate ${board.name}`}
                className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <Copy className="w-3 h-3" />
              </button>
              {boards.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteBoard(board.id)}
                  title="Delete board"
                  aria-label={`Delete ${board.name}`}
                  className="p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }
}
