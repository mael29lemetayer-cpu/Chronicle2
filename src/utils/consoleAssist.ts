import type {
  CompiledStoryIndex,
  ConsoleMacro,
  Entry,
  Kind,
  MathEngineMemory,
  RelationType,
  Story,
} from '../types/chronicle';
import { getLocationKindIds } from './kindCapabilities';

export interface ConsoleIntentHint {
  kind: 'query' | 'command' | 'bulk' | 'formula' | 'macro' | 'hint';
  label: string;
  detail: string;
}

export interface ConsoleAutocompleteItem {
  id: string;
  label: string;
  sublabel?: string;
  insertValue: string;
  mode: 'replace_all' | 'replace_trailing' | 'append';
  color?: string;
  sigil?: string;
}

export interface ConsoleGuideItem {
  id: string;
  category: 'query' | 'inspect' | 'edit' | 'bulk';
  title: string;
  pattern: string;
  example: string;
  template: string;
  description: string;
  sendsToInbox: boolean;
  keywords: string[];
}

export interface ConsoleAssistContext {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  memory: MathEngineMemory;
  macros: ConsoleMacro[];
}

const STARTER_COMMANDS: Array<{
  trigger: string;
  insert: string;
  sublabel: string;
}> = [
  { trigger: 'rank by centrality', insert: 'rank by centrality', sublabel: 'PageRank & hub score' },
  { trigger: 'rank bridges', insert: 'rank bridges', sublabel: 'Key connector entries' },
  { trigger: 'path between', insert: 'path between ', sublabel: 'Shortest link path' },
  { trigger: 'compare', insert: 'compare ', sublabel: 'Shared links & field diff' },
  { trigger: 'diff ch', insert: 'diff ch 1 to ', sublabel: 'Changes between chapters' },
  { trigger: 'who is in', insert: 'who is in ', sublabel: 'List group members' },
  { trigger: 'where is', insert: 'where is ', sublabel: 'Find current location' },
  { trigger: 'orphans', insert: 'orphans', sublabel: 'Unconnected entries' },
  { trigger: 'stats', insert: 'stats', sublabel: 'Story graph metrics' },
  { trigger: 'move everyone in', insert: 'move everyone in ', sublabel: 'Bulk move group → Inbox' },
  { trigger: 'mark everyone in', insert: 'mark everyone in ', sublabel: 'Bulk status → Inbox' },
  { trigger: 'add', insert: 'add ', sublabel: 'Add entries to group → Inbox' },
  { trigger: 'move', insert: 'move ', sublabel: 'Move entry to place → Inbox' },
  { trigger: 'set', insert: 'set ', sublabel: 'Update entry field → Inbox' },
  { trigger: 'mark', insert: 'mark ', sublabel: 'Update status → Inbox' },
  { trigger: 'create', insert: 'create ', sublabel: 'Create new entry → Inbox' },
  { trigger: 'alias', insert: 'alias ', sublabel: 'Add nickname/alias → Inbox' },
  { trigger: 'merge', insert: 'merge ', sublabel: 'Merge duplicate entries → Inbox' },
  { trigger: 'unlink', insert: 'unlink ', sublabel: 'Disconnect two entries → Inbox' },
];

/**
 * Classifies what the user is currently typing in the Console bar and offers
 * context-aware autocomplete suggestions (macros, command starters, kinds,
 * relation phrases, or story entries).
 */
