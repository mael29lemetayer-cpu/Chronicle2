import React, { useCallback, useEffect, useState } from 'react';
import { FolderOpen, HardDrive, RefreshCw, RotateCcw, Sparkles, Trash2, Unlink } from 'lucide-react';
import type {
  AppSettings,
  ChronicleDatabase,
  Kind,
  OrganicIntent,
  OrganicSettings,
  RelationType,
  Story,
} from '../types/chronicle';
import { getEffectiveOrganicSettings, type OrganicActions } from '../utils/organicResolver';
import {
  connectLocalMediaFolder,
  disconnectLocalMediaFolder,
  formatBytes,
  getMediaStorageStats,
  pruneUnusedMediaBlobs,
  type MediaStorageStats,
} from '../data/mediaStore';
import { loadAllSafetySnapshotDbs } from '../data/storage';
import { collectActiveMediaBlobKeys } from '../utils/storageCompaction';
import { resolveLocationRelationIds } from '../utils/atlasJourney';
import { StudioAccordionSection } from './StudioAccordionSection';
import { SearchInput } from './UiPrimitives';

export function StudioAtlasSettingsSection({
  story,
  kinds,
  activeRelations,
  open,
  onToggle,
  onUpdateStory,
}: {
  story: Story;
  kinds: Kind[];
  activeRelations: RelationType[];
  open: boolean;
  onToggle: (next: boolean) => void;
  onUpdateStory: (patch: Partial<Story>) => void;
}) {
  const [relSearch, setRelSearch] = useState('');
  const atlas = story.atlasSettings ?? {};
  const explicitRelIds = atlas.locationRelationIds ?? [];
  const effectiveRelIds = resolveLocationRelationIds(story, kinds, activeRelations);

  const patchAtlas = (patch: Partial<NonNullable<Story['atlasSettings']>>) => {
    onUpdateStory({
      atlasSettings: { ...atlas, ...patch },
    });
  };

  const toggleLocationRel = (relId: string) => {
    const base = explicitRelIds.length > 0 ? explicitRelIds : effectiveRelIds;
    const exists = base.includes(relId);
    const next = exists ? base.filter((id) => id !== relId) : [...base, relId];
    patchAtlas({ locationRelationIds: next });
  };

  const rq = relSearch.trim().toLowerCase();
  const filteredRels = rq
    ? activeRelations.filter(
        (r) =>
          r.name.toLowerCase().includes(rq) ||
          r.phrases.some((p) => p.toLowerCase().includes(rq)),
      )
    : activeRelations;

  return (
    <StudioAccordionSection
      emoji="🗺️"
      title="Maps & Journey (Atlas)"
      subtitle="Map pins, journey path tracking, and location relations"
      meta={`${effectiveRelIds.length} location ${effectiveRelIds.length === 1 ? 'relation' : 'relations'}`}
      open={open}
      onToggle={onToggle}
    >
      <p className="text-xs text-[var(--muted)] -mt-1">
        Customize how Story Maps detect who is at each pinned location and trace character journeys
        as you scrub the bottom chapter slider.
      </p>

      {/* Location / Movement Relations */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[var(--text)]">
            Relations that count as Location / Movement
          </div>
          {explicitRelIds.length > 0 && (
            <button
              type="button"
              onClick={() => patchAtlas({ locationRelationIds: undefined })}
              className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
            >
              Reset to auto-detect
            </button>
          )}
        </div>
        <p className="text-[11px] text-[var(--muted)]">
          {explicitRelIds.length === 0
            ? 'Auto-detecting from your Location shortcut role and relations targeting Place/Setting kinds. Toggle any relation below to customize.'
            : 'Using your custom location relation selection.'}
        </p>

        {activeRelations.length > 6 && (
          <SearchInput
            value={relSearch}
            onChange={setRelSearch}
            placeholder="Filter relations…"
            ariaLabel="Filter map location relations"
            size="sm"
            surface="surface-2"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
          {filteredRels.map((rel) => {
            const checked =
              explicitRelIds.length > 0
                ? explicitRelIds.includes(rel.id)
                : effectiveRelIds.includes(rel.id);
            return (
              <label
                key={rel.id}
                className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleLocationRel(rel.id)}
                  className="accent-[var(--accent)]"
                />
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: rel.color }}
                />
                <span className="truncate font-medium">{rel.name}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Behavior & Display Toggles */}
      <div className="border-t border-[var(--border)] pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]">
          <input
            type="checkbox"
            checked={atlas.includeEventsInJourney !== false}
            onChange={(e) => patchAtlas({ includeEventsInJourney: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Include timeline events with locations in journeys
        </label>

        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]">
          <input
            type="checkbox"
            checked={atlas.showPortraitsOnPins !== false}
            onChange={(e) => patchAtlas({ showPortraitsOnPins: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Show portraits on map pins
        </label>

        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]">
          <input
            type="checkbox"
            checked={atlas.showOccupantsOnPins !== false}
            onChange={(e) => patchAtlas({ showOccupantsOnPins: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Show active occupant counts on pins
        </label>

        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)]">
          <input
            type="checkbox"
            checked={atlas.showJourneyChapterLabels !== false}
            onChange={(e) => patchAtlas({ showJourneyChapterLabels: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Show chapter badges along journey paths
        </label>

        <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 cursor-pointer text-[var(--text)] sm:col-span-2">
          <input
            type="checkbox"
            checked={Boolean(atlas.allowAnyKindPins)}
            onChange={(e) => patchAtlas({ allowAnyKindPins: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Allow pinning any Kind onto maps (not only Place / Setting kinds)
        </label>
      </div>

      {/* Default Pin Size, Marker Style, Global Scale Sliders & Journey Line Color */}
      <div className="border-t border-[var(--border)] pt-3 space-y-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--muted)]">Marker Style</span>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
              {(
                [
                  ['icon', 'Icon / Photo'],
                  ['dot', 'Clean Dot'],
                ] as const
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => patchAtlas({ pinStyle: st })}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    (atlas.pinStyle ?? 'icon') === st
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--muted)]">Default Pin Size</span>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5">
              {(['sm', 'md', 'lg'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => patchAtlas({ defaultPinSize: sz })}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    (atlas.defaultPinSize ?? 'md') === sz
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {sz === 'sm' ? 'Small' : sz === 'lg' ? 'Large' : 'Medium'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--muted)]">Journey Line Color</span>
            <input
              type="color"
              value={atlas.journeyLineColor || '#4F46E5'}
              onChange={(e) => patchAtlas({ journeyLineColor: e.target.value })}
              aria-label="Custom journey line color"
              className="h-7 w-9 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
            />
            {atlas.journeyLineColor && (
              <button
                type="button"
                onClick={() => patchAtlas({ journeyLineColor: undefined })}
                className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] underline cursor-pointer"
              >
                Match tracked entry&apos;s Kind
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <div className="flex items-center justify-between font-medium text-[var(--text)]">
              <span>Global Dot Size</span>
              <span className="font-mono-code tabular-nums text-[var(--accent)]">
                {Math.round((atlas.pinSizeScale ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={3.5}
              step={0.05}
              value={atlas.pinSizeScale ?? 1}
              onChange={(e) => patchAtlas({ pinSizeScale: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between font-medium text-[var(--text)]">
              <span>Global Location Name Size</span>
              <span className="font-mono-code tabular-nums text-[var(--accent)]">
                {Math.round((atlas.labelSizeScale ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={3.0}
              step={0.05}
              value={atlas.labelSizeScale ?? 1}
              onChange={(e) => patchAtlas({ labelSizeScale: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between font-medium text-[var(--text)]">
              <span>Territory Fill Transparency</span>
              <span className="font-mono-code tabular-nums text-[var(--accent)]">
                {Math.round((atlas.territoryFillOpacity ?? 0.22) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={atlas.territoryFillOpacity ?? 0.22}
              onChange={(e) => patchAtlas({ territoryFillOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between font-medium text-[var(--text)]">
              <span>Map Artwork Opacity</span>
              <span className="font-mono-code tabular-nums text-[var(--accent)]">
                {Math.round((atlas.mapImageOpacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.02}
              value={atlas.mapImageOpacity ?? 1}
              onChange={(e) => patchAtlas({ mapImageOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </label>

          <label className="block space-y-1 sm:col-span-2">
            <div className="flex items-center justify-between font-medium text-[var(--text)]">
              <span>Pins &amp; Labels Opacity</span>
              <span className="font-mono-code tabular-nums text-[var(--accent)]">
                {Math.round((atlas.pinOpacity ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={atlas.pinOpacity ?? 1}
              onChange={(e) => patchAtlas({ pinOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--accent)] cursor-pointer"
            />
          </label>
        </div>
      </div>
    </StudioAccordionSection>
  );
}

export function StudioMediaStorageSection({
  db,
  open,
  onToggle,
  onUpdateSettings,
}: {
  db: ChronicleDatabase;
  open: boolean;
  onToggle: (next: boolean) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}) {
  const [stats, setStats] = useState<MediaStorageStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const refreshStats = useCallback(async () => {
    const next = await getMediaStorageStats();
    setStats(next);
  }, []);

  useEffect(() => {
    if (open) {
      void refreshStats();
    }
  }, [open, refreshStats]);

  const handleConnectFolder = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await connectLocalMediaFolder();
      if (res) {
        onUpdateSettings({ mediaFolderName: res.name });
        setStatusMsg(
          `Connected local folder “${res.name}”${res.synced > 0 ? ` and synced ${res.synced} image(s).` : '.'}`,
        );
        await refreshStats();
      }
    } catch {
      setStatusMsg('Folder selection cancelled or blocked by browser permissions.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectFolder = async () => {
    setBusy(true);
    try {
      await disconnectLocalMediaFolder();
      onUpdateSettings({ mediaFolderName: null });
      setStatusMsg('Disconnected local folder. Images remain safely cached in browser IndexedDB.');
      await refreshStats();
    } finally {
      setBusy(false);
    }
  };

  const handlePruneUnused = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const snapshotDbs = await loadAllSafetySnapshotDbs();
      const activeKeys = collectActiveMediaBlobKeys(db, snapshotDbs);
      const res = await pruneUnusedMediaBlobs(activeKeys);
      setStatusMsg(
        res.removed > 0
          ? `Removed ${res.removed} unused image(s) and freed ${formatBytes(res.freedBytes)} (binned items & Safety Snapshots protected).`
          : 'Storage is already clean — no unused image files found.',
      );
      await refreshStats();
    } finally {
      setBusy(false);
    }
  };

  const s = db.settings;

  return (
    <StudioAccordionSection
      emoji="🖼️"
      title="Image Storage, Compression & Local Folder"
      subtitle="Portrait & map image quality, size limits, and disk folder sync"
      meta={stats ? `${stats.count} files · ${formatBytes(stats.totalBytes)}` : 'WebP · Separate store'}
      open={open}
      onToggle={onToggle}
    >
      <p className="text-xs text-[var(--muted)] -mt-1">
        Portraits and Story Maps are automatically compressed to lightweight WebP and stored in a
        dedicated media database separate from your story text and undo history.
      </p>

      {/* Storage Overview Card */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <HardDrive className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <div>
            <div className="font-semibold text-[var(--text)] font-mono-code tabular-nums">
              {stats ? `${stats.count} compressed images · ${formatBytes(stats.totalBytes)}` : 'Calculating…'}
            </div>
            <div className="text-[11px] text-[var(--muted)]">
              {stats?.folderConnected
                ? `Mirroring to local folder: ${stats.folderName}`
                : stats?.folderSupported
                  ? 'Stored in local browser IndexedDB · optional desktop folder link available'
                  : 'Stored in compressed IndexedDB (mobile-safe local storage)'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            disabled={busy}
            onClick={() => void refreshStats()}
            aria-label="Refresh storage stats"
            className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePruneUnused()}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clean Unused
          </button>
        </div>
      </div>

      {/* Optional Local Folder Sync */}
      {stats?.folderSupported && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-semibold text-[var(--text)]">Local Media Folder (Desktop)</div>
            <div className="text-[11px] text-[var(--muted)]">
              {stats.folderConnected
                ? `Connected to “${stats.folderName}”. New portraits & maps save straight into this folder too.`
                : 'Link any folder on your computer to mirror all portraits and story maps as real .webp files.'}
            </div>
          </div>
          {stats.folderConnected ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisconnectFolder()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)] hover:border-red-500 hover:text-red-600 cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              Disconnect Folder
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConnectFolder()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Link Local Folder
            </button>
          )}
        </div>
      )}

      {statusMsg && (
        <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 px-3 py-2 text-xs text-[var(--text)]">
          {statusMsg}
        </div>
      )}

      {/* Compression & Resolution Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="flex flex-col gap-1">
          <span className="font-medium text-[var(--muted)]">Max Portrait Size</span>
          <select
            value={s.mediaMaxPortraitPx ?? 512}
            onChange={(e) => onUpdateSettings({ mediaMaxPortraitPx: Number(e.target.value) })}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)]"
          >
            <option value={256}>256 px (Ultra-light ~15 KB)</option>
            <option value={512}>512 px (Balanced ~40 KB)</option>
            <option value={768}>768 px (Crisp ~80 KB)</option>
            <option value={1024}>1024 px (High-res ~140 KB)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-medium text-[var(--muted)]">Max Map Resolution</span>
          <select
            value={s.mediaMaxMapPx ?? 2200}
            onChange={(e) => onUpdateSettings({ mediaMaxMapPx: Number(e.target.value) })}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)]"
          >
            <option value={1600}>1600 px (Light ~180 KB)</option>
            <option value={2200}>2200 px (Balanced ~350 KB)</option>
            <option value={3200}>3200 px (Detailed ~700 KB)</option>
            <option value={4096}>4096 px (Ultra-sharp ~1.2 MB)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-medium text-[var(--muted)]">WebP Quality</span>
          <select
            value={s.mediaQuality ?? 0.82}
            onChange={(e) => onUpdateSettings({ mediaQuality: Number(e.target.value) })}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)]"
          >
            <option value={0.65}>65% (Smallest files)</option>
            <option value={0.75}>75% (Compact)</option>
            <option value={0.82}>82% (Recommended)</option>
            <option value={0.92}>92% (Near-lossless)</option>
          </select>
        </label>
      </div>

      <label className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs cursor-pointer text-[var(--text)]">
        <span>
          <span className="font-medium">Include image data in JSON backups</span>
          <span className="block text-[11px] text-[var(--muted)]">
            Keep off for tiny instant text backups; turn on when transferring portraits &amp; maps to another device.
          </span>
        </span>
        <input
          type="checkbox"
          checked={Boolean(s.mediaIncludeInExport)}
          onChange={(e) => onUpdateSettings({ mediaIncludeInExport: e.target.checked })}
          className="accent-[var(--accent)]"
        />
      </label>
    </StudioAccordionSection>
  );
}

const ORGANIC_INTENT_LABELS: Record<OrganicIntent, string> = {
  location_containment: 'Place inside Territory / Region',
  location_presence: 'Entry at Place / Location',
  membership: 'Member of Group / Organization',
  adjacency: 'Adjacent / Bordering Territories',
  ownership: 'Owns / Carries Item',
  participation: 'Participated in Event',
  social: 'Social Connection (Ally / Rival)',
  general: 'General Connection',
};

export function StudioOrganicSettingsSection({
  story,
  activeRelations,
  open,
  onToggle,
  organicActions,
}: {
  story: Story;
  activeRelations: RelationType[];
  open: boolean;
  onToggle: (next: boolean) => void;
  organicActions: OrganicActions;
}) {
  const cfg = getEffectiveOrganicSettings(story);
  const relById = new Map(activeRelations.map((r) => [r.id, r]));
  const dismissedCount = Object.values(cfg.dismissedKeys ?? {}).filter(Boolean).length;
  const preferredEntries = Object.entries(cfg.preferredRelationsByIntent ?? {}).filter(
    ([, rid]) => Boolean(rid),
  ) as Array<[OrganicIntent, string]>;

  const patch = (p: Partial<OrganicSettings>) => organicActions.updateOrganicSettings(p);

  const triggerList: Array<{
    key: keyof Pick<
      OrganicSettings,
      | 'atlasContainment'
      | 'atlasTerritoryBatch'
      | 'atlasPinMove'
      | 'atlasBorderAdjacent'
      | 'atlasDetailMap'
      | 'mindmapConnect'
      | 'libraryBulkGroup'
      | 'consoleUnknownSyntax'
      | 'eventChartLink'
    >;
    label: string;
    desc: string;
  }> = [
    {
      key: 'atlasContainment',
      label: 'Map: Pin placed inside Territory',
      desc: 'Offer to link a pin to the territory containing it.',
    },
    {
      key: 'atlasTerritoryBatch',
      label: 'Map: Territory drawn around Pins',
      desc: 'Batch-link pins or sub-regions inside a newly drawn border.',
    },
    {
      key: 'atlasPinMove',
      label: 'Map: Pin dragged to a new Territory',
      desc: 'Offer to update links when moving a pin across borders.',
    },
    {
      key: 'atlasBorderAdjacent',
      label: 'Map: Snapped / Adjacent Territories',
      desc: 'Suggest a bordering relation when two territories share an edge.',
    },
    {
      key: 'atlasDetailMap',
      label: 'Map: Matching Pin for New Map',
      desc: 'Offer to link a new detail map when its name matches an existing pin.',
    },
    {
      key: 'mindmapConnect',
      label: 'Mindmap: Quick Node Connect',
      desc: 'Use smart relation suggestions when connecting two nodes.',
    },
    {
      key: 'libraryBulkGroup',
      label: 'Library: Bulk Group / Link',
      desc: 'Suggest membership relations & inline creator in multi-select.',
    },
    {
      key: 'consoleUnknownSyntax',
      label: 'Capture: Unknown Sigil / Verb Helper',
      desc: 'Inline Mini-Studio creators when typing an unknown sigil or phrase.',
    },
    {
      key: 'eventChartLink',
      label: 'Timeline: Inline Event Linking',
      desc: 'Quickly link participants or locations from an event card.',
    },
  ];

  return (
    <StudioAccordionSection
      emoji="🧠"
      title="Organic Suggestions & Smart Resolver"
      subtitle="How Chronicle detects your custom relations before suggesting presets"
      meta={cfg.enabled ? 'Active · Local' : 'Paused'}
      open={open}
      onToggle={onToggle}
    >
      <p className="text-xs text-[var(--muted)] -mt-1">
        Chronicle automatically detects your own custom relations (like “situated in” or “sworn to”)
        before ever suggesting a preset. Every prompt is optional and customizable.
      </p>

      {/* Master Toggle & Default Map Link Chapter */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 cursor-pointer text-[var(--text)]">
          <span className="flex items-center gap-2 font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            Enable Organic Suggestions
          </span>
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => patch({ enabled: e.target.checked })}
            className="accent-[var(--accent)]"
          />
        </label>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[var(--text)]">
          <span className="font-medium text-[var(--muted)]">Default Map Link Unit</span>
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {(
              [
                ['current', `Current ${story.vocabulary.unitShort}`],
                ['zero', `${story.vocabulary.unitShort} 0 (Always)`],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => patch({ defaultMapLinkChapter: val })}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                  cfg.defaultMapLinkChapter === val
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Per-trigger toggles */}
      {cfg.enabled && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
          {triggerList.map((t) => (
            <label
              key={t.key}
              className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-2 cursor-pointer text-[var(--text)]"
            >
              <input
                type="checkbox"
                checked={cfg[t.key] !== false}
                onChange={(e) => patch({ [t.key]: e.target.checked })}
                className="mt-0.5 accent-[var(--accent)]"
              />
              <span className="min-w-0">
                <span className="block font-medium">{t.label}</span>
                <span className="block text-[11px] text-[var(--muted)]">{t.desc}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      {/* Remembered Preferred Relations per Intent */}
      <div className="border-t border-[var(--border)] pt-3 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--text)]">
            Remembered Relations by Intent ({preferredEntries.length})
          </span>
          {preferredEntries.length > 0 && (
            <button
              type="button"
              onClick={() => patch({ preferredRelationsByIntent: {} })}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset all remembered
            </button>
          )}
        </div>
        {preferredEntries.length === 0 ? (
          <p className="text-[11px] text-[var(--muted)]">
            None pinned yet. When you check “Remember for future” on any suggestion, your chosen
            relation appears here and can be changed anytime.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {preferredEntries.map(([intent, relId]) => {
              const rel = relById.get(relId);
              return (
                <div
                  key={intent}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--muted)] truncate">
                      {ORGANIC_INTENT_LABELS[intent] ?? intent}
                    </div>
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text)] truncate">
                      {rel && (
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: rel.color }}
                        />
                      )}
                      {rel ? rel.name : '(Archived relation)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...(cfg.preferredRelationsByIntent ?? {}) };
                      delete next[intent];
                      patch({ preferredRelationsByIntent: next });
                    }}
                    className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Restore Dismissed Prompts */}
      {dismissedCount > 0 && (
        <div className="border-t border-[var(--border)] pt-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--muted)]">
            {dismissedCount} silenced suggestion{dismissedCount === 1 ? '' : 's'}.
          </span>
          <button
            type="button"
            onClick={() => patch({ dismissedKeys: {} })}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Restore silenced prompts
          </button>
        </div>
      )}
    </StudioAccordionSection>
  );
}

