/**
 * AI Dump v3 Pipeline (Amendment A11)
 * - Multi-unit chapter splitter (10+ heading styles)
 * - Dynamic prompt template builder with live placeholders & neutral story-derived few-shot examples
 * - Full-bulk entry serializer with Names / Facts / Full detail levels & token budget management
 * - Evidence verification engine (contiguous substring + 90% token match + context highlighter)
 * Zero default kind/relation literals.
 */
import type {
  CompiledStoryIndex,
  Entry,
  EntryDetailLevel,
  Kind,
  RelationType,
  Story,
  UnitNumber,
} from '../types/chronicle';
import {
  formatReference,
  normalizeForEvidence,
  quoteString,
} from './normalize';
import { FUNCTION_REGISTRY } from './registry';
import { getActiveLinks, getVisibleEntrySnapshots } from './storyIndex';

export interface SplitUnitChunk {
  id: string;
  chapter: UnitNumber;
  detectedHeading: string;
  text: string;
  wordCount: number;
}

export interface EvidenceVerificationResult {
  status: 'verified' | 'unverified' | 'no_evidence' | 'not_required';
  quote?: string;
  matchScore: number;
  contextSnippet?: string;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Multi-Unit Splitter supporting 10+ heading styles (A11.8):
 * "Chapter 12", "Chapter 12: Title", "Ch. 12", "Episode 12", "Session 12",
 * "Part 12", "# Chapter 12", bare number lines ("12"), "12 - Title", dashed separators ("---").
 */
export function splitMultiUnitText(
  rawText: string,
  startChapter: UnitNumber,
  unitSingular: string,
): SplitUnitChunk[] {
  const text = rawText.trim();
  if (!text) return [];

  const lines = text.split(/\r?\n/);
  const escapedUnit = unitSingular.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const headingPatterns = [
    new RegExp(`^#{0,3}\\s*(?:${escapedUnit}|chapter|ch\\.?|episode|ep\\.?|session|sess\\.?|part|issue)\\s+(\\d+(?:\\.\\d+)?)(?:\\s*[:\\-—.]\\s*(.*))?$`, 'i'),
    /^(\d+(?:\.\d+)?)\s*[:\-—]\s+(.+)$/,
    /^(\d+(?:\.\d+)?)$/,
    /^[-=*]{3,}\s*$/,
  ];

  const splits: Array<{ lineIdx: number; chapter: UnitNumber; heading: string }> = [];
  let nextInferredChapter = startChapter;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;

    // Pattern 1: Named unit heading
    const m1 = trimmed.match(headingPatterns[0]);
    if (m1) {
      const ch = Number(m1[1]);
      if (!Number.isNaN(ch)) {
        splits.push({ lineIdx: i, chapter: ch, heading: trimmed });
        nextInferredChapter = Math.floor(ch) + 1;
        continue;
      }
    }

    // Pattern 2: "12: Title" or "12 - Title"
    const m2 = trimmed.match(headingPatterns[1]);
    if (m2 && trimmed.length <= 120) {
      const ch = Number(m2[1]);
      if (!Number.isNaN(ch)) {
        splits.push({ lineIdx: i, chapter: ch, heading: trimmed });
        nextInferredChapter = Math.floor(ch) + 1;
        continue;
      }
    }

    // Pattern 3: Bare number line surrounded by blank lines or start of doc
    const m3 = trimmed.match(headingPatterns[2]);
    if (m3 && (i === 0 || lines[i - 1].trim() === '') && (i === lines.length - 1 || lines[i + 1].trim() === '')) {
      const ch = Number(m3[1]);
      if (!Number.isNaN(ch)) {
        splits.push({ lineIdx: i, chapter: ch, heading: `${unitSingular} ${ch}` });
        nextInferredChapter = Math.floor(ch) + 1;
        continue;
      }
    }

    // Pattern 4: Dashed separator (only if we already have text before it and after it)
    if (headingPatterns[3].test(trimmed) && i > 0 && i < lines.length - 1) {
      if (splits.length === 0) {
        splits.push({ lineIdx: 0, chapter: startChapter, heading: `${unitSingular} ${startChapter}` });
        nextInferredChapter = Math.floor(startChapter) + 1;
      }
      splits.push({
        lineIdx: i + 1,
        chapter: nextInferredChapter,
        heading: `${unitSingular} ${nextInferredChapter}`,
      });
      nextInferredChapter++;
    }
  }

  if (splits.length === 0) {
    const words = text.split(/\s+/).filter(Boolean).length;
    return [
      {
        id: `chunk_${startChapter}_0`,
        chapter: startChapter,
        detectedHeading: `${unitSingular} ${startChapter}`,
        text,
        wordCount: words,
      },
    ];
  }

