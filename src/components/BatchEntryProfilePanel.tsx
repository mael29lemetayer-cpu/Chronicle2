import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  Crop,
  FileText,
  Link2,
  MessageSquareQuote,
  Plus,
  Tag,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type {
  ActiveLinkView,
  Entry,
  EntrySnapshot,
  Kind,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import type {
  BatchEntryDraft,
  BatchLinkDraft,
} from '../engine/workspaceHelpers';

export interface BatchActiveRelationItem {
  link: ActiveLinkView;
  direction: 'out' | 'in';
  rel: RelationType;
  other: Entry;
  otherKind: Kind | undefined;
}
import { createId } from '../engine/normalize';
import type { CompressedImageResult } from '../data/mediaStore';
import { KindFieldsEditor } from './KindFieldsEditor';
import type { OrganicActions } from '../utils/organicResolver';
import { SearchableOptionSelect } from './SearchablePickers';
import { ImageCropModal } from './ImageCropModal';

export interface PendingBatchPortrait {
  file: File;
  previewUrl: string;
  caption: string;
  cropped?: CompressedImageResult;
}

export interface BatchEntryProfilePanelProps {
  draft: BatchEntryDraft;
  kind: Kind;
  story: Story;
  chapter: UnitNumber;
  compactMode: boolean;
  batchDrafts: BatchEntryDraft[];
  batchLinks: BatchLinkDraft[];
  kindsById: Map<string, Kind>;
  relsById: Map<string, RelationType>;
  relationTypes: RelationType[];
  visibleSnapshots: EntrySnapshot[];
  /** Current snapshot values when draft.isExisting is true */
  existingSnapshot: EntrySnapshot | null;
  /** Active outgoing/mutual links at current chapter when draft.isExisting is true */
  existingActiveLinks: BatchActiveRelationItem[];
  /** Pending portrait selected for a newly created entry */
  pendingPortrait?: PendingBatchPortrait;
  onUpdateDraft: (updater: (d: BatchEntryDraft) => BatchEntryDraft) => void;
  onAddRowLink: (initial?: Partial<BatchLinkDraft>) => void;
  onUpdateLink: (linkId: string, updater: (lk: BatchLinkDraft) => BatchLinkDraft) => void;
  onRemoveLink: (linkId: string) => void;
  onSetPendingPortrait?: (portrait: PendingBatchPortrait | null) => void;
  onOpenPortraitModal?: (entryId: string, chapter: UnitNumber) => void;
  onResolveTargetKindId: (refKey: string) => string | null;
  organicActions?: OrganicActions;
}

export function BatchEntryProfilePanel({
  draft,
  kind,
  story,
  chapter,
  compactMode,
  batchDrafts,
  batchLinks,
  kindsById,
  relsById,
  relationTypes,
  visibleSnapshots,
  existingSnapshot,
  existingActiveLinks,
  pendingPortrait,
  onUpdateDraft,
  onAddRowLink,
  onUpdateLink,
  onRemoveLink,
  onSetPendingPortrait,
  onOpenPortraitModal,
  onResolveTargetKindId,
  organicActions,
}: BatchEntryProfilePanelProps) {
  const [showRenameBox, setShowRenameBox] = useState(Boolean(draft.renameTo?.trim()));
  const [showActiveLinks, setShowActiveLinks] = useState(false);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);

  const rowFromRef = `tmp:${draft.tempId}`;
  const rowLinks = useMemo(
    () =>
      batchLinks.filter(
        (lk) =>
          lk.fromRef === rowFromRef ||
          (draft.existingEntryId && lk.fromRef === `ent:${draft.existingEntryId}`),
      ),
    [batchLinks, rowFromRef, draft.existingEntryId],
  );

  const validSourceRels = useMemo(
    () =>
      relationTypes.filter(
        (r) =>
          !r.archived &&
          (r.allowedSourceKindIds.length === 0 || r.allowedSourceKindIds.includes(kind.id)),
      ),
    [relationTypes, kind.id],
  );

  const currentFieldValues = useMemo(() => {
    if (!existingSnapshot) return undefined;
    const out: Record<string, string> = {};
    for (const f of kind.fields) {
      if (f.archived) continue;
      if (f.type === 'list') {
        const list = existingSnapshot.listFields[f.id] ?? [];
        if (list.length > 0) out[f.id] = list.join(', ');
      } else {
        const v = existingSnapshot.fields[f.id]?.value;
        if (v) out[f.id] = v;
      }
    }
    return out;
  }, [existingSnapshot, kind.fields]);

  const quotes = draft.quotes ?? [];
  const notes = draft.notes ?? [];
  const unlinks = draft.unlinks ?? [];

  const handlePortraitFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onSetPendingPortrait) return;
    const previewUrl = URL.createObjectURL(file);
    onSetPendingPortrait({
      file,
      previewUrl,
      caption: pendingPortrait?.caption ?? '',
    });
    e.target.value = '';
  };

  const toggleActiveUnlink = (relId: string, targetEntryId: string, targetName: string) => {
    onUpdateDraft((d) => {
      const prev = d.unlinks ?? [];
      const exists = prev.some(
        (u) => u.relationTypeId === relId && u.targetEntryId === targetEntryId,
      );
      return {
        ...d,
        unlinks: exists
          ? prev.filter(
              (u) => !(u.relationTypeId === relId && u.targetEntryId === targetEntryId),
            )
          : [
              ...prev,
              {
                id: createId('bul'),
                relationTypeId: relId,
                targetEntryId,
                targetName,
              },
            ],
      };
    });
  };

  const handleSwitchActiveLink = (relId: string, targetEntryId: string, targetName: string) => {
    // 1. Mark the old link for UNLINK if not already marked
    const alreadyUnlinked = unlinks.some(
      (u) => u.relationTypeId === relId && u.targetEntryId === targetEntryId,
    );
    if (!alreadyUnlinked) {
      toggleActiveUnlink(relId, targetEntryId, targetName);
    }
    // 2. Open an inline replacement connection row with the same relation pre-selected
    onAddRowLink({
      fromRef: rowFromRef,
      relationTypeId: relId,
      toRef: '',
      role: '',
      mode: 'link',
    });
  };

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 flex flex-col gap-3">
      {/* 1. Kind-Specific Fields */}
      <KindFieldsEditor
        kind={kind}
        values={draft.fields}
        currentValues={currentFieldValues}
        entryRefs={draft.entryFieldRefs}
        kindsById={kindsById}
        visibleSnapshots={visibleSnapshots}
        batchOptions={batchDrafts
          .filter((other) => other.tempId !== draft.tempId && other.name.trim())
          .map((other) => ({
            tempId: other.tempId,
            kindId: other.kindId,
            name: other.name,
          }))}
        excludeEntryId={draft.existingEntryId}
        compact={compactMode}
        onChangeValue={(fid, val) =>
          onUpdateDraft((d) => ({
            ...d,
            fields: { ...d.fields, [fid]: val },
          }))
        }
        onChangeEntryRef={(fid, tok) =>
          onUpdateDraft((d) => ({
            ...d,
            entryFieldRefs: { ...(d.entryFieldRefs ?? {}), [fid]: tok },
          }))
        }
        onAddFieldOption={
          organicActions
            ? (fieldId, option) => organicActions.addOptionToFieldInline(kind.id, fieldId, option)
            : undefined
        }
        onAddField={
          organicActions
            ? (input) => {
                organicActions.addFieldToKindInline(kind.id, input);
              }
            : undefined
        }
      />

      {/* 2. Aliases & Quick Profile Actions Toolbar (Tap parity!) */}
      <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={draft.aliases.join(', ')}
            onChange={(e) =>
              onUpdateDraft((d) => ({
                ...d,
                aliases: e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              }))
            }
            placeholder={
              existingSnapshot && existingSnapshot.aliases.length > 0
                ? `Add aliases (current: ${existingSnapshot.aliases.map((a) => a.name).join(', ')})`
                : 'Aliases / titles (comma-separated)...'
            }
            aria-label={`Aliases for ${draft.name || 'batch entry'}`}
            className="flex-1 min-w-[180px] rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--accent)]"
          />

          {story.features.theories && (
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={Boolean(draft.suspected)}
                onChange={(e) =>
                  onUpdateDraft((d) => ({
                    ...d,
                    suspected: e.target.checked,
                  }))
                }
                className="accent-[var(--accent)]"
              />
              Theory (maybe)
            </label>
          )}
        </div>

        {/* Action buttons matching Tap profile actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          {validSourceRels.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onAddRowLink({
                  fromRef: rowFromRef,
                  relationTypeId: validSourceRels[0].id,
                  toRef: '',
                  role: '',
                  mode: 'link',
                })
              }
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            >
              <Link2 className="h-3 w-3" />
              + Connection{rowLinks.length > 0 ? ` (${rowLinks.length})` : ''}
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onUpdateDraft((d) => ({
                ...d,
                quotes: [...(d.quotes ?? []), ''],
              }))
            }
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            <MessageSquareQuote className="h-3 w-3" />
            + Quote{quotes.length > 0 ? ` (${quotes.length})` : ''}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateDraft((d) => ({
                ...d,
                notes: [...(d.notes ?? []), ''],
              }))
            }
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
          >
            <FileText className="h-3 w-3" />
            + Note{notes.length > 0 ? ` (${notes.length})` : ''}
          </button>

          {draft.isExisting && draft.existingEntryId && onOpenPortraitModal ? (
            <button
              type="button"
              onClick={() => onOpenPortraitModal(draft.existingEntryId!, chapter)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            >
              <Camera className="h-3 w-3" />
              Portrait
            </button>
          ) : onSetPendingPortrait ? (
            <>
              <input
                ref={portraitInputRef}
                type="file"
                accept="image/*"
                onChange={handlePortraitFileChange}
                className="hidden"
                aria-label={`Upload portrait for ${draft.name || 'new entry'}`}
              />
              <button
                type="button"
                onClick={() => portraitInputRef.current?.click()}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  pendingPortrait
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                }`}
              >
                <Camera className="h-3 w-3" />
                {pendingPortrait ? 'Change Portrait' : '+ Portrait'}
              </button>
            </>
          ) : null}

          {draft.isExisting && (
            <button
              type="button"
              onClick={() => setShowRenameBox((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                showRenameBox || draft.renameTo?.trim()
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <Tag className="h-3 w-3" />
              Update Name
            </button>
          )}

          {draft.isExisting && existingActiveLinks.length > 0 && (
            <button
              type="button"
              onClick={() => setShowActiveLinks((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                showActiveLinks || unlinks.length > 0
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              <Unlink className="h-3 w-3" />
              Active Links ({existingActiveLinks.length})
              {unlinks.length > 0 ? ` · ${unlinks.length} ending` : ''}
            </button>
          )}
        </div>
      </div>

      {/* 3. Pending Portrait Preview (for new entries) */}
      {!draft.isExisting && pendingPortrait && onSetPendingPortrait && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-2">
          <img
            src={pendingPortrait.previewUrl}
            alt={`Portrait preview for ${draft.name || 'new entry'}`}
            className="h-11 w-11 rounded-lg object-cover border border-[var(--border)] shrink-0"
          />
          <input
            type="text"
            value={pendingPortrait.caption}
            onChange={(e) =>
              onSetPendingPortrait({
                ...pendingPortrait,
                caption: e.target.value,
              })
            }
            placeholder="Portrait caption (optional, e.g., First appearance)..."
            aria-label={`Portrait caption for ${draft.name || 'new entry'}`}
            className="flex-1 min-w-[150px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            onClick={() => setCropModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Crop className="h-3 w-3" />
            {pendingPortrait.cropped ? 'Re-crop' : 'Crop'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (pendingPortrait.previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(pendingPortrait.previewUrl);
              }
              onSetPendingPortrait(null);
            }}
            aria-label="Remove pending portrait"
            className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <ImageCropModal
            open={cropModalOpen}
            title={`Crop Portrait · ${draft.name.trim() || kind.name}`}
            sourceUrl={pendingPortrait.previewUrl}
            originalBytes={pendingPortrait.file.size}
            initialAspect="1:1"
            maxPx={960}
            quality={0.86}
            confirmLabel="Apply Crop"
            onConfirm={(result) => {
              if (pendingPortrait.previewUrl.startsWith('blob:')) {
                URL.revokeObjectURL(pendingPortrait.previewUrl);
              }
              const nextPreview = URL.createObjectURL(result.blob);
              onSetPendingPortrait({
                ...pendingPortrait,
                previewUrl: nextPreview,
                cropped: result,
              });
            }}
            onClose={() => setCropModalOpen(false)}
          />
        </div>
      )}

      {/* 4. Update Name (Rename existing entry in Batch) */}
      {draft.isExisting && (showRenameBox || Boolean(draft.renameTo?.trim())) && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-2">
          <span className="text-[11px] font-semibold text-[var(--muted)] shrink-0">
            Rename to:
          </span>
          <input
            type="text"
            value={draft.renameTo ?? ''}
            onChange={(e) =>
              onUpdateDraft((d) => ({
                ...d,
                renameTo: e.target.value,
              }))
            }
            placeholder={`New canonical name for ${draft.name}...`}
            aria-label={`New name for ${draft.name}`}
            className="flex-1 min-w-[160px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted)] cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={draft.renameKeepAlias !== false}
              onChange={(e) =>
                onUpdateDraft((d) => ({
                  ...d,
                  renameKeepAlias: e.target.checked,
                }))
              }
              className="accent-[var(--accent)]"
            />
            Keep “{draft.name}” as alias
          </label>
          <button
            type="button"
            onClick={() => {
              onUpdateDraft((d) => ({ ...d, renameTo: '' }));
              setShowRenameBox(false);
            }}
            aria-label="Cancel rename"
            className="p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 5. Active Links (Unlink or Switch right from Batch for existing entries) */}
      {draft.isExisting && showActiveLinks && existingActiveLinks.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 p-2">
          <div className="text-[11px] font-semibold text-[var(--muted)]">
            Active links at {story.vocabulary.unitShort} {chapter}
          </div>
          <div className="flex flex-col gap-1">
            {existingActiveLinks.map((al) => {
              const markedEnd = unlinks.some(
                (u) => u.relationTypeId === al.rel.id && u.targetEntryId === al.other.id,
              );
              const relLabel =
                al.direction === 'out'
                  ? al.rel.phrases[0] || al.rel.name
                  : al.rel.reverseName || al.rel.name;
              return (
                <div
                  key={`${al.rel.id}_${al.other.id}_${al.direction}`}
                  className="flex flex-wrap items-center justify-between gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: al.rel.color }}
                    />
                    <span className="text-[var(--muted)] shrink-0">{relLabel}</span>
                    <span
                      className={`font-medium truncate ${
                        markedEnd ? 'line-through text-[var(--muted)]' : 'text-[var(--text)]'
                      }`}
                    >
                      {al.other.name}
                    </span>
                    {al.link.role && (
                      <span className="text-[10px] text-[var(--muted)] shrink-0">
                        ({al.link.role})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleSwitchActiveLink(al.rel.id, al.other.id, al.other.name)
                      }
                      title="End this link and add a replacement connection"
                      className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                    >
                      <ArrowLeftRight className="h-2.5 w-2.5" />
                      Switch
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleActiveUnlink(al.rel.id, al.other.id, al.other.name)
                      }
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                        markedEnd
                          ? 'border-rose-500/60 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-rose-500/60 hover:text-rose-600'
                      }`}
                    >
                      <Unlink className="h-2.5 w-2.5" />
                      {markedEnd ? 'Undo End' : 'End'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Inline Per-Row Connections (synced with batchLinks) */}
      {rowLinks.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--muted)]">
              Connections for {draft.name.trim() || `this ${kind.name}`} ({rowLinks.length})
            </span>
            {validSourceRels.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onAddRowLink({
                    fromRef: rowFromRef,
                    relationTypeId: validSourceRels[0].id,
                    toRef: '',
                    role: '',
                    mode: 'link',
                  })
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add another
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            {rowLinks.map((lk) => {
              const selectedRel = relsById.get(lk.relationTypeId);
              const allowedTargets = selectedRel?.allowedTargetKindIds ?? [];
              const namedDrafts = batchDrafts.filter((d) => d.name.trim());
              const validBatchTargets = namedDrafts.filter(
                (d) =>
                  `tmp:${d.tempId}` !== lk.fromRef &&
                  (allowedTargets.length === 0 || allowedTargets.includes(d.kindId)),
              );
              const validExistingTargets = visibleSnapshots.filter(
                (s) =>
                  (!draft.existingEntryId || s.entry.id !== draft.existingEntryId) &&
                  (allowedTargets.length === 0 || allowedTargets.includes(s.entry.kindId)),
              );
              const toKindId = onResolveTargetKindId(lk.toRef);
              const toKind = toKindId ? kindsById.get(toKindId) : undefined;
              const rolePresets = Array.from(
                new Set([...(selectedRel?.rolePresets ?? []), ...(toKind?.roleOptions ?? [])]),
              );
              const isUnlink = lk.mode === 'unlink';

              return (
                <div
                  key={lk.id}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/50 p-2 flex flex-col gap-1.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr_0.9fr_auto] gap-1.5 items-center">
                    {/* Link / Unlink Mode Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLink(lk.id, (item) => ({
                          ...item,
                          mode: item.mode === 'unlink' ? 'link' : 'unlink',
                        }))
                      }
                      title={
                        isUnlink
                          ? 'Ending link (click to switch to Link)'
                          : 'Adding link (click to switch to End/Unlink)'
                      }
                      className={`rounded-md border px-2 py-1 text-[10px] font-semibold uppercase tracking-wide cursor-pointer ${
                        isUnlink
                          ? 'border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                      }`}
                    >
                      {isUnlink ? 'End' : 'Link'}
                    </button>

                    {/* Relation */}
                    <SearchableOptionSelect
                      value={lk.relationTypeId}
                      onChange={(nextRelId) => {
                        if (!nextRelId) return;
                        onUpdateLink(lk.id, (item) => ({
                          ...item,
                          relationTypeId: nextRelId,
                          toRef: '',
                        }));
                      }}
                      placeholder="Relation..."
                      searchPlaceholder="Search relations..."
                      ariaLabel="Row connection relation"
                      options={validSourceRels.map((r) => ({
                        value: r.id,
                        label: r.phrases[0] || r.name,
                        sublabel: r.directed ? `→ ${r.reverseName}` : '↔ mutual',
                        color: r.color,
                      }))}
                    />

                    {/* Target */}
                    <SearchableOptionSelect
                      value={lk.toRef}
                      onChange={(nextTo) =>
                        onUpdateLink(lk.id, (item) => ({ ...item, toRef: nextTo }))
                      }
                      placeholder="— Target —"
                      searchPlaceholder="Search batch or existing..."
                      ariaLabel="Row connection target"
                      options={[
                        ...validBatchTargets.map((d) => {
                          const dk = kindsById.get(d.kindId);
                          return {
                            value: `tmp:${d.tempId}`,
                            label: d.name.trim(),
                            sublabel: d.isExisting ? 'Batch' : `New · ${dk?.name ?? ''}`,
                            group: 'In this batch',
                            color: dk?.color,
                            sigil: dk?.sigil,
                          };
                        }),
                        ...validExistingTargets.map((s) => ({
                          value: `ent:${s.entry.id}`,
                          label: s.entry.name,
                          sublabel: s.kind.name,
                          group: 'Existing entries',
                          color: s.kind.color,
                          sigil: s.kind.sigil,
                          keywords: s.aliases.map((a) => a.name),
                        })),
                      ]}
                    />

                    {/* Role */}
                    {!isUnlink ? (
                      <input
                        type="text"
                        value={lk.role}
                        onChange={(e) =>
                          onUpdateLink(lk.id, (item) => ({ ...item, role: e.target.value }))
                        }
                        placeholder={`${selectedRel?.roleLabel || 'Role'} (opt)`}
                        aria-label="Row connection role"
                        className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                    ) : (
                      <span className="text-[11px] text-[var(--muted)] px-1">Ends active link</span>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveLink(lk.id)}
                      aria-label="Remove row connection"
                      className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer justify-self-end"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {!isUnlink && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={lk.note ?? ''}
                        onChange={(e) =>
                          onUpdateLink(lk.id, (item) => ({ ...item, note: e.target.value }))
                        }
                        placeholder="Context note (optional)..."
                        aria-label="Row connection note"
                        className="flex-1 min-w-[140px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
                      />
                      {story.features.theories && (
                        <label className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)] cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={Boolean(lk.suspected)}
                            onChange={(e) =>
                              onUpdateLink(lk.id, (item) => ({
                                ...item,
                                suspected: e.target.checked,
                              }))
                            }
                            className="accent-[var(--accent)]"
                          />
                          Theory
                        </label>
                      )}
                    </div>
                  )}

                  {!isUnlink && rolePresets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-[var(--muted)]">
                        {selectedRel?.roleLabel || 'Role'}:
                      </span>
                      {rolePresets.slice(0, 8).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            onUpdateLink(lk.id, (item) => ({
                              ...item,
                              role: item.role === preset ? '' : preset,
                            }))
                          }
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                            lk.role === preset
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 7. Quotes */}
      {quotes.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-2">
          <div className="text-[11px] font-semibold text-[var(--muted)]">Quotes</div>
          {quotes.map((q, qIdx) => (
            <div key={qIdx} className="flex items-center gap-1.5">
              <MessageSquareQuote className="h-3.5 w-3.5 text-[var(--muted)] shrink-0" />
              <input
                type="text"
                value={q}
                onChange={(e) =>
                  onUpdateDraft((d) => {
                    const next = [...(d.quotes ?? [])];
                    next[qIdx] = e.target.value;
                    return { ...d, quotes: next };
                  })
                }
                placeholder="Memorable line or dialogue..."
                aria-label={`Quote ${qIdx + 1} for ${draft.name || 'batch entry'}`}
                className="flex-1 min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateDraft((d) => ({
                    ...d,
                    quotes: (d.quotes ?? []).filter((_, idx) => idx !== qIdx),
                  }))
                }
                aria-label={`Remove quote ${qIdx + 1}`}
                className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 8. Notes */}
      {notes.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-[var(--border)] pt-2">
          <div className="text-[11px] font-semibold text-[var(--muted)]">Notes</div>
          {notes.map((n, nIdx) => (
            <div key={nIdx} className="flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[var(--muted)] shrink-0" />
              <input
                type="text"
                value={n}
                onChange={(e) =>
                  onUpdateDraft((d) => {
                    const next = [...(d.notes ?? [])];
                    next[nIdx] = e.target.value;
                    return { ...d, notes: next };
                  })
                }
                placeholder="Observation, detail, or lore note..."
                aria-label={`Note ${nIdx + 1} for ${draft.name || 'batch entry'}`}
                className="flex-1 min-w-0 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateDraft((d) => ({
                    ...d,
                    notes: (d.notes ?? []).filter((_, idx) => idx !== nIdx),
                  }))
                }
                aria-label={`Remove note ${nIdx + 1}`}
                className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
