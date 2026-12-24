import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Code2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { Entry, EntrySnapshot, Kind, RelationType, Story, UnitNumber } from '../types/chronicle';
import { createId, formatUnitLabel, normalizeName } from '../engine/normalize';
import {
  buildMultiPickFormulas,
  extractTemplateVariables,
  PRESET_COLORS,
  renderFormulaTemplate,
  type CapturePreset,
  type CapturePresetMode,
  type MultiPickAction,
  type PresetConnectionDraft,
} from '../utils/capturePresets';
import { KindFieldsEditor } from './KindFieldsEditor';
import { KindIcon } from './KindIcon';
import { DuplicateNameHint, SearchableOptionSelect } from './SearchablePickers';
import { SearchInput } from './UiPrimitives';
import { getLocationKindIds } from '../utils/kindCapabilities';

interface PresetEditorProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  visibleSnapshots: EntrySnapshot[];
  kindsById: Map<string, Kind>;
  relsById: Map<string, RelationType>;
  initialPreset: CapturePreset | null;
  onSave: (preset: CapturePreset) => void;
  onDelete?: (presetId: string) => void;
  onCancel: () => void;
}

export function CapturePresetEditor({
  story,
  kinds,
  relationTypes,
  visibleSnapshots,
  kindsById,
  relsById,
  initialPreset,
  onSave,
  onDelete,
  onCancel,
}: PresetEditorProps) {
  const defaultKindId = kinds.find((k) => !k.isTimeline)?.id ?? kinds[0]?.id ?? '';
  const activeRels = useMemo(
    () => relationTypes.filter((r) => !r.archived),
    [relationTypes],
  );

  const [name, setName] = useState(initialPreset?.name ?? '');
  const [description, setDescription] = useState(initialPreset?.description ?? '');
  const [color, setColor] = useState(initialPreset?.color ?? PRESET_COLORS[0]);
  const [mode, setMode] = useState<CapturePresetMode>(initialPreset?.mode ?? 'new_entry');

  // New Entry preset fields
  const [kindId, setKindId] = useState(initialPreset?.kindId ?? defaultKindId);
  const [defaultDescription, setDefaultDescription] = useState(
    initialPreset?.defaultDescription ?? '',
  );
  const [defaultAliases, setDefaultAliases] = useState(initialPreset?.defaultAliases ?? '');
  const [defaultFields, setDefaultFields] = useState<Record<string, string>>(
    initialPreset?.defaultFields ?? {},
  );
  const [defaultFieldRefs, setDefaultFieldRefs] = useState<Record<string, string>>({});
  const [defaultConns, setDefaultConns] = useState<PresetConnectionDraft[]>(
    initialPreset?.defaultConnections ?? [],
  );
  const [suspected, setSuspected] = useState(Boolean(initialPreset?.suspected));

  // Multi-pick preset fields
  const [filterKindId, setFilterKindId] = useState(initialPreset?.filterKindId ?? '');
  const [multiAction, setMultiAction] = useState<MultiPickAction>(
    initialPreset?.multiAction ?? 'present',
  );
  const [relationTypeId, setRelationTypeId] = useState(
    initialPreset?.relationTypeId ?? activeRels[0]?.id ?? '',
  );
  const [targetEntryId, setTargetEntryId] = useState(initialPreset?.targetEntryId ?? '');
  const [defaultRole, setDefaultRole] = useState(initialPreset?.defaultRole ?? '');

  // Formula template preset fields
  const [formulaTemplate, setFormulaTemplate] = useState(
    initialPreset?.formulaTemplate ?? '',
  );

  const selectedKind = kindsById.get(kindId) ?? kinds[0];
  const validNewEntryRels = useMemo(() => {
    if (!selectedKind) return activeRels;
    return activeRels.filter(
      (r) =>
        r.allowedSourceKindIds.length === 0 ||
        r.allowedSourceKindIds.includes(selectedKind.id),
    );
  }, [selectedKind, activeRels]);

  const multiPickRel = relsById.get(relationTypeId) ?? activeRels[0] ?? null;
  const multiPickTargetCandidates = useMemo(() => {
    return visibleSnapshots.filter(
      (s) =>
        !s.kind.isTimeline &&
        (!multiPickRel ||
          multiPickRel.allowedTargetKindIds.length === 0 ||
          multiPickRel.allowedTargetKindIds.includes(s.entry.kindId)),
    );
  }, [visibleSnapshots, multiPickRel]);

  const detectedVars = useMemo(
    () =>
      extractTemplateVariables(
        formulaTemplate,
        kinds.map((k) => k.sigil),
      ),
    [formulaTemplate, kinds],
  );

  const applyStarterBlueprint = (blueprint: 'roll_call' | 'new_member' | 'persona' | 'formula') => {
    const primaryKind = kinds.find((k) => !k.isTimeline && !k.isGroup) ?? kinds[0];
    const groupKind = kinds.find((k) => k.isGroup);
    const membershipRel =
      activeRels.find((r) => r.id === story.roleMap.membership) ??
      activeRels.find((r) =>
        groupKind ? r.allowedTargetKindIds.includes(groupKind.id) : false,
      ) ??
      activeRels[0];
    const identityRel =
      activeRels.find((r) => r.identity) ??
      activeRels.find((r) => /persona|identity|disguise|alter/i.test(r.name)) ??
      activeRels[0];

    if (blueprint === 'roll_call') {
      setName('Scene roll call');
      setDescription('Tap everyone present in this scene');
      setMode('multi_pick');
      setFilterKindId(primaryKind?.id ?? '');
      setMultiAction('present');
      setColor('#0D9488');
    } else if (blueprint === 'new_member') {
      setName(groupKind ? `New ${groupKind.name} member` : 'New connected entry');
      setDescription('Pre-filled entry with a ready-to-pick connection');
      setMode('new_entry');
      setKindId(primaryKind?.id ?? defaultKindId);
      setDefaultFields({});
      setDefaultConns(
        membershipRel
          ? [{ relationTypeId: membershipRel.id, targetEntryId: '', role: '' }]
          : [],
      );
      setColor('#4F46E5');
    } else if (blueprint === 'persona') {
      setName('New identity / persona');
      setDescription('Create a separate entry linked to an existing one');
      setMode('new_entry');
      setKindId(primaryKind?.id ?? defaultKindId);
      setDefaultFields({});
      setDefaultConns(
        identityRel
          ? [{ relationTypeId: identityRel.id, targetEntryId: '', role: '' }]
          : [],
      );
      setColor('#7C3AED');
    } else {
      const sampleRel = activeRels[0];
      const fromKind =
        (sampleRel?.allowedSourceKindIds?.[0]
          ? kindsById.get(sampleRel.allowedSourceKindIds[0])
          : undefined) ?? primaryKind;
      const toKind =
        (sampleRel?.allowedTargetKindIds?.[0]
          ? kindsById.get(sampleRel.allowedTargetKindIds[0])
          : undefined) ?? primaryKind;
      const fromSig = fromKind?.sigil ?? '@';
      const toSig = toKind?.sigil ?? fromSig;
      const relPhrase = sampleRel?.phrases[0] || sampleRel?.name || 'connected to';
      setName('Custom formula snippet');
      setDescription('Reusable multi-line formula with fill-in fields');
      setMode('formula');
      setFormulaTemplate(`NEW(${fromSig}{{Name}})\n${fromSig}{{Name}} ${relPhrase} ${toSig}{{Target}}`);
      setColor('#D97706');
    }
  };

  const canSave =
    name.trim().length > 0 &&
    (mode !== 'formula' || formulaTemplate.trim().length > 0);

  const handleSave = () => {
    if (!canSave) return;
    const preset: CapturePreset = {
      id: initialPreset?.id ?? createId('cpre'),
      name: name.trim(),
      description: description.trim() || undefined,
      color,
      mode,
      ...(mode === 'new_entry'
        ? {
            kindId,
            defaultDescription: defaultDescription.trim() || undefined,
            defaultAliases: defaultAliases.trim() || undefined,
            defaultFields,
            defaultConnections: defaultConns.filter((c) => Boolean(c.relationTypeId)),
            suspected,
          }
        : mode === 'multi_pick'
          ? {
              filterKindId: filterKindId || undefined,
              multiAction,
              relationTypeId:
                multiAction === 'link_to_target' ? relationTypeId || undefined : undefined,
              targetEntryId:
                multiAction === 'link_to_target' ? targetEntryId || undefined : undefined,
              defaultRole:
                multiAction === 'link_to_target' ? defaultRole.trim() || undefined : undefined,
            }
          : {
              formulaTemplate: formulaTemplate.trim(),
            }),
    };
    onSave(preset);
  };

  return (
    <div className="mt-3 rounded-xl border border-[var(--accent)]/60 bg-[var(--surface-2)] p-3.5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
          <BookmarkPlus className="h-3.5 w-3.5 text-[var(--accent)]" />
          {initialPreset ? `Edit Preset “${initialPreset.name}”` : 'Create Capture Preset'}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="rounded p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          aria-label="Close preset editor"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick starter blueprints when creating a brand-new preset */}
      {!initialPreset && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-[var(--muted)]">Start from:</span>
          <button
            type="button"
            onClick={() => applyStarterBlueprint('new_member')}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            New member
          </button>
          <button
            type="button"
            onClick={() => applyStarterBlueprint('persona')}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            New identity
          </button>
          <button
            type="button"
            onClick={() => applyStarterBlueprint('roll_call')}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            Scene roll call
          </button>
          <button
            type="button"
            onClick={() => applyStarterBlueprint('formula')}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
          >
            Formula snippet
          </button>
        </div>
      )}

      {/* Name, Description & Color */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Preset name (e.g. Scene cast, New Knight)..."
          aria-label="Preset name"
          autoFocus
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short note (optional)..."
          aria-label="Preset note"
          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
        />
      </div>

      {/* Mode Switcher + Color Dots */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
          {(
            [
              ['new_entry', 'New Entry', Plus],
              ['multi_pick', 'Multi-Entry', Users],
              ['formula', 'Formula', Code2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors ${
                mode === id
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Preset color">
          {PRESET_COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setColor(swatch)}
              aria-label={`Color ${swatch}`}
              className={`h-4 w-4 rounded-full cursor-pointer transition-transform ${
                color === swatch ? 'ring-2 ring-offset-1 ring-[var(--text)] scale-110' : 'opacity-75 hover:opacity-100'
              }`}
              style={{ backgroundColor: swatch }}
            />
          ))}
        </div>
      </div>

      {/* MODE 1: New Entry Blueprint */}
      {mode === 'new_entry' && selectedKind && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex flex-wrap gap-1.5">
            {kinds.map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => {
                  setKindId(k.id);
                  setDefaultFields({});
                  setDefaultFieldRefs({});
                  setDefaultConns([]);
                }}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium cursor-pointer ${
                  kindId === k.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)]'
                }`}
              >
                <KindIcon name={k.icon} className="h-3.5 w-3.5" />
                {k.name}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={defaultAliases}
              onChange={(e) => setDefaultAliases(e.target.value)}
              placeholder="Default aliases / tags (optional)"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={defaultDescription}
              onChange={(e) => setDefaultDescription(e.target.value)}
              placeholder="Default description prefix (optional)"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          {selectedKind.fields.some((f) => !f.archived) && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 p-2.5">
              <div className="text-[11px] font-semibold text-[var(--muted)] mb-1.5">
                Pre-filled {selectedKind.name} fields (optional)
              </div>
              <KindFieldsEditor
                kind={selectedKind}
                values={defaultFields}
                entryRefs={defaultFieldRefs}
                kindsById={kindsById}
                visibleSnapshots={visibleSnapshots}
                compact
                onChangeValue={(fid, val) =>
                  setDefaultFields((prev) => ({ ...prev, [fid]: val }))
                }
                onChangeEntryRef={(fid, tok) =>
                  setDefaultFieldRefs((prev) => ({ ...prev, [fid]: tok }))
                }
              />
            </div>
          )}

          {/* Default Connections */}
          {validNewEntryRels.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[var(--muted)]">
                  Default connections (leave target blank to pick when running)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDefaultConns((prev) => [
                      ...prev,
                      {
                        relationTypeId: validNewEntryRels[0].id,
                        targetEntryId: '',
                        role: '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Add link
                </button>
              </div>
              {defaultConns.map((conn, idx) => {
                const rel = relsById.get(conn.relationTypeId);
                const validTargets = visibleSnapshots.filter(
                  (s) =>
                    !rel ||
                    rel.allowedTargetKindIds.length === 0 ||
                    rel.allowedTargetKindIds.includes(s.entry.kindId),
                );
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-1.5 items-center"
                  >
                    <SearchableOptionSelect
                      value={conn.relationTypeId}
                      onChange={(nextRelId) =>
                        nextRelId &&
                        setDefaultConns((prev) =>
                          prev.map((c, i) =>
                            i === idx
                              ? { ...c, relationTypeId: nextRelId, targetEntryId: '' }
                              : c,
                          ),
                        )
                      }
                      allowClear={false}
                      placeholder="Relation…"
                      searchPlaceholder="Search relations…"
                      ariaLabel="Preset connection relation"
                      options={validNewEntryRels.map((r) => ({
                        value: r.id,
                        label: r.phrases[0] || r.name,
                        sublabel: r.name,
                        color: r.color,
                        keywords: r.phrases,
                      }))}
                    />
                    <SearchableOptionSelect
                      value={conn.targetEntryId}
                      onChange={(nextVal) =>
                        setDefaultConns((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, targetEntryId: nextVal } : c)),
                        )
                      }
                      placeholder="Ask when running"
                      searchPlaceholder="Search target..."
                      ariaLabel="Preset connection target"
                      options={validTargets.map((s) => ({
                        value: s.entry.id,
                        label: s.entry.name,
                        sublabel: s.kind.name,
                        color: s.kind.color,
                        sigil: s.kind.sigil,
                        keywords: s.aliases.map((a) => a.name),
                      }))}
                    />
                    <input
                      type="text"
                      value={conn.role}
                      onChange={(e) =>
                        setDefaultConns((prev) =>
                          prev.map((c, i) =>
                            i === idx ? { ...c, role: e.target.value } : c,
                          ),
                        )
                      }
                      placeholder={`${rel?.roleLabel || 'Role / Level'} (opt)`}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDefaultConns((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove preset link"
                      className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {story.features.theories && (
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={suspected}
                onChange={(e) => setSuspected(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Mark as theory (maybe) by default
            </label>
          )}
        </div>
      )}

      {/* MODE 2: Multi-Entry Action */}
      {mode === 'multi_pick' && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[var(--muted)]">
                What should happen to picked entries?
              </label>
              <select
                value={multiAction}
                onChange={(e) => setMultiAction(e.target.value as MultiPickAction)}
                aria-label="Multi-entry preset action"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
              >
                <option value="present">Log present in chapter</option>
                <option value="link_to_target">Link all to a target entry</option>
                <option value="event">Create an Event with them</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-[var(--muted)]">
                Filter picker by Kind
              </label>
              <SearchableOptionSelect
                value={filterKindId}
                onChange={setFilterKindId}
                placeholder="All kinds"
                searchPlaceholder="Search kinds…"
                ariaLabel="Filter entries by kind"
                options={kinds
                  .filter((k) => !k.isTimeline)
                  .map((k) => ({
                    value: k.id,
                    label: k.plural,
                    sigil: k.sigil,
                    color: k.color,
                  }))}
              />
            </div>
          </div>

          {multiAction === 'link_to_target' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <SearchableOptionSelect
                value={relationTypeId}
                onChange={(nextRelId) => {
                  if (!nextRelId) return;
                  setRelationTypeId(nextRelId);
                  setTargetEntryId('');
                }}
                allowClear={false}
                placeholder="Choose relation…"
                searchPlaceholder="Search relations…"
                ariaLabel="Link relation"
                options={activeRels.map((r) => ({
                  value: r.id,
                  label: r.phrases[0] || r.name,
                  sublabel: r.name,
                  color: r.color,
                  keywords: r.phrases,
                }))}
              />
              <SearchableOptionSelect
                value={targetEntryId}
                onChange={setTargetEntryId}
                placeholder="Pick target at runtime"
                searchPlaceholder="Search target..."
                ariaLabel="Default target entry"
                options={multiPickTargetCandidates.map((s) => ({
                  value: s.entry.id,
                  label: s.entry.name,
                  sublabel: s.kind.name,
                  color: s.kind.color,
                  sigil: s.kind.sigil,
                  keywords: s.aliases.map((a) => a.name),
                }))}
              />
              <input
                type="text"
                value={defaultRole}
                onChange={(e) => setDefaultRole(e.target.value)}
                placeholder={`${multiPickRel?.roleLabel || 'Role'} (opt)`}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-xs text-[var(--text)] outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* MODE 3: Formula Template */}
      {mode === 'formula' && (
        <div className="flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
          <div className="text-[11px] text-[var(--muted)]">
            Use <code className="font-mono text-[var(--text)]">{'{{Placeholder}}'}</code> for fields you want to fill each time. Prefix with a kind sigil (like{' '}
            <code className="font-mono text-[var(--text)]">{'@{{Name}}'}</code>) to get instant entry suggestions.
          </div>
          <textarea
            value={formulaTemplate}
            onChange={(e) => setFormulaTemplate(e.target.value)}
            rows={3}
            placeholder={'NEW(@{{Name}})\n@{{Name}} walks ^{{Pathway}} as "{{Level}}"'}
            aria-label="Formula template"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5 font-mono-code text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
          />
          {detectedVars.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[var(--muted)]">Fields:</span>
              {detectedVars.map((v) => (
                <span
                  key={v.key}
                  className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[var(--text)]"
                >
                  {v.sigilHint ? `${v.sigilHint}{{${v.key}}}` : `{{${v.key}}}`}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 pt-1">
        {initialPreset && onDelete ? (
          <button
            type="button"
            onClick={() => onDelete(initialPreset.id)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--danger)]/40 px-2.5 py-1 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger)]/10 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={handleSave}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            {initialPreset ? 'Update Preset' : 'Save Preset'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PresetRunnerProps {
  preset: CapturePreset;
  story: Story;
  chapter: UnitNumber;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  entriesById: Map<string, Entry>;
  kindsById: Map<string, Kind>;
  relsById: Map<string, RelationType>;
  visibleSnapshots: EntrySnapshot[];
  subjectEntry: Entry | null;
  onStageItems: (items: Array<{ formula: string; summary: string; suspected?: boolean }>) => void;
  onEditPreset: (preset: CapturePreset) => void;
  onDeletePreset: (presetId: string) => void;
  onClose: () => void;
}

export function CapturePresetRunner({
  preset,
  story,
  chapter,
  kinds,
  relationTypes,
  entries,
  entriesById,
  kindsById,
  relsById,
  visibleSnapshots,
  subjectEntry,
  onStageItems,
  onEditPreset,
  onDeletePreset,
  onClose,
}: PresetRunnerProps) {
  // Multi-pick runtime state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [filterQuery, setFilterQuery] = useState('');
  const [runtimeTargetId, setRuntimeTargetId] = useState(preset.targetEntryId ?? '');
  const [runtimeRole, setRuntimeRole] = useState(preset.defaultRole ?? '');
  const [eventTitle, setEventTitle] = useState('');
  const [eventTimeLabel, setEventTimeLabel] = useState('');
  const [eventPlaceId, setEventPlaceId] = useState('');

  // Formula runtime state
  const knownSigils = useMemo(() => kinds.map((k) => k.sigil).filter(Boolean), [kinds]);
  const templateVars = useMemo(
    () =>
      preset.mode === 'formula'
        ? extractTemplateVariables(preset.formulaTemplate ?? '', knownSigils)
        : [],
    [preset.mode, preset.formulaTemplate, knownSigils],
  );
  const [varValues, setVarValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    if (subjectEntry) {
      init.Subject = subjectEntry.name;
      init.subject = subjectEntry.name;
    }
    return init;
  });

  const timelineKind = useMemo(() => kinds.find((k) => k.isTimeline) ?? null, [kinds]);
  const presetRel = preset.relationTypeId ? relsById.get(preset.relationTypeId) ?? null : null;

  const [showAllPickable, setShowAllPickable] = useState(false);

  const allPickableSnapshots = useMemo(() => {
    const q = normalizeName(filterQuery);
    return visibleSnapshots
      .filter((s) => !s.kind.isTimeline)
      .filter((s) => !preset.filterKindId || s.entry.kindId === preset.filterKindId)
      .filter(
        (s) =>
          !q ||
          normalizeName(s.entry.name).includes(q) ||
          s.aliases.some((a) => normalizeName(a.name).includes(q)),
      );
  }, [visibleSnapshots, preset.filterKindId, filterQuery]);

  const pickableSnapshots = useMemo(
    () => (showAllPickable ? allPickableSnapshots : allPickableSnapshots.slice(0, 36)),
    [allPickableSnapshots, showAllPickable],
  );

  const targetCandidates = useMemo(() => {
    return visibleSnapshots.filter(
      (s) =>
        !s.kind.isTimeline &&
        (!presetRel ||
          presetRel.allowedTargetKindIds.length === 0 ||
          presetRel.allowedTargetKindIds.includes(s.entry.kindId)),
    );
  }, [visibleSnapshots, presetRel]);

  const renderedFormula = useMemo(() => {
    if (preset.mode !== 'formula') return '';
    return renderFormulaTemplate(preset.formulaTemplate ?? '', varValues, knownSigils);
  }, [preset.mode, preset.formulaTemplate, varValues, knownSigils]);

  const unresolvedVarCount = useMemo(
    () =>
      templateVars.filter((v) => !(varValues[v.key] ?? '').trim()).length,
    [templateVars, varValues],
  );

  const handleRunMultiPick = () => {
    const pickedEntries = [...selectedIds]
      .map((id) => entriesById.get(id))
      .filter((e): e is Entry => Boolean(e));
    const items = buildMultiPickFormulas({
      action: preset.multiAction ?? 'present',
      selectedEntries: pickedEntries,
      kindsById,
      relation: presetRel ?? relationTypes.find((r) => !r.archived) ?? null,
      targetEntry: runtimeTargetId ? entriesById.get(runtimeTargetId) ?? null : null,
      role: runtimeRole,
      eventTitle,
      eventTimeLabel,
      eventPlaceEntry: eventPlaceId ? entriesById.get(eventPlaceId) ?? null : null,
      timelineKind,
    });
    if (items.length === 0) return;
    onStageItems(items);
    setSelectedIds(new Set());
    setEventTitle('');
    onClose();
  };

  const handleRunFormula = () => {
    const lines = renderedFormula
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    onStageItems(
      lines.map((line) => ({
        formula: line,
        summary: `${preset.name}: ${line}`,
      })),
    );
    onClose();
  };

  const canRunMultiPick =
    selectedIds.size > 0 &&
    (preset.multiAction === 'present' ||
      (preset.multiAction === 'link_to_target' && Boolean(runtimeTargetId)) ||
      (preset.multiAction === 'event' && eventTitle.trim().length > 0));

  return (
    <div className="mt-3 rounded-xl border border-[var(--accent)]/60 bg-[var(--surface-2)] p-3.5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: preset.color }}
          />
          <span className="truncate text-xs font-semibold text-[var(--text)]">
            {preset.name} ({formatUnitLabel(story.vocabulary.unitShort, chapter)})
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onEditPreset(preset)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label={`Edit preset ${preset.name}`}
          >
            <Pencil className="h-3 w-3" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDeletePreset(preset.id)}
            className="rounded-md p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
            aria-label={`Delete preset ${preset.name}`}
            title="Delete preset"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            aria-label="Close preset runner"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {preset.description && (
        <p className="text-[11px] text-[var(--muted)]">{preset.description}</p>
      )}

      {/* MULTI-PICK RUNNER */}
      {preset.mode === 'multi_pick' && (
        <div className="flex flex-col gap-2.5">
          {preset.multiAction === 'link_to_target' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SearchableOptionSelect
                value={runtimeTargetId}
                onChange={setRuntimeTargetId}
                placeholder={`— Choose ${presetRel?.phrases[0] || 'target'} —`}
                searchPlaceholder="Search target..."
                ariaLabel="Choose target entry"
                options={targetCandidates.map((s) => ({
                  value: s.entry.id,
                  label: s.entry.name,
                  sublabel: s.kind.name,
                  color: s.kind.color,
                  sigil: s.kind.sigil,
                  keywords: s.aliases.map((a) => a.name),
                }))}
              />
              <input
                type="text"
                value={runtimeRole}
                onChange={(e) => setRuntimeRole(e.target.value)}
                placeholder={`${presetRel?.roleLabel || 'Role / Level'} (optional)`}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          {preset.multiAction === 'event' && (
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Event title..."
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
                <SearchableOptionSelect
                  value={eventPlaceId}
                  onChange={setEventPlaceId}
                  placeholder="Location (optional)"
                  searchPlaceholder="Search location..."
                  ariaLabel="Event location"
                  options={(() => {
                    const locIds = getLocationKindIds(kinds, story, relationTypes);
                    return visibleSnapshots
                      .filter((s) => locIds.size === 0 || locIds.has(s.entry.kindId))
                      .map((s) => ({
                        value: s.entry.id,
                        label: s.entry.name,
                        sublabel: s.kind.name,
                        color: s.kind.color,
                        sigil: s.kind.sigil,
                        keywords: s.aliases.map((a) => a.name),
                      }));
                  })()}
                />
                <input
                  type="text"
                  value={eventTimeLabel}
                  onChange={(e) => setEventTimeLabel(e.target.value)}
                  placeholder="When (optional)"
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none"
                />
              </div>
              <DuplicateNameHint
                query={eventTitle}
                visibleSnapshots={visibleSnapshots}
                preferredKindId={timelineKind?.id}
              />
            </div>
          )}

          <SearchInput
            value={filterQuery}
            onChange={(val) => {
              setFilterQuery(val);
              setShowAllPickable(false);
            }}
            placeholder="Search entries to select…"
            ariaLabel="Search entries to select"
            size="sm"
            surface="surface"
            count={{ shown: allPickableSnapshots.length, total: visibleSnapshots.length }}
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto">
            {pickableSnapshots.map((s) => {
              const active = selectedIds.has(s.entry.id);
              return (
                <button
                  key={s.entry.id}
                  type="button"
                  onClick={() =>
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(s.entry.id)) next.delete(s.entry.id);
                      else next.add(s.entry.id);
                      return next;
                    })
                  }
                  className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: s.kind.color }}
                  />
                  <span className="truncate">{s.entry.name}</span>
                </button>
              );
            })}
          </div>
          {!showAllPickable && allPickableSnapshots.length > 36 && (
            <button
              type="button"
              onClick={() => setShowAllPickable(true)}
              className="self-start text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Show all {allPickableSnapshots.length} matching entries
            </button>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-[var(--muted)]">
              {selectedIds.size} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canRunMultiPick}
                onClick={handleRunMultiPick}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Stage ({selectedIds.size})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FORMULA TEMPLATE RUNNER */}
      {preset.mode === 'formula' && (
        <div className="flex flex-col gap-2.5">
          {templateVars.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {templateVars.map((v) => {
                const hintedKind = v.sigilHint
                  ? kinds.find((k) => k.sigil === v.sigilHint) ?? null
                  : null;
                const currentVal = varValues[v.key] ?? '';
                const quickSuggestions = hintedKind
                  ? visibleSnapshots
                      .filter((s) => s.entry.kindId === hintedKind.id)
                      .filter(
                        (s) =>
                          !currentVal.trim() ||
                          normalizeName(s.entry.name).includes(normalizeName(currentVal)),
                      )
                      .slice(0, 5)
                  : [];

                return (
                  <div key={v.key} className="flex flex-col gap-1">
                    <label className="text-[11px] font-semibold text-[var(--muted)]">
                      {v.key}
                      {hintedKind ? ` (${hintedKind.name})` : ''}
                    </label>
                    <input
                      type="text"
                      value={currentVal}
                      onChange={(e) =>
                        setVarValues((prev) => ({ ...prev, [v.key]: e.target.value }))
                      }
                      placeholder={
                        hintedKind ? `Type or pick ${hintedKind.name}...` : `Enter ${v.key}...`
                      }
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    />
                    {quickSuggestions.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {quickSuggestions.map((s) => (
                          <button
                            key={s.entry.id}
                            type="button"
                            onClick={() =>
                              setVarValues((prev) => ({ ...prev, [v.key]: s.entry.name }))
                            }
                            className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            {s.entry.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 font-mono-code text-xs text-[var(--text)] whitespace-pre-wrap">
            {renderedFormula}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--muted)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!renderedFormula.trim() || unresolvedVarCount > 0}
              onClick={handleRunFormula}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              Stage Formula
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
