/**
 * Single Source of Truth: Formula Function Registry (v3, Amendment A7.5)
 * Drives autocomplete, signature helper, validation hints, documentation, and AI prompt generation.
 * Zero default kind/relation literals.
 */
import type { RoleName, StoryFeatures } from '../types/chronicle';

export interface RegistryParam {
  name: string;
  type: 'ref' | 'text' | 'word' | 'number' | 'value' | 'named';
  optional?: boolean;
  repeatable?: boolean;
  help: string;
}

export interface FunctionSpec {
  name: string;
  signature: string;
  description: string;
  example: string;
  quickLineHint?: string;
  params: RegistryParam[];
  allowsMaybe: boolean;
  allowedInAiDump: boolean;
  requiredFeature?: keyof StoryFeatures;
  requiredRole?: RoleName;
  requiresTimelineKind?: boolean;
}

export const FUNCTION_REGISTRY: FunctionSpec[] = [
  {
    name: 'NEW',
    signature: 'NEW(ref [, "description"])',
    description: 'Introduces an entry at this unit with an optional opening description.',
    example: 'NEW(@Ana, "Baker in the harbor quarter")',
    quickLineHint: '@Ana: "Baker in the harbor quarter"',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference with sigil' },
      { name: 'description', type: 'text', optional: true, help: 'Optional initial description' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
  },
  {
    name: 'DESC',
    signature: 'DESC(ref, "text")',
    description: 'Records an updated description version for the entry.',
    example: 'DESC(@Ana, "Now leads the bakers guild")',
    quickLineHint: '@Ana: "Updated description"',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'text', type: 'text', help: 'New description text' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'SET',
    signature: 'SET(ref, field, value)',
    description: 'Sets a configured field or free attribute on an entry.',
    example: 'SET(@Ana, level, 3)',
    quickLineHint: '@Ana.level = 3',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'field', type: 'word', help: 'Field label, field id, or custom attribute key' },
      { name: 'value', type: 'value', help: 'New value' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'ADD',
    signature: 'ADD(ref, listField, value)',
    description: 'Appends an item to a list field.',
    example: 'ADD(@Ana, skills, "Navigation")',
    quickLineHint: '@Ana.skills += "Navigation"',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'listField', type: 'word', help: 'List field label or key' },
      { name: 'value', type: 'value', help: 'Value to append' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'DROP',
    signature: 'DROP(ref, listField, value)',
    description: 'Removes an item from a list field.',
    example: 'DROP(@Ana, skills, "Navigation")',
    quickLineHint: '@Ana.skills -= "Navigation"',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'listField', type: 'word', help: 'List field label or key' },
      { name: 'value', type: 'value', help: 'Value to remove' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
  },
  {
    name: 'STATUS',
    signature: 'STATUS(ref, value)',
    description: 'Updates the entry status field defined by its kind.',
    example: 'STATUS(@Ana, Active)',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'value', type: 'value', help: 'New status value' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'ALIAS',
    signature: 'ALIAS(ref, "name" [, ctx: "context"] [, by: ref])',
    description: 'Adds a chapter-revealed alias, title, or code name.',
    example: 'ALIAS(@Ana, "Night Baker", ctx: "Harbor")',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'name', type: 'text', help: 'Alias or title revealed here' },
      { name: 'ctx', type: 'named', optional: true, help: 'Optional context where used' },
      { name: 'by', type: 'named', optional: true, help: 'Optional entry who uses this name' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'RENAME',
    signature: 'RENAME(ref, "New Name" [, note: "reason"])',
    description: 'Changes an entry display name from this unit onward while keeping earlier units spoiler-safe.',
    example: 'RENAME(@Unknown, "Wilk", note: "True identity revealed")',
    quickLineHint: '@Unknown renamed to "Wilk"',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'name', type: 'text', help: 'New display name from this unit onward' },
      { name: 'note', type: 'named', optional: true, help: 'Optional note or context for the name change' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'LINK',
    signature: 'LINK(a, relation, b [, as: "role"] [, note: "text"])',
    description: 'Creates a typed connection between two entries from this unit onward.',
    example: 'LINK(@Ana, "partner of", @Boris)',
    quickLineHint: '@Ana partner of @Boris',
    params: [
      { name: 'a', type: 'ref', help: 'Source entry' },
      { name: 'relation', type: 'word', help: 'Relation name or phrase' },
      { name: 'b', type: 'ref', help: 'Target entry' },
      { name: 'as', type: 'named', optional: true, help: 'Optional role label' },
      { name: 'note', type: 'named', optional: true, help: 'Optional note on the link' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
  },
  {
    name: 'UNLINK',
    signature: 'UNLINK(a, relation, b)',
    description: 'Ends an active connection starting at this unit (exclusive).',
    example: 'UNLINK(@Ana, "partner of", @Boris)',
    quickLineHint: 'end @Ana partner of @Boris',
    params: [
      { name: 'a', type: 'ref', help: 'Source entry' },
      { name: 'relation', type: 'word', help: 'Relation name or phrase' },
      { name: 'b', type: 'ref', help: 'Target entry' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
  },
  {
    name: 'JOIN',
    signature: 'JOIN(member, group [, as: "role"])',
    description: 'Adds an entry or sub-group to a group using the assigned membership role.',
    example: 'JOIN(@Ana, #Guild, as: "Captain")',
    quickLineHint: '@Ana +#Guild as "Captain"',
    params: [
      { name: 'member', type: 'ref', help: 'Member entry or sub-group' },
      { name: 'group', type: 'ref', help: 'Group entry' },
      { name: 'as', type: 'named', optional: true, help: 'Optional role in the group' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
    requiredRole: 'membership',
  },
  {
    name: 'LEAVE',
    signature: 'LEAVE(member, group)',
    description: 'Ends membership in a group starting at this unit.',
    example: 'LEAVE(@Ana, #Guild)',
    quickLineHint: '@Ana -#Guild',
    params: [
      { name: 'member', type: 'ref', help: 'Member entry' },
      { name: 'group', type: 'ref', help: 'Group entry' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
    requiredRole: 'membership',
  },
  {
    name: 'OWN',
    signature: 'OWN(owner, item)',
    description: 'Records possession using the assigned ownership role.',
    example: 'OWN(@Ana, $Lantern)',
    params: [
      { name: 'owner', type: 'ref', help: 'Owner entry' },
      { name: 'item', type: 'ref', help: 'Owned entry' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
    requiredRole: 'ownership',
  },
  {
    name: 'LOSE',
    signature: 'LOSE(owner, item)',
    description: 'Ends possession using the assigned ownership role.',
    example: 'LOSE(@Ana, $Lantern)',
    params: [
      { name: 'owner', type: 'ref', help: 'Former owner entry' },
      { name: 'item', type: 'ref', help: 'Entry lost' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
    requiredRole: 'ownership',
  },
  {
    name: 'MOVE',
    signature: 'MOVE(ref, place)',
    description: 'Moves an entry to a location using the assigned location role.',
    example: 'MOVE(@Ana, %Harbor)',
    params: [
      { name: 'ref', type: 'ref', help: 'Moving entry' },
      { name: 'place', type: 'ref', help: 'Destination entry' },
    ],
    allowsMaybe: true,
    allowedInAiDump: true,
    requiredRole: 'location',
  },
  {
    name: 'EVENT',
    signature: 'EVENT("title", participant, ... [, at: ref] [, time: "label"] [, until: number] [, note: "text"] [, kind: Word])',
    description: 'Creates a timeline entry and links participants.',
    example: 'EVENT("Dockside Treaty", @Ana, @Boris, at: %Harbor, time: "Year 12")',
    quickLineHint: '!"Dockside Treaty" @Ana @Boris at %Harbor',
    params: [
      { name: 'title', type: 'text', help: 'Event title' },
      { name: 'participant', type: 'ref', optional: true, repeatable: true, help: 'Participating entries' },
      { name: 'at', type: 'named', optional: true, help: 'Location reference' },
      { name: 'time', type: 'named', optional: true, help: 'In-universe time label' },
      { name: 'until', type: 'named', optional: true, help: 'Optional end unit number' },
      { name: 'note', type: 'named', optional: true, help: 'Optional event note' },
      { name: 'kind', type: 'named', optional: true, help: 'Optional timeline kind name' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
    requiredRole: 'participation',
    requiresTimelineKind: true,
  },
  {
    name: 'SEEN',
    signature: 'SEEN(ref, ref, ...)',
    description: 'Marks one or more entries as present in this unit and creates stubs for unknown references.',
    example: 'SEEN(@Ana, @Boris)',
    quickLineHint: '@Ana @Boris',
    params: [
      { name: 'ref', type: 'ref', repeatable: true, help: 'Entries present in this unit' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
  },
  {
    name: 'QUOTE',
    signature: 'QUOTE(ref, "text" [, page: number])',
    description: 'Saves a verbatim quote under an entry.',
    example: 'QUOTE(@Ana, "The tide answers no crown.", page: 42)',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'text', type: 'text', help: 'Quoted passage' },
      { name: 'page', type: 'named', optional: true, help: 'Optional page number' },
    ],
    allowsMaybe: false,
    allowedInAiDump: false,
    requiredFeature: 'quotes',
  },
  {
    name: 'NOTE',
    signature: 'NOTE(ref, "text")',
    description: 'Records an observation in an entry log.',
    example: 'NOTE(@Ana, "Seems wary of the harbor watch.")',
    params: [
      { name: 'ref', type: 'ref', help: 'Entry reference' },
      { name: 'text', type: 'text', help: 'Observation text' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
  },
  {
    name: 'MERGE',
    signature: 'MERGE(keep, absorbed)',
    description: 'Soft-merges a duplicate entry into the surviving entry from this unit onward.',
    example: 'MERGE(@Ana, @[The Baker])',
    params: [
      { name: 'keep', type: 'ref', help: 'Surviving entry' },
      { name: 'absorbed', type: 'ref', help: 'Duplicate entry to absorb' },
    ],
    allowsMaybe: false,
    allowedInAiDump: false,
  },
  {
    name: 'CHAPTER',
    signature: 'CHAPTER("title" [, summary: "text"])',
    description: 'Records the title and optional summary for this unit.',
    example: 'CHAPTER("Arrival at the Harbor", summary: "Ana meets Boris.")',
    quickLineHint: '1: "Arrival at the Harbor"',
    params: [
      { name: 'title', type: 'text', help: 'Unit title' },
      { name: 'summary', type: 'named', optional: true, help: 'One-sentence summary' },
    ],
    allowsMaybe: false,
    allowedInAiDump: true,
    requiredFeature: 'journal',
  },
  {
    name: 'ARC',
    signature: 'ARC("name", from, to)',
    description: 'Defines a named arc/volume spanning a range of units.',
    example: 'ARC("First Voyage", 1, 45)',
    params: [
      { name: 'name', type: 'text', help: 'Arc title' },
      { name: 'from', type: 'number', help: 'Starting unit number' },
      { name: 'to', type: 'number', help: 'Ending unit number' },
    ],
    allowsMaybe: false,
    allowedInAiDump: false,
    requiredFeature: 'arcs',
  },
];

export const FUNCTION_MAP = new Map<string, FunctionSpec>(
  FUNCTION_REGISTRY.map((fn) => [fn.name, fn]),
);
