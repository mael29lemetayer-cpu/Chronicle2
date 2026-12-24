import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Play,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CompiledStoryIndex,
  ConsoleMacro,
  Entry,
  Kind,
  MathEngineMemory,
  RelationType,
  Story,
} from '../types/chronicle';
import { getLocationKindIds } from '../utils/kindCapabilities';
import {
  buildConsoleWritingGuide,
  type ConsoleAssistContext,
  type ConsoleGuideItem,
} from '../utils/consoleAssist';
import { SearchableOptionSelect } from './SearchablePickers';
import { SearchInput } from './UiPrimitives';

interface ConsoleHelperProps {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  memory: MathEngineMemory;
  macros: ConsoleMacro[];
  onInsertPrompt: (text: string) => void;
  onRunPrompt: (text: string) => void;
  onClose?: () => void;
}

type BuilderMode =
  | 'connect'
  | 'set_field'
  | 'move_entry'
  | 'path'
  | 'compare'
  | 'diff'
  | 'bulk_move'
  | 'bulk_mark'
  | 'create'
  | 'alias';

const BUILDER_MODES: Array<{
  id: BuilderMode;
  label: string;
  group: 'Query' | 'Edit' | 'Bulk';
  hint: string;
}> = [
  { id: 'connect', label: 'Connect two entries', group: 'Edit', hint: 'Links A → B with any verb or relation' },
  { id: 'set_field', label: 'Update a field', group: 'Edit', hint: 'Changes any field value on an entry' },
  { id: 'move_entry', label: 'Move an entry', group: 'Edit', hint: 'Moves an entry to a place/setting' },
  { id: 'create', label: 'Create new entry', group: 'Edit', hint: 'Adds a new entry of any Kind' },
  { id: 'alias', label: 'Add alias / nickname', group: 'Edit', hint: 'Registers an alternate name' },
  { id: 'bulk_move', label: 'Move entire group', group: 'Bulk', hint: 'Moves all members of a group' },
  { id: 'bulk_mark', label: 'Mark entire group', group: 'Bulk', hint: 'Updates status for all group members' },
  { id: 'path', label: 'Shortest path', group: 'Query', hint: 'Finds link chain between A and B' },
  { id: 'compare', label: 'Compare two entries', group: 'Query', hint: 'Shows shared links & field diffs' },
  { id: 'diff', label: 'Compare chapters', group: 'Query', hint: 'Lists everything that changed between two chapters' },
];

/**
 * Interactive step-by-step Command Builder using the story's real entries,
 * kinds, fields, and relations so users never have to memorize syntax.
 */