  const units: SplitUnitChunk[] = [];
  for (let s = 0; s < splits.length; s++) {
    const cur = splits[s];
    const nextLine = s + 1 < splits.length ? splits[s + 1].lineIdx : lines.length;
    const body = lines.slice(cur.lineIdx, nextLine).join('\n').trim();
    if (!body) continue;

    // Split very long units (> 6000 words) on paragraph boundaries
    const words = body.split(/\s+/).filter(Boolean);
    if (words.length <= 6000) {
      units.push({
        id: `chunk_${cur.chapter}_${s}`,
        chapter: cur.chapter,
        detectedHeading: cur.heading,
        text: body,
        wordCount: words.length,
      });
    } else {
      const paras = body.split(/\n\s*\n/);
      let buf: string[] = [];
      let bufWords = 0;
      let part = 1;
      for (const p of paras) {
        const pw = p.split(/\s+/).filter(Boolean).length;
        if (bufWords + pw > 5500 && buf.length > 0) {
          units.push({
            id: `chunk_${cur.chapter}_${s}_p${part}`,
            chapter: cur.chapter,
            detectedHeading: `${cur.heading} (Part ${part})`,
            text: buf.join('\n\n'),
            wordCount: bufWords,
          });
          buf = [];
          bufWords = 0;
          part++;
        }
        buf.push(p);
        bufWords += pw;
      }
      if (buf.length > 0) {
        units.push({
          id: `chunk_${cur.chapter}_${s}_p${part}`,
          chapter: cur.chapter,
          detectedHeading: `${cur.heading} (Part ${part})`,
          text: buf.join('\n\n'),
          wordCount: bufWords,
        });
      }
    }
  }

  return units;
}

/**
 * Generates the default editable prompt template with live placeholders (A11.4, A11.6).
 */
