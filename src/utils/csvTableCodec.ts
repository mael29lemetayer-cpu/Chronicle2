/**
 * RFC-4180 CSV Import & Export codec for Chronicle entries.
 * Supports exporting any Kind (or all Kinds) at the current chapter horizon
 * and importing CSV spreadsheets into either direct canonical formulas or
 * editable Batch Capture rows with automatic column mapping.
 */
import type {
  CompiledStoryIndex,
  Entry,
  EntrySnapshot,
  Kind,
  RelationType,
  UnitNumber,
} from '../types/chronicle';
import { createId, formatReference, normalizeName, quoteString } from '../engine/normalize';
import { getActiveLinks } from '../engine/storyIndex';
import type { BatchEntryDraft } from '../engine/workspaceHelpers';

export function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function stringifyCsv(headers: string[], rows: string[][]): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((_, idx) => escapeCsvCell(row[idx] ?? '')).join(','));
  }
  return lines.join('\r\n');
}

export function parseCsv(input: string): { headers: string[]; rows: string[][] } {
  const text = input.replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      records.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }

  // Drop trailing completely empty lines
  const nonEmpty = records.filter((r) => r.some((c) => c.trim().length > 0));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };
  const headers = nonEmpty[0].map((h) => h.trim());
  const rows = nonEmpty.slice(1);
  return { headers, rows };
}

export function exportKindSnapshotsToCsv(params: {
  snapshots: EntrySnapshot[];
  kind: Kind | null;
  index: CompiledStoryIndex;
  entriesById: Map<string, Entry>;
  relationTypes: RelationType[];
  viewChapter: UnitNumber;
}): string {
  const { snapshots, kind, index, entriesById, relationTypes, viewChapter } = params;
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const activeFields = kind ? kind.fields.filter((f) => !f.archived) : [];

  const headers: string[] = [
    'Name',
    ...(kind ? [] : ['Kind']),
    'Aliases',
    'Description',
    ...activeFields.map((f) => f.label),
    'Active Links',
    'First Seen',
  ];

  const allActiveLinks = getActiveLinks(index, viewChapter, { hideTheories: false });
  const activeLinksByEntry = new Map<string, typeof allActiveLinks>();
  for (const lk of allActiveLinks) {
    const fromArr = activeLinksByEntry.get(lk.fromId) ?? [];
    fromArr.push(lk);
    activeLinksByEntry.set(lk.fromId, fromArr);
    if (lk.toId !== lk.fromId) {
      const toArr = activeLinksByEntry.get(lk.toId) ?? [];
      toArr.push(lk);
      activeLinksByEntry.set(lk.toId, toArr);
    }
  }

  const rows: string[][] = snapshots.map((snap) => {
    const aliases = snap.aliases.map((a) => a.name).join('; ');
    const fieldCols = activeFields.map((f) => {
      if (f.type === 'list') {
        return (snap.listFields[f.id] ?? []).join('; ');
      }
      return snap.fields[f.id]?.value ?? '';
    });

    const activeLinks = activeLinksByEntry.get(snap.entry.id) ?? [];
    const linkLabels = activeLinks
      .slice(0, 12)
      .map((lk) => {
        const rel = relsById.get(lk.relationTypeId);
        const otherId = lk.fromId === snap.entry.id ? lk.toId : lk.fromId;
        const other = entriesById.get(otherId);
        if (!rel || !other) return '';
        return `${rel.name}: ${other.name}${lk.role ? ` (${lk.role})` : ''}`;
      })
      .filter(Boolean)
      .join('; ');

    return [
      snap.name,
      ...(kind ? [] : [snap.kind.name]),
      aliases,
      snap.description ?? '',
      ...fieldCols,
      linkLabels,
      String(snap.firstSeen ?? ''),
    ];
  });

  return stringifyCsv(headers, rows);
}

export type CsvColumnTarget =
  | 'ignore'
  | 'name'
  | 'aliases'
  | 'description'
  | 'note'
  | 'quote'
  | `field:${string}`;

export function autoMapCsvHeaders(headers: string[], kind: Kind): Record<number, CsvColumnTarget> {
  const mapping: Record<number, CsvColumnTarget> = {};
  const activeFields = kind.fields.filter((f) => !f.archived);

  headers.forEach((rawHeader, idx) => {
    const norm = normalizeName(rawHeader);
    if (!norm) {
      mapping[idx] = 'ignore';
      return;
    }
    if (norm === 'name' || norm === 'title' || norm === 'entry' || norm === normalizeName(kind.name)) {
      mapping[idx] = 'name';
      return;
    }
    if (norm === 'alias' || norm === 'aliases' || norm === 'aka' || norm === 'epithet' || norm === 'nickname') {
      mapping[idx] = 'aliases';
      return;
    }
    if (norm === 'description' || norm === 'desc' || norm === 'summary' || norm === 'bio' || norm === 'overview') {
      mapping[idx] = 'description';
      return;
    }
    if (norm === 'note' || norm === 'notes') {
      mapping[idx] = 'note';
      return;
    }
    if (norm === 'quote' || norm === 'quotes') {
      mapping[idx] = 'quote';
      return;
    }
    const exactField = activeFields.find(
      (f) => normalizeName(f.label) === norm || normalizeName(f.id) === norm,
    );
    if (exactField) {
      mapping[idx] = `field:${exactField.id}`;
      return;
    }
    mapping[idx] = 'ignore';
  });

  // Fallback: if no column mapped to 'name' and there's at least one header, map column 0
  if (!Object.values(mapping).includes('name') && headers.length > 0) {
    mapping[0] = 'name';
  }
  return mapping;
}