export function ConsoleCommandBuilder({
  story,
  kinds,
  relationTypes,
  entries,
  index,
  onInsertPrompt,
  onRunPrompt,
  onClose,
}: ConsoleHelperProps) {
  const [mode, setMode] = useState<BuilderMode>('connect');
  const [entryAId, setEntryAId] = useState('');
  const [entryBId, setEntryBId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [relationId, setRelationId] = useState('');
  const [customVerb, setCustomVerb] = useState('');
  const [roleText, setRoleText] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [fieldValue, setFieldValue] = useState('');
  const [kindId, setKindId] = useState(kinds[0]?.id ?? '');
  const [newName, setNewName] = useState('');
  const [aliasText, setAliasText] = useState('');
  const [statusText, setStatusText] = useState('');
  const [diffFrom, setDiffFrom] = useState('1');
  const [diffTo, setDiffTo] = useState(
    String(Math.max(index.maxChapter, story.readingChapter, 1)),
  );
  const [chapterOverride, setChapterOverride] = useState('');

  const activeEntries = useMemo(
    () => entries.filter((e) => e.deletedAt === null),
    [entries],
  );
  const kindsById = useMemo(() => new Map(kinds.map((k) => [k.id, k])), [kinds]);
  const entriesById = useMemo(
    () => new Map(activeEntries.map((e) => [e.id, e])),
    [activeEntries],
  );
  const activeRelations = useMemo(
    () => relationTypes.filter((r) => !r.archived),
    [relationTypes],
  );
  const locKindIds = useMemo(
    () => getLocationKindIds(kinds, story, relationTypes),
    [kinds, story, relationTypes],
  );
  const groupKindIds = useMemo(
    () => new Set(kinds.filter((k) => k.isGroup).map((k) => k.id)),
    [kinds],
  );

  const entryOptions = useMemo(
    () =>
      activeEntries.map((e) => {
        const k = kindsById.get(e.kindId);
        return {
          value: e.id,
          label: e.name,
          sublabel: k?.name,
          sigil: k?.sigil,
          color: k?.color,
        };
      }),
    [activeEntries, kindsById],
  );

  const groupOptions = useMemo(() => {
    const groups = activeEntries.filter((e) => groupKindIds.has(e.kindId));
    return (groups.length > 0 ? groups : activeEntries).map((e) => {
      const k = kindsById.get(e.kindId);
      return {
        value: e.id,
        label: e.name,
        sublabel: k?.name,
        sigil: k?.sigil,
        color: k?.color,
      };
    });
  }, [activeEntries, groupKindIds, kindsById]);

  const placeOptions = useMemo(() => {
    const places = activeEntries.filter((e) => locKindIds.has(e.kindId));
    return (places.length > 0 ? places : activeEntries).map((e) => {
      const k = kindsById.get(e.kindId);
      return {
        value: e.id,
        label: e.name,
        sublabel: k?.name,
        sigil: k?.sigil,
        color: k?.color,
      };
    });
  }, [activeEntries, locKindIds, kindsById]);

  const relationOptions = useMemo(
    () =>
      activeRelations.map((r) => ({
        value: r.id,
        label: r.phrases[0] || r.name,
        sublabel: r.name !== (r.phrases[0] || r.name) ? r.name : r.directed ? 'directed' : 'mutual',
        color: r.color,
      })),
    [activeRelations],
  );

  const kindOptions = useMemo(
    () =>
      kinds.map((k) => ({
        value: k.id,
        label: k.name,
        sigil: k.sigil,
        color: k.color,
      })),
    [kinds],
  );

  const selectedEntryA = entryAId ? entriesById.get(entryAId) : undefined;
  const selectedEntryAKind = selectedEntryA ? kindsById.get(selectedEntryA.kindId) : undefined;
  const availableFields = useMemo(
    () => (selectedEntryAKind?.fields ?? []).filter((f) => !f.archived),
    [selectedEntryAKind],
  );
  const selectedField = availableFields.find((f) => f.id === fieldId) ?? availableFields[0];

  const unitShort = story.vocabulary.unitShort.toLowerCase();
  const chapterSuffix = chapterOverride.trim()
    ? ` at ${unitShort} ${chapterOverride.trim()}`
    : '';

  const previewCommand = useMemo(() => {
    const aName = entryAId ? entriesById.get(entryAId)?.name ?? '' : '';
    const bName = entryBId ? entriesById.get(entryBId)?.name ?? '' : '';
    const gName = groupId ? entriesById.get(groupId)?.name ?? '' : '';
    const pName = placeId ? entriesById.get(placeId)?.name ?? '' : '';

    switch (mode) {
      case 'connect': {
        const rel = activeRelations.find((r) => r.id === relationId);
        const verb = customVerb.trim() || rel?.phrases[0] || rel?.name || '';
        if (!aName || !verb || !bName) return '';
        const rolePart = roleText.trim() ? ` as ${roleText.trim()}` : '';
        return `${aName} ${verb} ${bName}${rolePart}${chapterSuffix}`;
      }
      case 'set_field': {
        const fLabel = selectedField?.label ?? '';
        if (!aName || !fLabel || !fieldValue.trim()) return '';
        return `set ${aName} ${fLabel} to ${fieldValue.trim()}${chapterSuffix}`;
      }
      case 'move_entry': {
        if (!aName || !pName) return '';
        return `move ${aName} to ${pName}${chapterSuffix}`;
      }
      case 'create': {
        const k = kindsById.get(kindId);
        if (!k || !newName.trim()) return '';
        return `create ${k.name} ${newName.trim()}${chapterSuffix}`;
      }
      case 'alias': {
        if (!aName || !aliasText.trim()) return '';
        return `alias ${aName} as ${aliasText.trim()}`;
      }
      case 'bulk_move': {
        if (!gName || !pName) return '';
        return `move everyone in ${gName} to ${pName}${chapterSuffix}`;
      }
      case 'bulk_mark': {
        if (!gName || !statusText.trim()) return '';
        return `mark everyone in ${gName} as ${statusText.trim()}${chapterSuffix}`;
      }
      case 'path': {
        if (!aName || !bName) return '';
        return `path between ${aName} and ${bName}${chapterSuffix}`;
      }
      case 'compare': {
        if (!aName || !bName) return '';
        return `compare ${aName} and ${bName}${chapterSuffix}`;
      }
      case 'diff': {
        if (!diffFrom.trim() || !diffTo.trim()) return '';
        return `diff ${unitShort} ${diffFrom.trim()} to ${diffTo.trim()}`;
      }
    }
  }, [
    mode,
    entryAId,
    entryBId,
    groupId,
    placeId,
    relationId,
    customVerb,
    roleText,
    selectedField,
    fieldValue,
    kindId,
    newName,
    aliasText,
    statusText,
    diffFrom,
    diffTo,
    chapterSuffix,
    unitShort,
    entriesById,
    activeRelations,
    kindsById,
  ]);

  const activeModeMeta = BUILDER_MODES.find((m) => m.id === mode)!;

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 space-y-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wand2 className="h-4 w-4 text-[var(--accent)]" />
          <div>
            <div className="font-semibold text-[var(--text)]">Guided Command Builder</div>
            <div className="text-[11px] text-[var(--muted)]">
              Pick what you want to do — Console writes the exact syntax for you.
            </div>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command builder"
            className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Mode Picker */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-end">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-[var(--muted)]">Action</label>
          <SearchableOptionSelect
            value={mode}
            onChange={(val) => val && setMode(val as BuilderMode)}
            options={BUILDER_MODES.map((m) => ({
              value: m.id,
              label: m.label,
              sublabel: m.hint,
              group: m.group,
            }))}
            allowClear={false}
            placeholder="Choose action…"
            searchPlaceholder="Search actions…"
            ariaLabel="Choose command builder action"
          />
        </div>
        {mode !== 'diff' && mode !== 'alias' && (
          <div className="space-y-1 sm:w-32">
            <label className="text-[11px] font-medium text-[var(--muted)]">
              At {story.vocabulary.unitShort} (optional)
            </label>
            <input
              type="number"
              step="0.5"
              value={chapterOverride}
              onChange={(e) => setChapterOverride(e.target.value)}
              placeholder={`e.g. ${story.readingChapter}`}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}
      </div>

      {/* Dynamic Slot Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {(mode === 'connect' ||
          mode === 'set_field' ||
          mode === 'move_entry' ||
          mode === 'alias' ||
          mode === 'path' ||
          mode === 'compare') && (
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[var(--muted)]">
              {mode === 'connect' || mode === 'path' || mode === 'compare'
                ? 'First Entry'
                : 'Entry'}
            </label>
            <SearchableOptionSelect
              value={entryAId}
              onChange={(v) => {
                setEntryAId(v);
                setFieldId('');
              }}
              options={entryOptions}
              placeholder="Pick an entry…"
              searchPlaceholder="Search entries…"
              ariaLabel="First entry"
            />
          </div>
        )}

        {mode === 'connect' && (
          <>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">
                Relation (or type any verb below)
              </label>
              <SearchableOptionSelect
                value={relationId}
                onChange={(v) => {
                  setRelationId(v);
                  if (v) setCustomVerb('');
                }}
                options={relationOptions}
                placeholder="Choose relation…"
                searchPlaceholder="Search relations…"
                ariaLabel="Relation type"
                allowClear
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">Second Entry</label>
              <SearchableOptionSelect
                value={entryBId}
                onChange={setEntryBId}
                options={entryOptions}
                placeholder="Pick target entry…"
                searchPlaceholder="Search entries…"
                ariaLabel="Second entry"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-medium text-[var(--muted)]">
                Or custom verb (teaches the engine if new)
              </label>
              <input
                type="text"
                value={customVerb}
                onChange={(e) => {
                  setCustomVerb(e.target.value);
                  if (e.target.value.trim()) setRelationId('');
                }}
                placeholder='e.g. "betrayed", "mentored", "stole from"'
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">
                Role (optional)
              </label>
              <input
                type="text"
                value={roleText}
                onChange={(e) => setRoleText(e.target.value)}
                placeholder="e.g. Captain, Rival"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </>
        )}

        {(mode === 'path' || mode === 'compare') && (
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[var(--muted)]">Second Entry</label>
            <SearchableOptionSelect
              value={entryBId}
              onChange={setEntryBId}
              options={entryOptions}
              placeholder="Pick second entry…"
              searchPlaceholder="Search entries…"
              ariaLabel="Second entry"
            />
          </div>
        )}

        {mode === 'set_field' && (
          <>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">Field</label>
              <SearchableOptionSelect
                value={selectedField?.id ?? ''}
                onChange={setFieldId}
                options={availableFields.map((f) => ({
                  value: f.id,
                  label: f.label,
                  sublabel: f.type,
                }))}
                allowClear={false}
                placeholder={entryAId ? 'Pick a field…' : 'Pick an entry first'}
                searchPlaceholder="Search fields…"
                ariaLabel="Entry field"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">New Value</label>
              {selectedField && selectedField.choices.length > 0 ? (
                <SearchableOptionSelect
                  value={fieldValue}
                  onChange={setFieldValue}
                  options={selectedField.choices.map((c) => ({
                    value: c.value,
                    label: c.label ?? c.value,
                  }))}
                  placeholder="Pick value…"
                  searchPlaceholder="Search choices…"
                  ariaLabel="Field value"
                />
              ) : (
                <input
                  type="text"
                  value={fieldValue}
                  onChange={(e) => setFieldValue(e.target.value)}
                  placeholder="Type new value…"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              )}
            </div>
          </>
        )}

        {(mode === 'move_entry' || mode === 'bulk_move') && (
          <>
            {mode === 'bulk_move' && (
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-[var(--muted)]">Group</label>
                <SearchableOptionSelect
                  value={groupId}
                  onChange={setGroupId}
                  options={groupOptions}
                  placeholder="Pick a group…"
                  searchPlaceholder="Search groups…"
                  ariaLabel="Group to move"
                />
              </div>
            )}
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">Destination</label>
              <SearchableOptionSelect
                value={placeId}
                onChange={setPlaceId}
                options={placeOptions}
                placeholder="Pick a place…"
                searchPlaceholder="Search places…"
                ariaLabel="Destination place"
              />
            </div>
          </>
        )}

        {mode === 'bulk_mark' && (
          <>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">Group</label>
              <SearchableOptionSelect
                value={groupId}
                onChange={setGroupId}
                options={groupOptions}
                placeholder="Pick a group…"
                searchPlaceholder="Search groups…"
                ariaLabel="Group to mark"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">Status Value</label>
              <input
                type="text"
                value={statusText}
                onChange={(e) => setStatusText(e.target.value)}
                placeholder="e.g. Missing, Injured, Captured"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </>
        )}

        {mode === 'create' && (
          <>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">Kind</label>
              <SearchableOptionSelect
                value={kindId}
                onChange={setKindId}
                options={kindOptions}
                allowClear={false}
                placeholder="Pick a Kind…"
                searchPlaceholder="Search kinds…"
                ariaLabel="Kind for new entry"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-medium text-[var(--muted)]">New Entry Name</label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Inspector Vance"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </>
        )}

        {mode === 'alias' && (
          <div className="space-y-1 sm:col-span-2">
            <label className="text-[11px] font-medium text-[var(--muted)]">
              Alternate Name / Title
            </label>
            <input
              type="text"
              value={aliasText}
              onChange={(e) => setAliasText(e.target.value)}
              placeholder="e.g. The Fool, Silver Fox"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}

        {mode === 'diff' && (
          <>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">
                From {story.vocabulary.unitSingular}
              </label>
              <input
                type="number"
                step="0.5"
                value={diffFrom}
                onChange={(e) => setDiffFrom(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[var(--muted)]">
                To {story.vocabulary.unitSingular}
              </label>
              <input
                type="number"
                step="0.5"
                value={diffTo}
                onChange={(e) => setDiffTo(e.target.value)}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--text)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </>
        )}
      </div>

      {/* Live Preview & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-medium text-[var(--muted)]">
            {activeModeMeta.group === 'Query'
              ? 'Live query preview (read-only)'
              : 'Live command preview (queues to Inbox)'}
          </div>
          <div className="font-mono text-xs text-[var(--text)] truncate mt-0.5">
            {previewCommand || (
              <span className="text-[var(--muted)] italic">
                Fill the fields above to generate your command…
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!previewCommand}
            onClick={() => {
              onInsertPrompt(previewCommand);
              onClose?.();
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--accent)] disabled:opacity-40 cursor-pointer"
          >
            Insert into bar
          </button>
          <button
            type="button"
            disabled={!previewCommand}
            onClick={() => {
              onRunPrompt(previewCommand);
              onClose?.();
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
          >
            <Play className="h-3 w-3" />
            Run
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Searchable, story-grounded Writing Guide covering every Console query,
 * command, modifier, and keyboard shortcut — with 1-click Fill & Run actions.
 */
export function ConsoleWritingGuide({
  story,
  kinds,
  relationTypes,
  entries,
  index,
  memory,
  macros,
  onInsertPrompt,
  onRunPrompt,
  onClose,
}: ConsoleHelperProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ConsoleGuideItem['category']>('all');

  const ctx: ConsoleAssistContext = useMemo(
    () => ({ story, kinds, relationTypes, entries, index, memory, macros }),
    [story, kinds, relationTypes, entries, index, memory, macros],
  );

  const items = useMemo(() => buildConsoleWritingGuide(ctx), [ctx]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.pattern.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q))
      );
    });
  }, [items, search, category]);

  const unitShort = story.vocabulary.unitShort.toLowerCase();

  return (
    <section
      className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col gap-4"
      aria-label="Console writing guide"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BookOpen className="h-4 w-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">
              How to Write in Console
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              Plain-English queries run instantly; write commands draft verified proposals in Inbox
              for your review. Click <strong>Fill</strong> to edit a pattern or <strong>Run</strong>{' '}
              to try it on your story.
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close writing guide"
            className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 4 Golden Rules Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 border-y border-[var(--border)] py-3 text-xs">
        <div>
          <div className="font-semibold text-[var(--text)]">1. Target any chapter</div>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
            Add <code className="font-mono text-[var(--text)]">at {unitShort} 12</code> to the end
            of any query or command.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[var(--text)]">2. Use any verb</div>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
            Write <code className="font-mono text-[var(--text)]">A mentored B</code> — unknown verbs
            ask once and train the engine.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[var(--text)]">3. Attach a role</div>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
            Add <code className="font-mono text-[var(--text)]">as Captain</code> to the end of a
            link command.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[var(--text)]">4. Fast keyboard</div>
          <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
            <code className="font-mono text-[var(--text)]">Tab</code> autocompletes,{' '}
            <code className="font-mono text-[var(--text)]">↑ / ↓</code> browses history.
          </p>
        </div>
      </div>

      {/* Search + Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search commands by goal (e.g. merge, path, status, move, orphan)…"
          ariaLabel="Search console writing guide"
          size="sm"
          surface="surface-2"
          className="min-w-[210px] flex-1"
          count={
            search.trim() || category !== 'all'
              ? { shown: filtered.length, total: items.length }
              : undefined
          }
        />
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-0.5 text-xs">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'query', label: 'Graph' },
              { id: 'inspect', label: 'Inspect' },
              { id: 'edit', label: 'Edit → Inbox' },
              { id: 'bulk', label: 'Bulk' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors whitespace-nowrap ${
                category === t.id
                  ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Guide Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-center text-xs text-[var(--muted)]">
          No commands match “{search}”.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/45 p-3 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)]">{item.title}</span>
                  <span className="text-[11px] text-[var(--muted)] shrink-0">
                    {item.sendsToInbox ? 'To Inbox' : 'Read-only'}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[var(--accent)] break-words">
                  {item.pattern}
                </div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  {item.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]/70 pt-2">
                <code className="text-[11px] font-mono text-[var(--text)] truncate max-w-[68%]">
                  {item.example}
                </code>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onInsertPrompt(item.template)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    Fill
                    <ArrowRight className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRunPrompt(item.example)}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                  >
                    <Play className="h-2.5 w-2.5" />
                    Run
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Formula Syntax Footnote */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[11px] text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
          Power tip: You can also type raw Chronicle formulas like{' '}
          <code className="font-mono text-[var(--text)]">MOVE(@Name, #Place)</code> or{' '}
          <code className="font-mono text-[var(--text)]">JOIN(@Name, $Group)</code> directly.
        </span>
        <span className="inline-flex items-center gap-1">
          <SlidersHorizontal className="h-3 w-3" />
          All commands adapt automatically to your Studio Kinds & Relations.
        </span>
      </div>
    </section>
  );
}