export function buildDefaultPromptTemplate(story: Story): string {
  const unit = story.vocabulary.unitSingular.toLowerCase();
  const evidenceLine = story.aiSettings.evidenceRequired
    ? `- Every formula EXCEPT CHAPTER, SEEN, and NOTE MUST end with a trailing verbatim evidence quote of 3 to 14 words copied from the ${unit} text: // "exact short quote".\n`
    : '';
  const theoryLine = story.features.theories
    ? `- Prefix with MAYBE only when the text itself explicitly speculates or hedges.\n`
    : `- Do NOT use MAYBE.\n`;
  const journalLine = story.features.journal
    ? `- Write exactly one CHAPTER("title", summary: "one sentence") per ${unit}.\n`
    : '';

  return [
    `You convert ${unit} text into canonical Chronicle tracking formulas.`,
    `RULES:`,
    `- Output ONLY canonical formulas, one per line. No markdown fences, no commentary.`,
    `- Start with the ${unit} marker: {CHAPTER}:`,
    `- Use ONLY facts stated directly in the provided text. Never use outside knowledge of this book, series, or author.`,
    `- Reuse listed entries under EXISTING ENTRIES verbatim. Never re-propose an entry or active fact already listed there.`,
    `- Create a new entry only when the text introduces something not already listed.`,
    `- Prefer a concise set of meaningful story changes over exhaustive trivia. If unsure, write NOTE(ref, "...") instead of guessing.`,
    evidenceLine.trimEnd(),
    theoryLine.trimEnd(),
    journalLine.trimEnd(),
    `- Write one SEEN(...) listing named entries that appear in the ${unit}.`,
    ``,
    `FORMULA REFERENCE:`,
    `{FORMULA_REFERENCE}`,
    ``,
    `STORY GUIDANCE:`,
    `{AI_NOTES}`,
    ``,
    `KINDS:`,
    `{KINDS}`,
    ``,
    `RELATION TYPES:`,
    `{RELATIONS}`,
    ``,
    `EXAMPLES:`,
    `{FEWSHOT}`,
    ``,
    `EXISTING ENTRIES (as of {CHAPTER}):`,
    `{ENTRIES}`,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildFormulaReferenceBlock(story: Story, kinds: Kind[]): string {
  const hasTimeline = kinds.some((k) => k.isTimeline);
  return FUNCTION_REGISTRY.filter((fn) => {
    if (!fn.allowedInAiDump) return false;
    if (fn.requiredFeature && !story.features[fn.requiredFeature]) return false;
    if (fn.requiredRole && !story.roleMap[fn.requiredRole]) return false;
    if (fn.requiresTimelineKind && !hasTimeline) return false;
    return true;
  })
    .map((fn) => `- ${fn.signature} — ${fn.description}`)
    .join('\n');
}

export function buildKindsBlock(kinds: Kind[]): string {
  if (kinds.length === 0) return '(No kinds configured)';
  return kinds
    .map((k) => {
      const caps = [
        k.isGroup ? 'groups others' : null,
        k.linkable ? 'linkable' : 'non-linkable tag',
        k.isTimeline ? 'timeline' : null,
      ]
        .filter(Boolean)
        .join(', ');
      const activeFields = k.fields
        .filter((f) => !f.archived)
        .map((f) => {
          const choices = f.choices.length > 0 ? ` [${f.choices.map((c) => c.value).join('|')}]` : '';
          return `${f.label}(${f.type}${choices})`;
        })
        .join(', ');
      return `${k.sigil} ${k.name} (${caps})${activeFields ? ` | fields: ${activeFields}` : ''}${k.aiHint ? ` | note: ${k.aiHint}` : ''}`;
    })
    .join('\n');
}

export function buildRelationsBlock(story: Story, relationTypes: RelationType[]): string {
  const active = relationTypes.filter((r) => !r.archived);
  if (active.length === 0) return '(No relation types configured)';
  const roleByRelId = new Map<string, string>();
  for (const [role, rid] of Object.entries(story.roleMap)) {
    if (rid) roleByRelId.set(rid, role);
  }
  return active
    .map((r) => {
      const dir = r.directed ? `directed (reverse: ${r.reverseName})` : 'symmetric';
      const role = roleByRelId.get(r.id);
      return `- "${r.name}" (${dir}${role ? `, role: ${role}` : ''})${r.aiHint ? ` — ${r.aiHint}` : ''}`;
    })
    .join('\n');
}

/**
 * Generates two neutral invented few-shot examples using THIS story's actual kinds, sigils, fields, and relations.
 */
export function buildFewShotBlock(story: Story, kinds: Kind[], relationTypes: RelationType[]): string {
  const firstKind = kinds.find((k) => k.linkable && !k.isTimeline) ?? kinds[0];
  if (!firstKind) return '(Add kinds to generate examples)';
  const groupKind = kinds.find((k) => k.isGroup);
  const firstRel = relationTypes.find((r) => !r.archived && r.id !== story.roleMap.participation);
  const firstField = firstKind.fields.find((f) => !f.archived && f.choices.length > 0);
  const ev = story.aiSettings.evidenceRequired;

  const aRef = formatReference(firstKind.sigil, 'Ana');
  const bRef = formatReference(firstKind.sigil, 'Boris');
  const lines: string[] = [];

  lines.push(`Excerpt 1: "Ana met Boris by the stone quay and vowed to work together."`);
  lines.push(`Output:`);
  lines.push(`1:`);
  if (story.features.journal) {
    lines.push(`CHAPTER("Meeting at the Quay", summary: "Ana and Boris form a pact.")`);
  }
  lines.push(`SEEN(${aRef}, ${bRef})`);
  if (firstRel && firstRel.id !== story.roleMap.membership) {
    lines.push(
      `LINK(${aRef}, ${quoteString(firstRel.name)}, ${bRef})${ev ? ' // "vowed to work together"' : ''}`,
    );
  } else {
    lines.push(`NEW(${aRef}, "Met Boris by the stone quay")${ev ? ' // "Ana met Boris by the stone quay"' : ''}`);
  }

  lines.push(``);
  if (groupKind && story.roleMap.membership) {
    const gRef = formatReference(groupKind.sigil, 'HarborWatch');
    lines.push(`Excerpt 2: "Boris officially joined HarborWatch as a scout."`);
    lines.push(`Output:`);
    lines.push(`2:`);
    lines.push(`SEEN(${bRef}, ${gRef})`);
    lines.push(`JOIN(${bRef}, ${gRef}, as: "Scout")${ev ? ' // "officially joined HarborWatch as a scout"' : ''}`);
  } else if (firstField) {
    const sampleVal = firstField.choices[0].value;
    lines.push(`Excerpt 2: "Ana's ${firstField.label.toLowerCase()} changed to ${sampleVal}."`);
    lines.push(`Output:`);
    lines.push(`2:`);
    lines.push(`SEEN(${aRef})`);
    lines.push(
      `SET(${aRef}, ${firstField.label}, ${quoteString(sampleVal)})${ev ? ` // "changed to ${sampleVal}"` : ''}`,
    );
  } else {
    lines.push(`Excerpt 2: "Boris carried a weathered brass compass."`);
    lines.push(`Output:`);
    lines.push(`2:`);
    lines.push(`NOTE(${bRef}, "Carries a weathered brass compass.")`);
  }

  return lines.join('\n');
}

/**
 * Serializes ALL existing entries at or before `chapter` (no spoilers!) with automatic detail-level budget check (A11.5).
 */
export function buildEntriesBulkBlock(
  story: Story,
  kinds: Kind[],
  relationTypes: RelationType[],
  entries: Entry[],
  index: CompiledStoryIndex,
  chapter: UnitNumber,
  pendingNewEntries: Array<{ sigil: string; kindName: string; name: string }> = [],
): { text: string; usedLevel: EntryDetailLevel; entryCount: number; overBudget: boolean } {
  const snapshots = getVisibleEntrySnapshots(index, entries, kinds, chapter);
  const relsById = new Map(relationTypes.map((r) => [r.id, r]));
  const entriesById = new Map(entries.map((e) => [e.id, e]));
  const kindsById = new Map(kinds.map((k) => [k.id, k]));
  const activeLinks = getActiveLinks(index, chapter);

  const linksByFrom = new Map<string, typeof activeLinks>();
  for (const l of activeLinks) {
    const arr = linksByFrom.get(l.fromId) ?? [];
    arr.push(l);
    linksByFrom.set(l.fromId, arr);
  }

  const formatLine = (snap: (typeof snapshots)[number], level: EntryDetailLevel): string => {
    const ref = formatReference(snap.kind.sigil, snap.entry.name);
    const parts: string[] = [ref, snap.kind.name];
    if (snap.aliases.length > 0) {
      parts.push(`aka ${snap.aliases.map((a) => a.name).join(', ')}`);
    }
    if (level === 'facts' || level === 'full') {
      if (snap.status) parts.push(`status ${snap.status}`);
      for (const f of snap.kind.fields) {
        if (f.archived || f.id === snap.kind.statusFieldId) continue;
        const fv = snap.fields[f.id];
        if (fv) parts.push(`${f.label} ${fv.value}`);
      }
      const outLinks = (linksByFrom.get(snap.entry.id) ?? []).slice(0, 4);
      for (const l of outLinks) {
        const rel = relsById.get(l.relationTypeId);
        const target = entriesById.get(l.toId);
        const tKind = target ? kindsById.get(target.kindId) : null;
        if (rel && target && tKind) {
          parts.push(`${rel.name} ${formatReference(tKind.sigil, target.name)}${l.role ? ` (${l.role})` : ''}`);
        }
      }
    }
    if (level === 'full' && snap.summary) {
      parts.push(snap.summary.slice(0, 100));
    }
    return parts.join(' | ');
  };

  const pendingLines = pendingNewEntries.map((p) => `${formatReference(p.sigil, p.name)} | ${p.kindName} (new)`);
  const levelsOrder: EntryDetailLevel[] =
    story.aiSettings.entryDetailLevel === 'full'
      ? ['full', 'facts', 'names']
      : story.aiSettings.entryDetailLevel === 'facts'
        ? ['facts', 'names']
        : ['names'];

  const budget = story.aiSettings.tokenBudget || 12000;

  for (const level of levelsOrder) {
    const lines = [...snapshots.map((s) => formatLine(s, level)), ...pendingLines];
    const block = lines.length > 0 ? lines.join('\n') : '(No existing entries yet)';
    if (estimateTokens(block) <= budget) {
      return { text: block, usedLevel: level, entryCount: snapshots.length, overBudget: false };
    }
  }

  // Names alone exceeded budget — never drop silently; return full names + warn
  const namesLines = [...snapshots.map((s) => formatLine(s, 'names')), ...pendingLines];
  return {
    text: namesLines.join('\n'),
    usedLevel: 'names',
    entryCount: snapshots.length,
    overBudget: true,
  };
}

/**
 * Expands the active (custom or default) prompt template into the exact system + user prompts sent to Gemini.
 */
export function expandDumpPrompt(
  story: Story,
  kinds: Kind[],
  relationTypes: RelationType[],
  entries: Entry[],
  index: CompiledStoryIndex,
  chapter: UnitNumber,
  chapterText: string,
  pendingNewEntries: Array<{ sigil: string; kindName: string; name: string }> = [],
): {
  systemPrompt: string;
  userPrompt: string;
  usedDetailLevel: EntryDetailLevel;
  entryCount: number;
  overBudget: boolean;
  tokenEstimate: number;
  missingPlaceholders: string[];
} {
  const template = story.aiPromptTemplate ?? buildDefaultPromptTemplate(story);
  const formulaRef = buildFormulaReferenceBlock(story, kinds);
  const kindsBlock = buildKindsBlock(kinds);
  const relsBlock = buildRelationsBlock(story, relationTypes);
  const fewShot = buildFewShotBlock(story, kinds, relationTypes);
  const entriesBulk = buildEntriesBulkBlock(
    story,
    kinds,
    relationTypes,
    entries,
    index,
    chapter,
    pendingNewEntries,
  );

  const missingPlaceholders: string[] = [];
  if (!template.includes('{ENTRIES}')) missingPlaceholders.push('{ENTRIES}');
  if (!template.includes('{FORMULA_REFERENCE}')) missingPlaceholders.push('{FORMULA_REFERENCE}');

  const systemPrompt = template
    .replace(/\{FORMULA_REFERENCE\}/g, formulaRef)
    .replace(/\{KINDS\}/g, kindsBlock)
    .replace(/\{RELATIONS\}/g, relsBlock)
    .replace(/\{AI_NOTES\}/g, story.aiNotes || '(None)')
    .replace(/\{FEWSHOT\}/g, fewShot)
    .replace(/\{ENTRIES\}/g, entriesBulk.text)
    .replace(/\{CHAPTER\}/g, String(chapter));

  const userPrompt = `${story.vocabulary.unitSingular.toUpperCase()} ${chapter} TEXT:\n${chapterText}`;

  return {
    systemPrompt,
    userPrompt,
    usedDetailLevel: entriesBulk.usedLevel,
    entryCount: entriesBulk.entryCount,
    overBudget: entriesBulk.overBudget,
    tokenEstimate: estimateTokens(systemPrompt + '\n' + userPrompt),
    missingPlaceholders,
  };
}

/**
 * Verifies an AI-proposed verbatim quote against the pasted chapter text (A11.7).
 * Allows exact contiguous normalized match OR >= 90% contiguous token-window match.
 */
export function verifyEvidenceQuote(
  quote: string | undefined,
  chapterText: string,
  opNames: string[],
  evidenceRequired: boolean,
): EvidenceVerificationResult {
  const exemptOps = new Set(['CHAPTER', 'SEEN', 'NOTE']);
  if (!evidenceRequired || (opNames.length > 0 && opNames.every((o) => exemptOps.has(o)))) {
    return { status: 'not_required', quote, matchScore: 1 };
  }

  if (!quote || quote.trim().length === 0) {
    return { status: 'no_evidence', matchScore: 0 };
  }

  const normQuote = normalizeForEvidence(quote);
  const normSource = normalizeForEvidence(chapterText);
  if (!normQuote) {
    return { status: 'no_evidence', matchScore: 0 };
  }

  // Fast path: exact contiguous normalized substring
  if (normSource.includes(normQuote)) {
    const snippet = extractContextSnippet(chapterText, quote);
    return { status: 'verified', quote, matchScore: 1, contextSnippet: snippet };
  }

  // Fuzzy 90% token window match
  const qTokens = normQuote.split(' ').filter(Boolean);
  const sTokens = normSource.split(' ').filter(Boolean);
  if (qTokens.length === 0 || sTokens.length === 0) {
    return { status: 'unverified', quote, matchScore: 0 };
  }

  let bestScore = 0;
  let bestStartToken = 0;
  const winLen = qTokens.length;

  for (let i = 0; i <= sTokens.length - winLen; i++) {
    let matches = 0;
    for (let j = 0; j < winLen; j++) {
      if (sTokens[i + j] === qTokens[j]) matches++;
    }
    const score = matches / winLen;
    if (score > bestScore) {
      bestScore = score;
      bestStartToken = i;
      if (bestScore >= 1) break;
    }
  }

  if (bestScore >= 0.9) {
    const approxPhrase = sTokens.slice(bestStartToken, bestStartToken + winLen).join(' ');
    return {
      status: 'verified',
      quote,
      matchScore: bestScore,
      contextSnippet: extractContextSnippet(chapterText, approxPhrase),
    };
  }

  return { status: 'unverified', quote, matchScore: bestScore };
}

function extractContextSnippet(source: string, quote: string): string {
  const lowerSrc = source.toLowerCase();
  const firstWords = quote.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/).slice(0, 3).join(' ');
  const idx = firstWords ? lowerSrc.indexOf(firstWords) : -1;
  if (idx < 0) return source.slice(0, 180) + (source.length > 180 ? '...' : '');
  const start = Math.max(0, idx - 80);
  const end = Math.min(source.length, idx + quote.length + 100);
  return `${start > 0 ? '...' : ''}${source.slice(start, end).trim()}${end < source.length ? '...' : ''}`;
}