export interface CsvImportPreviewRow {
  rowIndex: number;
  name: string;
  matchedEntry: Entry | null;
  aliases: string[];
  description: string;
  fields: Record<string, string>;
  notes: string[];
  quotes: string[];
}

export function buildCsvImportPreview(params: {
  rows: string[][];
  mapping: Record<number, CsvColumnTarget>;
  kind: Kind;
  existingEntries: Entry[];
}): CsvImportPreviewRow[] {
  const { rows, mapping, kind, existingEntries } = params;
  const byNormName = new Map<string, Entry>();
  for (const e of existingEntries) {
    if (e.deletedAt !== null) continue;
    if (e.kindId === kind.id) {
      byNormName.set(normalizeName(e.name), e);
    }
  }

  const out: CsvImportPreviewRow[] = [];
  rows.forEach((cols, rowIndex) => {
    let name = '';
    let description = '';
    const aliases: string[] = [];
    const fields: Record<string, string> = {};
    const notes: string[] = [];
    const quotes: string[] = [];

    Object.entries(mapping).forEach(([idxStr, target]) => {
      const idx = Number(idxStr);
      const val = (cols[idx] ?? '').trim();
      if (!val || target === 'ignore') return;

      if (target === 'name') {
        name = val;
      } else if (target === 'description') {
        description = val;
      } else if (target === 'aliases') {
        val
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((a) => aliases.push(a));
      } else if (target === 'note') {
        notes.push(val);
      } else if (target === 'quote') {
        quotes.push(val);
      } else if (target.startsWith('field:')) {
        const fid = target.slice('field:'.length);
        fields[fid] = val;
      }
    });

    if (!name.trim()) return;
    const matchedEntry = byNormName.get(normalizeName(name)) ?? null;
    out.push({
      rowIndex,
      name: name.trim(),
      matchedEntry,
      aliases,
      description,
      fields,
      notes,
      quotes,
    });
  });

  return out;
}

export function csvPreviewToBatchDrafts(
  previewRows: CsvImportPreviewRow[],
  kind: Kind,
): BatchEntryDraft[] {
  return previewRows.map((r) => ({
    tempId: createId('csvrow'),
    kindId: kind.id,
    name: r.matchedEntry ? r.matchedEntry.name : r.name,
    description: r.description,
    aliases: r.aliases,
    fields: r.fields,
    quotes: r.quotes,
    notes: r.notes,
    unlinks: [],
    isExisting: Boolean(r.matchedEntry),
    existingEntryId: r.matchedEntry?.id,
  }));
}

export function csvPreviewToFormulas(
  previewRows: CsvImportPreviewRow[],
  kind: Kind,
): string[] {
  const lines: string[] = [];
  for (const r of previewRows) {
    const entryName = r.matchedEntry ? r.matchedEntry.name : r.name;
    const ref = formatReference(kind.sigil, entryName);
    if (!r.matchedEntry) {
      lines.push(
        r.description.trim()
          ? `NEW(${ref}, ${quoteString(r.description.trim())})`
          : `NEW(${ref})`,
      );
    } else if (r.description.trim()) {
      lines.push(`DESC(${ref}, ${quoteString(r.description.trim())})`);
    }

    for (const al of r.aliases) {
      lines.push(`ALIAS(${ref}, ${quoteString(al)})`);
    }

    for (const [fid, val] of Object.entries(r.fields)) {
      const clean = val.trim();
      if (!clean) continue;
      const f = kind.fields.find((item) => item.id === fid);
      if (f?.type === 'list') {
        const items = clean
          .split(/[;,]/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const item of items) {
          lines.push(`${ref}.${fid} += ${quoteString(item)}`);
        }
      } else {
        lines.push(`${ref}.${fid} = ${quoteString(clean)}`);
      }
    }

    for (const q of r.quotes) {
      lines.push(`QUOTE(${ref}, ${quoteString(q)})`);
    }
    for (const n of r.notes) {
      lines.push(`NOTE(${ref}, ${quoteString(n)})`);
    }
  }
  return lines;
}