export function analyzeConsoleDraft(
  rawInput: string,
  ctx: ConsoleAssistContext,
): {
  intent: ConsoleIntentHint | null;
  suggestions: ConsoleAutocompleteItem[];
} {
  const trimmed = rawInput.trim();
  const unitShort = ctx.story.vocabulary.unitShort.toLowerCase();
  if (!trimmed) {
    return { intent: null, suggestions: [] };
  }

  const lower = trimmed.toLowerCase();
  const activeEntries = ctx.entries.filter((e) => e.deletedAt === null);
  const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));
  const activeRelations = ctx.relationTypes.filter((r) => !r.archived);

  // 1. Live intent classification
  let intent: ConsoleIntentHint | null = null;

  const matchedMacro = ctx.macros.find(
    (m) => lower === m.trigger.toLowerCase() || lower.startsWith(`${m.trigger.toLowerCase()} `),
  );
  if (matchedMacro) {
    intent = {
      kind: 'macro',
      label: `Macro ${matchedMacro.trigger}`,
      detail: `Expands to "${matchedMacro.command}"`,
    };
  } else if (/^[A-Z_]+\s*\(/.test(trimmed) || /[@#$!~%^]/.test(trimmed)) {
    intent = {
      kind: 'formula',
      label: 'Direct Formula',
      detail: 'Compiles directly as Chronicle formula syntax and queues to Inbox.',
    };
  } else if (/^(?:move|mark)\s+(?:everyone|all)\b/i.test(trimmed)) {
    intent = {
      kind: 'bulk',
      label: 'Bulk Group Action',
      detail: `Applies to all group members and queues a verified proposal to Inbox. Optional: add "at ${unitShort} N".`,
    };
  } else if (
    /^(?:add|create|new|alias|merge|mark|set|move|unlink|remove|disconnect|link)\b/i.test(trimmed)
  ) {
    intent = {
      kind: 'command',
      label: 'Write Command → Inbox',
      detail: `Creates a reviewable proposal in Inbox (nothing changes until you accept). Optional: add "at ${unitShort} N".`,
    };
  } else if (
    /^(?:rank|top|path|shortest|connection|route|how\s+(?:is|are)|compare|diff|changes|who\s+is|where\s+(?:is|are)|orphans|isolated|unconnected|stats|summary|all|list|show|find)\b/i.test(
      trimmed,
    )
  ) {
    intent = {
      kind: 'query',
      label: 'Read-Only Graph Query',
      detail: `Runs instantly with local math — does not modify your story. Optional: add "at ${unitShort} N".`,
    };
  } else {
    const words = trimmed.split(/\s+/);
    const exactEntry = activeEntries.find((e) => e.name.toLowerCase() === lower);
    if (exactEntry) {
      intent = {
        kind: 'query',
        label: `Dossier: ${exactEntry.name}`,
        detail: `Press Enter to inspect ${exactEntry.name}, or keep typing a verb + another entry to create a link.`,
      };
    } else if (words.length >= 3) {
      intent = {
        kind: 'command',
        label: 'Natural Link Command → Inbox',
        detail:
          'Format: [Entry A] [any verb or phrase] [Entry B] (optional: as Role). Unknown verbs ask once and learn!',
      };
    } else {
      intent = {
        kind: 'hint',
        label: 'Tip',
        detail:
          'Type an entry name for a quick dossier, a query like "rank by centrality", or "[Entry A] [verb] [Entry B]".',
      };
    }
  }

  // 2. Context-aware autocomplete suggestions
  const suggestions: ConsoleAutocompleteItem[] = [];
  const endsWithSpace = /\s$/.test(rawInput);
  const tokens = trimmed.split(/\s+/);
  const lastToken = endsWithSpace ? '' : (tokens[tokens.length - 1] ?? '').toLowerCase();

  // Case A: After "create " or "new ", suggest Kinds
  if (/^(?:create|new)\s+\S*$/i.test(rawInput)) {
    const kq = rawInput.replace(/^(?:create|new)\s+/i, '').toLowerCase();
    for (const k of ctx.kinds) {
      if (!kq || k.name.toLowerCase().includes(kq)) {
        suggestions.push({
          id: `kind:${k.id}`,
          label: k.name,
          sublabel: 'Kind',
          sigil: k.sigil,
          color: k.color,
          insertValue: `create ${k.name} `,
          mode: 'replace_all',
        });
      }
    }
    if (suggestions.length > 0) {
      return { intent, suggestions: suggestions.slice(0, 6) };
    }
  }

  // Case B: User typed an exact Entry name followed by a space (or partial verb) — suggest relation phrases!
  const rawLower = rawInput.trimStart().toLowerCase();
  const entryPrefixMatch = activeEntries
    .slice()
    .sort((a, b) => b.name.length - a.name.length)
    .find((e) => rawLower.startsWith(`${e.name.toLowerCase()} `));
  if (entryPrefixMatch) {
    const rest = trimmed.slice(entryPrefixMatch.name.length).trim();
    const restWords = rest ? rest.split(/\s+/) : [];
    if (restWords.length <= 1 && !endsWithSpace) {
      const rq = rest.toLowerCase();
      for (const r of activeRelations) {
        const phrase = r.phrases[0] || r.name;
        if (
          !rq ||
          r.name.toLowerCase().includes(rq) ||
          phrase.toLowerCase().includes(rq)
        ) {
          suggestions.push({
            id: `rel:${r.id}`,
            label: phrase,
            sublabel: r.name,
            color: r.color,
            insertValue: `${entryPrefixMatch.name} ${phrase} `,
            mode: 'replace_all',
          });
        }
      }
    } else if (rest === '' && endsWithSpace) {
      for (const r of activeRelations.slice(0, 6)) {
        const phrase = r.phrases[0] || r.name;
        suggestions.push({
          id: `rel:${r.id}`,
          label: phrase,
          sublabel: r.name,
          color: r.color,
          insertValue: `${entryPrefixMatch.name} ${phrase} `,
          mode: 'replace_all',
        });
      }
    }
    if (suggestions.length > 0 && restWords.length <= 1 && (!rest || !endsWithSpace)) {
      return { intent, suggestions: suggestions.slice(0, 6) };
    }
  }

  // Case C: First word / macro / command starter matches
  if (tokens.length <= 2 && !endsWithSpace && lower.length >= 1) {
    for (const m of ctx.macros) {
      if (m.trigger.toLowerCase().startsWith(lower)) {
        suggestions.push({
          id: `macro:${m.id}`,
          label: m.trigger,
          sublabel: `Macro → ${m.command}`,
          insertValue: /\$[\d*]/.test(m.command) ? `${m.trigger} ` : m.trigger,
          mode: 'replace_all',
        });
      }
    }
    for (const s of STARTER_COMMANDS) {
      if (s.trigger.startsWith(lower) && s.trigger !== lower) {
        suggestions.push({
          id: `cmd:${s.trigger}`,
          label: s.trigger,
          sublabel: s.sublabel,
          insertValue: s.insert,
          mode: 'replace_all',
        });
      }
    }
  }

  // Case D: Trailing entry match (works at any position in the prompt)
  if (lastToken.length >= 2) {
    const matchedEntries = activeEntries
      .filter((e) => e.name.toLowerCase().includes(lastToken))
      .sort((a, b) => {
        const sa = ctx.memory.entitySalience[a.id] ?? 0;
        const sb = ctx.memory.entitySalience[b.id] ?? 0;
        const pa = a.name.toLowerCase().startsWith(lastToken) ? 1 : 0;
        const pb = b.name.toLowerCase().startsWith(lastToken) ? 1 : 0;
        return pb - pa || sb - sa || a.name.localeCompare(b.name);
      })
      .slice(0, 6);

    for (const e of matchedEntries) {
      const k = kindsById.get(e.kindId);
      suggestions.push({
        id: `entry:${e.id}`,
        label: e.name,
        sublabel: k?.name,
        sigil: k?.sigil,
        color: k?.color,
        insertValue: e.name,
        mode: 'replace_trailing',
      });
    }
  }

  return { intent, suggestions: suggestions.slice(0, 7) };
}

/**
 * Generates a complete, story-grounded writing guide catalog where every single
 * supported query and command shows real examples from the user's story.
 */
export function buildConsoleWritingGuide(ctx: ConsoleAssistContext): ConsoleGuideItem[] {
  const activeEntries = ctx.entries.filter((e) => e.deletedAt === null);
  const unitShort = ctx.story.vocabulary.unitShort.toLowerCase();
  const locKindIds = getLocationKindIds(ctx.kinds, ctx.story, ctx.relationTypes);
  const groupKindIds = new Set(ctx.kinds.filter((k) => k.isGroup).map((k) => k.id));

  const sortedBySalience = activeEntries
    .slice()
    .sort(
      (a, b) =>
        (ctx.memory.entitySalience[b.id] ?? 0) - (ctx.memory.entitySalience[a.id] ?? 0) ||
        a.name.localeCompare(b.name),
    );

  const nonGroupEntries = sortedBySalience.filter(
    (e) => !groupKindIds.has(e.kindId) && !locKindIds.has(e.kindId),
  );
  const sampleA = nonGroupEntries[0] ?? sortedBySalience[0];
  const sampleB = nonGroupEntries[1] ?? sortedBySalience[1] ?? sampleA;
  const sampleGroup =
    sortedBySalience.find((e) => groupKindIds.has(e.kindId) && !locKindIds.has(e.kindId)) ??
    sortedBySalience.find((e) => groupKindIds.has(e.kindId));
  const samplePlace = sortedBySalience.find(
    (e) => locKindIds.has(e.kindId) && e.id !== sampleGroup?.id,
  );
  const sampleKind = ctx.kinds.find((k) => !k.isTimeline) ?? ctx.kinds[0];
  const sampleKindForA = sampleA ? ctx.kinds.find((k) => k.id === sampleA.kindId) : sampleKind;
  const sampleField =
    sampleKindForA?.fields.find((f) => !f.archived && f.type !== 'entry') ??
    sampleKind?.fields.find((f) => !f.archived);
  const sampleRel = ctx.relationTypes.find((r) => !r.archived && !r.identity);

  const nameA = sampleA?.name ?? 'Entry A';
  const nameB = sampleB && sampleB.id !== sampleA?.id ? sampleB.name : 'Entry B';
  const groupName = sampleGroup?.name ?? 'Faction';
  const placeName = samplePlace?.name ?? 'City';
  const kindName = sampleKind?.name ?? 'Character';
  const fieldName = sampleField?.label ?? 'Status';
  const fieldVal = sampleField?.choices[0]?.value ?? 'Active';
  const relPhrase = sampleRel?.phrases[0] ?? sampleRel?.name ?? 'allied with';
  const maxCh = Math.max(ctx.index.maxChapter, ctx.story.readingChapter, 10);
  const midCh = Math.max(1, Math.floor(maxCh / 2));

  return [
    // GRAPH QUERIES
    {
      id: 'rank_centrality',
      category: 'query',
      title: 'Rank most central entries',
      pattern: 'rank by centrality',
      example: 'rank by centrality',
      template: 'rank by centrality',
      description: 'Computes PageRank and connection degree across your whole story graph.',
      sendsToInbox: false,
      keywords: ['rank', 'centrality', 'pagerank', 'important', 'main', 'top', 'hub'],
    },
    {
      id: 'rank_bridges',
      category: 'query',
      title: 'Find story bridge connectors',
      pattern: 'rank bridges',
      example: 'rank bridges',
      template: 'rank bridges',
      description: 'Uses Brandes betweenness centrality to find entries bridging separate plot clusters.',
      sendsToInbox: false,
      keywords: ['bridge', 'betweenness', 'connector', 'cluster', 'rank'],
    },
    {
      id: 'shortest_path',
      category: 'query',
      title: 'Shortest path between two entries',
      pattern: 'path between [Entry A] and [Entry B]',
      example: `path between ${nameA} and ${nameB}`,
      template: 'path between ',
      description: 'Finds the shortest chain of active relationships connecting two entries.',
      sendsToInbox: false,
      keywords: ['path', 'shortest', 'route', 'connected', 'link', 'between', 'how'],
    },
    {
      id: 'compare_entries',
      category: 'query',
      title: 'Compare two entries side-by-side',
      pattern: 'compare [Entry A] and [Entry B]',
      example: `compare ${nameA} and ${nameB}`,
      template: 'compare ',
      description: 'Calculates Jaccard overlap, shared connections, and field differences.',
      sendsToInbox: false,
      keywords: ['compare', 'vs', 'diff', 'overlap', 'jaccard', 'shared'],
    },
    {
      id: 'chapter_diff',
      category: 'query',
      title: 'Diff changes between two chapters',
      pattern: `diff ${unitShort} [From] to ${unitShort} [To]`,
      example: `diff ${unitShort} ${midCh} to ${maxCh}`,
      template: `diff ${unitShort} 1 to `,
      description: 'Lists every new entry, field change, and opened/closed link across a chapter range.',
      sendsToInbox: false,
      keywords: ['diff', 'changes', 'chapter', 'timeline', 'between', 'history'],
    },
    {
      id: 'orphans',
      category: 'query',
      title: 'Find disconnected orphan entries',
      pattern: 'orphans',
      example: 'orphans',
      template: 'orphans',
      description: 'Lists entries that currently have zero active connections in the story graph.',
      sendsToInbox: false,
      keywords: ['orphan', 'unconnected', 'isolated', 'alone', 'zero', 'links'],
    },
    {
      id: 'stats',
      category: 'query',
      title: 'Story graph summary & density',
      pattern: 'stats',
      example: 'stats',
      template: 'stats',
      description: 'Shows total entries, active links, graph density, and breakdown by Kind.',
      sendsToInbox: false,
      keywords: ['stats', 'metrics', 'summary', 'count', 'density', 'overview'],
    },

    // INSPECT & FILTER
    {
      id: 'who_in_group',
      category: 'inspect',
      title: 'List members of a group',
      pattern: 'who is in [Group]',
      example: `who is in ${groupName}`,
      template: 'who is in ',
      description: 'Shows everyone currently belonging to a faction, team, or group.',
      sendsToInbox: false,
      keywords: ['who', 'members', 'group', 'faction', 'in', 'roster'],
    },
    {
      id: 'where_is',
      category: 'inspect',
      title: 'Check an entry’s current location',
      pattern: 'where is [Entry]',
      example: `where is ${nameA}`,
      template: 'where is ',
      description: 'Finds where an entry is located at the viewed chapter (or add "at ch N").',
      sendsToInbox: false,
      keywords: ['where', 'location', 'place', 'setting', 'find'],
    },
    {
      id: 'entry_dossier',
      category: 'inspect',
      title: 'Quick entry dossier',
      pattern: '[Entry Name]',
      example: nameA,
      template: `${nameA}`,
      description: 'Typing any entry name by itself displays its snapshot, fields, and active links.',
      sendsToInbox: false,
      keywords: ['dossier', 'inspect', 'profile', 'sheet', 'lookup'],
    },
    {
      id: 'filter_by_field',
      category: 'inspect',
      title: 'Filter entries by field or status',
      pattern: `all [Kind] where [Field] = [Value]`,
      example: `all ${kindName.toLowerCase()} ${fieldVal.toLowerCase()}`,
      template: `all ${kindName.toLowerCase()} `,
      description: 'Filters entries matching a specific status or field value.',
      sendsToInbox: false,
      keywords: ['all', 'list', 'show', 'find', 'filter', 'status', 'where', 'alive', 'dead'],
    },

    // CREATE & EDIT (SENT TO INBOX)
    {
      id: 'natural_link',
      category: 'edit',
      title: 'Connect two entries with any verb',
      pattern: '[Entry A] [verb or phrase] [Entry B] (optional: as Role)',
      example: `${nameA} ${relPhrase} ${nameB}`,
      template: `${nameA} `,
      description:
        'Matches your Studio relations automatically — if the verb is new, Console asks once and learns it.',
      sendsToInbox: true,
      keywords: ['link', 'connect', 'relation', 'verb', 'phrase', 'teach', 'role'],
    },
    {
      id: 'set_field',
      category: 'edit',
      title: 'Update a field value',
      pattern: 'set [Entry] [Field] to [Value]',
      example: `set ${nameA} ${fieldName} to ${fieldVal}`,
      template: 'set ',
      description: 'Updates any field on an entry and sends the verified formula to Inbox.',
      sendsToInbox: true,
      keywords: ['set', 'field', 'update', 'change', 'rank', 'status', 'edit'],
    },
    {
      id: 'move_entry',
      category: 'edit',
      title: 'Move an entry to a location',
      pattern: `move [Entry] to [Place] (optional: at ${unitShort} N)`,
      example: `move ${nameA} to ${placeName}`,
      template: 'move ',
      description: 'Logs a location change using your Location shortcut role.',
      sendsToInbox: true,
      keywords: ['move', 'travel', 'go', 'location', 'place'],
    },
    {
      id: 'create_entry',
      category: 'edit',
      title: 'Create a new entry',
      pattern: 'create [Kind] [Name]',
      example: `create ${kindName} New ${kindName}`,
      template: `create ${kindName} `,
      description: 'Drafts a new entry of any configured Kind for Inbox approval.',
      sendsToInbox: true,
      keywords: ['create', 'new', 'add', 'entry', 'character', 'item'],
    },
    {
      id: 'alias_entry',
      category: 'edit',
      title: 'Add an alias or nickname',
      pattern: 'alias [Entry] as [Alias Name]',
      example: `alias ${nameA} as The Shadow`,
      template: 'alias ',
      description: 'Adds a searchable alternate name or title to an existing entry.',
      sendsToInbox: true,
      keywords: ['alias', 'nickname', 'aka', 'title', 'name'],
    },
    {
      id: 'unlink_entries',
      category: 'edit',
      title: 'Disconnect two entries',
      pattern: 'unlink [Entry A] from [Entry B]',
      example: `unlink ${nameA} from ${nameB}`,
      template: 'unlink ',
      description: 'Ends active links between two entries at the chosen chapter.',
      sendsToInbox: true,
      keywords: ['unlink', 'disconnect', 'remove', 'end', 'break'],
    },
    {
      id: 'merge_entries',
      category: 'edit',
      title: 'Merge duplicate entries',
      pattern: 'merge [Absorbed Entry] into [Main Entry]',
      example: `merge ${nameB} into ${nameA}`,
      template: 'merge ',
      description: 'Combines two entries into one while preserving links and aliases.',
      sendsToInbox: true,
      keywords: ['merge', 'combine', 'duplicate', 'absorb'],
    },

    // BULK GROUP ACTIONS
    {
      id: 'bulk_move',
      category: 'bulk',
      title: 'Move everyone in a group',
      pattern: `move everyone in [Group] to [Place] at ${unitShort} [N]`,
      example: `move everyone in ${groupName} to ${placeName}`,
      template: 'move everyone in ',
      description: 'Generates MOVE formulas for every active member of a group in one step.',
      sendsToInbox: true,
      keywords: ['bulk', 'everyone', 'group', 'move', 'all', 'faction', 'travel'],
    },
    {
      id: 'bulk_mark',
      category: 'bulk',
      title: 'Mark everyone in a group with a status',
      pattern: 'mark everyone in [Group] as [Status]',
      example: `mark everyone in ${groupName} as ${fieldVal}`,
      template: 'mark everyone in ',
      description: 'Updates the status field across every member of a group at once.',
      sendsToInbox: true,
      keywords: ['bulk', 'everyone', 'mark', 'status', 'group', 'all'],
    },
    {
      id: 'bulk_add',
      category: 'bulk',
      title: 'Add multiple entries to a group',
      pattern: 'add [Entry A], [Entry B] to [Group]',
      example: `add ${nameA}, ${nameB} to ${groupName}`,
      template: 'add ',
      description: 'Joins a comma-separated list of entries into a group in one proposal.',
      sendsToInbox: true,
      keywords: ['bulk', 'add', 'join', 'group', 'multiple', 'members'],
    },
  ];
}
