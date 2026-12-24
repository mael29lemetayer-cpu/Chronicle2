import type {
  CapturePreset,
  CapturePresetMode,
  Entry,
  Kind,
  MultiPickAction,
  PresetConnectionDraft,
  RelationType,
} from '../types/chronicle';
import { formatReference, quoteString } from '../engine/normalize';

export type {
  CapturePreset,
  CapturePresetMode,
  MultiPickAction,
  PresetConnectionDraft,
};

export const PRESET_COLORS = [
  '#4F46E5',
  '#0D9488',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#0284C7',
  '#16A34A',
  '#DB2777',
] as const;

export interface TemplateVariableSpec {
  key: string;
  sigilHint: string | null;
}

/**
 * Extracts unique {{Variable}} placeholders in appearance order, along with any
 * immediately preceding kind sigil (e.g. `@{{Character}}` -> sigilHint '@').
 */
export function extractTemplateVariables(
  template: string,
  knownSigils: string[] = [],
): TemplateVariableSpec[] {
  const seen = new Set<string>();
  const out: TemplateVariableSpec[] = [];
  const sigilSet = new Set(knownSigils.filter(Boolean));
  const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(template)) !== null) {
    const rawKey = match[1].trim();
    if (!rawKey) continue;
    const norm = rawKey.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    const charBefore = match.index > 0 ? template[match.index - 1] : '';
    const sigilHint = sigilSet.has(charBefore) ? charBefore : null;
    out.push({ key: rawKey, sigilHint });
  }
  return out;
}

/**
 * Substitutes {{Variable}} placeholders in a formula template.
 * If a placeholder immediately follows a kind sigil and the supplied value contains
 * spaces (and isn't already bracketed/quoted), wraps it in [...] automatically so
 * `@{{Character}}` with `Klein Moretti` becomes `@[Klein Moretti]`.
 */
export function renderFormulaTemplate(
  template: string,
  values: Record<string, string>,
  knownSigils: string[] = [],
): string {
  const sigilSet = new Set(knownSigils.filter(Boolean));
  const lookup = new Map<string, string>();
  for (const [k, v] of Object.entries(values)) {
    lookup.set(k.trim().toLowerCase(), v.trim());
  }

  return template.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (full, rawKey: string, offset: number) => {
    const key = rawKey.trim().toLowerCase();
    const val = lookup.get(key);
    if (!val) return full;

    const charBefore = offset > 0 ? template[offset - 1] : '';
    if (sigilSet.has(charBefore)) {
      // Strip duplicate leading sigil if user pasted or picked a full reference
      const cleaned = val.startsWith(charBefore) ? val.slice(charBefore.length) : val;
      if (cleaned.startsWith('[') || cleaned.startsWith('"')) {
        return cleaned;
      }
      if (/[\s(),;.:=+\-]/.test(cleaned)) {
        return `[${cleaned}]`;
      }
      return cleaned;
    }

    return val;
  });
}

export interface MultiPickResultItem {
  formula: string;
  summary: string;
}

/**
 * Compiles a Multi-Entry preset execution into canonical Chronicle formula items.
 */
export function buildMultiPickFormulas(params: {
  action: MultiPickAction;
  selectedEntries: Entry[];
  kindsById: Map<string, Kind>;
  relation?: RelationType | null;
  targetEntry?: Entry | null;
  role?: string;
  eventTitle?: string;
  eventTimeLabel?: string;
  eventPlaceEntry?: Entry | null;
  timelineKind?: Kind | null;
}): MultiPickResultItem[] {
  const {
    action,
    selectedEntries,
    kindsById,
    relation,
    targetEntry,
    role,
    eventTitle,
    eventTimeLabel,
    eventPlaceEntry,
    timelineKind,
  } = params;

  if (selectedEntries.length === 0) return [];

  const refOf = (entry: Entry): string => {
    const k = kindsById.get(entry.kindId);
    return formatReference(k?.sigil ?? '', entry.name);
  };

  if (action === 'present') {
    const refs = selectedEntries.map(refOf);
    const names = selectedEntries.map((e) => e.name);
    return [
      {
        formula: refs.join(' '),
        summary: `Present: ${names.join(', ')}`,
      },
    ];
  }

  if (action === 'link_to_target') {
    if (!relation || !targetEntry) return [];
    const phrase = relation.phrases[0] || relation.name;
    const targetRef = refOf(targetEntry);
    const trimmedRole = (role ?? '').trim();
    return selectedEntries
      .filter((e) => e.id !== targetEntry.id)
      .map((entry) => {
        const parts = [`${refOf(entry)} ${phrase} ${targetRef}`];
        if (trimmedRole) parts.push(`as ${quoteString(trimmedRole)}`);
        return {
          formula: parts.join(' '),
          summary: `${entry.name} ${phrase} ${targetEntry.name}${trimmedRole ? ` (${trimmedRole})` : ''}`,
        };
      });
  }

  // action === 'event'
  const title = (eventTitle ?? '').trim();
  if (!title) return [];
  const sigil = timelineKind?.sigil ?? '!';
  const parts = [`${sigil}${quoteString(title)}`];
  for (const entry of selectedEntries) {
    parts.push(refOf(entry));
  }
  if (eventPlaceEntry) {
    parts.push(`at ${refOf(eventPlaceEntry)}`);
  }
  if (eventTimeLabel && eventTimeLabel.trim()) {
    parts.push(`when ${quoteString(eventTimeLabel.trim())}`);
  }
  return [
    {
      formula: parts.join(' '),
      summary: `Event "${title}" (${selectedEntries.length} linked)`,
    },
  ];
}
