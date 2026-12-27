/**
 * Chronicle Formula Engine v3 (Amendments A1, A5, A7, A8, A9)
 * - Error-tolerant statement splitter with evidence comment extraction (`// "quote"`)
 * - Sigil-less Name Matcher pre-pass (A7.4, typed text only)
 * - Canonical parser + Quick-line compiler (Q9, Q7, Q1, Q4, Q5, Q2, Q3, Q6, Q8)
 * - Configuration-driven Resolver & Validator (zero default kind/relation literals!)
 * - Atomic Batch Executor with statement replacement, dependency checks, undo, and soft-delete bin.
 */
import type {
  Certainty,
  ChronicleDatabase,
  CompiledStoryIndex,
  Diagnostic,
  Entry,
  ExecutionPlan,
  Kind,
  KindField,
  LogOp,
  OpSource,
  PlannedNewRelation,
  PlannedStatement,
  PlannedStubEntry,
  RelationType,
  RoleName,
  Story,
  UnitNumber,
} from '../types/chronicle';
import {
  createId,
  formatReference,
  isBareNameChar,
  isFuzzyNameMatch,
  isLetter,
  levenshtein,
  normalizeName,
  normalizePhrase,
  normalizeSmartQuotes,
  quoteString,
  stripPhrasePreposition,
} from './normalize';
import { FUNCTION_MAP, FUNCTION_REGISTRY } from './registry';
import {
  buildStoryIndex,
  getActiveLinks,
  getEntryNameAt,
  getEntrySnapshot,
  getGroupAncestors,
  getVisibleEntrySnapshots,
} from './storyIndex';

export interface ParseContext {
  story: Story;
  kinds: Kind[];
  relationTypes: RelationType[];
  entries: Entry[];
  index: CompiledStoryIndex;
  defaultChapter: UnitNumber;
  allowSigilLess?: boolean;
  acknowledgedRelations?: Set<string>;
}

interface RawStatementChunk {
  index: number;
  raw: string;
  code: string;
  evidence?: string;
  startOffset: number;
  endOffset: number;
}

/**
 * Splits multi-line / semicolon-separated formula input while respecting quotes
 * and capturing trailing `// "evidence quote"` comments.
 */
export function splitStatements(input: string): RawStatementChunk[] {
  const normalized = normalizeSmartQuotes(input);
  const chunks: RawStatementChunk[] = [];
  const lines = normalized.split(/\r?\n/);
  let offset = 0;

  for (const line of lines) {
    const lineStart = offset;
    offset += line.length + 1;

    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.startsWith('//')) continue;

    // Extract trailing // comment outside quotes
    let inQuotes = false;
    let commentIdx = -1;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          i++;
          continue;
        }
        inQuotes = !inQuotes;
      } else if (!inQuotes && ch === '/' && line[i + 1] === '/') {
        commentIdx = i;
        break;
      }
    }

    let body = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
    let lineEvidence: string | undefined;
    if (commentIdx >= 0) {
      const commentBody = line.slice(commentIdx + 2).trim();
      const evMatch = commentBody.match(/^"((?:[^"]|"")*)"$/);
      if (evMatch) {
        lineEvidence = evMatch[1].replace(/""/g, '"').trim();
      }
    }

    // Split body on semicolons outside quotes/brackets
    let partStart = 0;
    inQuotes = false;
    let bracketDepth = 0;
    let parenDepth = 0;
    const parts: Array<{ text: string; relStart: number; relEnd: number }> = [];

    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === '"') {
        if (inQuotes && body[i + 1] === '"') {
          i++;
          continue;
        }
        inQuotes = !inQuotes;
      } else if (!inQuotes) {
        if (ch === '[') bracketDepth++;
        else if (ch === ']' && bracketDepth > 0) bracketDepth--;
        else if (ch === '(') parenDepth++;
        else if (ch === ')' && parenDepth > 0) parenDepth--;
        else if (ch === ';' && bracketDepth === 0 && parenDepth === 0) {
          parts.push({ text: body.slice(partStart, i), relStart: partStart, relEnd: i });
          partStart = i + 1;
        }
      }
    }
    parts.push({ text: body.slice(partStart), relStart: partStart, relEnd: body.length });

    for (let pIdx = 0; pIdx < parts.length; pIdx++) {
      const p = parts[pIdx];
      const code = p.text.trim();
      if (!code) continue;
      chunks.push({
        index: chunks.length,
        raw: pIdx === parts.length - 1 && lineEvidence ? `${code} // ${quoteString(lineEvidence)}` : code,
        code,
        evidence: pIdx === parts.length - 1 ? lineEvidence : undefined,
        startOffset: lineStart + p.relStart,
        endOffset: lineStart + p.relEnd,
      });
    }
  }

  return chunks;
}

// Token types for canonical and quick-line parsing
export type TokenKind =
  | 'REF'
  | 'STRING'
  | 'NUMBER'
  | 'WORD'
  | 'SYMBOL'
  | 'LPAREN'
  | 'RPAREN'
  | 'COMMA'
  | 'COLON'
  | 'DOT'
  | 'PLUS'
  | 'MINUS'
  | 'EQ'
  | 'PLUSEQ'
  | 'MINUSEQ';

export interface Token {
  kind: TokenKind;
  value: string;
  sigil?: string;
  raw: string;
  start: number;
  end: number;
}

export function tokenizeStatement(code: string, sigils: Set<string>): Token[] {
  const tokens: Token[] = [];
  const chars = Array.from(code);
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // String literal
    if (ch === '"') {
      const start = i;
      i++;
      let val = '';
      while (i < chars.length) {
        if (chars[i] === '"') {
          if (chars[i + 1] === '"') {
            val += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        val += chars[i];
        i++;
      }
      tokens.push({ kind: 'STRING', value: val, raw: chars.slice(start, i).join(''), start, end: i });
      continue;
    }

    // Reference starting with a configured sigil at token boundary
    const prev = i === 0 ? '' : chars[i - 1];
    const atBoundary = i === 0 || /[\s(,;:+=-]/.test(prev);
    if (sigils.has(ch) && atBoundary && i + 1 < chars.length) {
      const next = chars[i + 1];
      if (next === '[') {
        const start = i;
        let j = i + 2;
        while (j < chars.length && chars[j] !== ']') j++;
        if (j < chars.length && chars[j] === ']') {
          const name = chars.slice(i + 2, j).join('').trim();
          tokens.push({
            kind: 'REF',
            sigil: ch,
            value: name,
            raw: chars.slice(start, j + 1).join(''),
            start,
            end: j + 1,
          });
          i = j + 1;
          continue;
        }
      } else if (next === '"') {
        const start = i;
        let j = i + 2;
        let name = '';
        while (j < chars.length) {
          if (chars[j] === '"') {
            if (chars[j + 1] === '"') {
              name += '"';
              j += 2;
              continue;
            }
            j++;
            break;
          }
          name += chars[j];
          j++;
        }
        tokens.push({
          kind: 'REF',
          sigil: ch,
          value: name.trim(),
          raw: chars.slice(start, j).join(''),
          start,
          end: j,
        });
        i = j;
        continue;
      } else if (isLetter(next)) {
        const start = i;
        let j = i + 1;
        while (j < chars.length && isBareNameChar(chars[j])) j++;
        const name = chars.slice(i + 1, j).join('');
        tokens.push({
          kind: 'REF',
          sigil: ch,
          value: name,
          raw: chars.slice(start, j).join(''),
          start,
          end: j,
        });
        i = j;
        continue;
      }
    }

    // Two-character operators
    if (ch === '+' && chars[i + 1] === '=') {
      tokens.push({ kind: 'PLUSEQ', value: '+=', raw: '+=', start: i, end: i + 2 });
      i += 2;
      continue;
    }
    if (ch === '-' && chars[i + 1] === '=') {
      tokens.push({ kind: 'MINUSEQ', value: '-=', raw: '-=', start: i, end: i + 2 });
      i += 2;
      continue;
    }

    // Single-character punctuation
    if (ch === '(') {
      tokens.push({ kind: 'LPAREN', value: '(', raw: '(', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'RPAREN', value: ')', raw: ')', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'COMMA', value: ',', raw: ',', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({ kind: 'COLON', value: ':', raw: ':', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === '.') {
      tokens.push({ kind: 'DOT', value: '.', raw: '.', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === '+') {
      tokens.push({ kind: 'PLUS', value: '+', raw: '+', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === '-') {
      tokens.push({ kind: 'MINUS', value: '-', raw: '-', start: i, end: i + 1 });
      i++;
      continue;
    }
    if (ch === '=') {
      tokens.push({ kind: 'EQ', value: '=', raw: '=', start: i, end: i + 1 });
      i++;
      continue;
    }

    // Number (not immediately followed by a sigil like 5€)
    if (/\d/.test(ch)) {
      const start = i;
      let j = i;
      while (j < chars.length && /\d/.test(chars[j])) j++;
      if (chars[j] === '.' && j + 1 < chars.length && /\d/.test(chars[j + 1])) {
        j++;
        while (j < chars.length && /\d/.test(chars[j])) j++;
      }
      const raw = chars.slice(start, j).join('');
      tokens.push({ kind: 'NUMBER', value: raw, raw, start, end: j });
      i = j;
      continue;
    }

    // Word (bare identifier)
    if (isLetter(ch) || ch === '_') {
      const start = i;
      let j = i;
      while (j < chars.length && isBareNameChar(chars[j])) j++;
      const raw = chars.slice(start, j).join('');
      tokens.push({ kind: 'WORD', value: raw, raw, start, end: j });
      i = j;
      continue;
    }

    // Fallback symbol (such as an unknown sigil or standalone timeline sigil before string)
    tokens.push({ kind: 'SYMBOL', value: ch, raw: ch, start: i, end: i + 1 });
    i++;
  }

  return tokens;
}

// Parsed Canonical AST node
interface ParsedArg {
  kind: 'ref' | 'string' | 'number' | 'word' | 'named';
  value: string;
  sigil?: string;
  namedKey?: string;
  namedValueType?: 'ref' | 'string' | 'number' | 'word';
}

interface ParsedCall {
  fnName: string;
  maybe: boolean;
  args: ParsedArg[];
  chapterMarker?: UnitNumber;
  chapterTitle?: string;
}

/**
 * Sigil-less Name Matcher pre-pass (Amendment A7.4, typed text only).
 * Replaces exact longest runs of words matching existing entries/revealed aliases at `chapter`.
 */
function applySigilLessMatcher(
  code: string,
  chapter: UnitNumber,
  ctx: ParseContext,
  batchEntries: Array<{ id: string; kindId: string; name: string }>,
): { rewritten: string; ambiguous?: { term: string; candidates: string[] }; unknownHint?: string } {
  // Don't rewrite canonical function calls or chapter markers or lines already containing explicit sigils everywhere
  const trimmed = code.trim();
  if (/^=?\s*[A-Za-z_]+\s*\(/.test(trimmed) || /^(?:[A-Za-z]+\s+)?\d+(?:\.\d+)?\s*:/.test(trimmed)) {
    return { rewritten: code };
  }

  const kindsById = new Map(ctx.kinds.map((k) => [k.id, k]));
  const visible = getVisibleEntrySnapshots(ctx.index, ctx.entries, ctx.kinds, chapter);

  // Build normalized phrase -> list of { sigil, name, entryId }
  const lookup = new Map<string, Array<{ sigil: string; name: string; entryId: string }>>();
  const addEntryName = (norm: string, sigil: string, name: string, entryId: string) => {
    if (!norm) return;
    const arr = lookup.get(norm) ?? [];
    if (!arr.some((x) => x.entryId === entryId)) arr.push({ sigil, name, entryId });
    lookup.set(norm, arr);
  };

  for (const snap of visible) {
    addEntryName(normalizeName(snap.entry.name), snap.kind.sigil, snap.entry.name, snap.entry.id);
    for (const al of snap.aliases) {
      addEntryName(normalizeName(al.name), snap.kind.sigil, snap.entry.name, snap.entry.id);
    }
  }
  for (const b of batchEntries) {
    const k = kindsById.get(b.kindId);
    if (k) addEntryName(normalizeName(b.name), k.sigil, b.name, b.id);
  }

  // Split preserving quoted strings and already-sigiled tokens
  const sigilSet = new Set(ctx.kinds.map((k) => k.sigil));
  const reservedWords = new Set(['maybe', 'end', 'as', 'at', 'time', 'until', 'note', 'ctx', 'by']);
  const relWordSet = new Set<string>();
  for (const r of ctx.relationTypes) {
    if (r.archived) continue;
    for (const p of [r.name, r.reverseName, ...r.phrases]) {
      for (const w of normalizePhrase(p).split(' ')) {
        if (w) relWordSet.add(w);
      }
    }
  }

  // Segment text into protected spans (quoted strings, sigiled bracket refs, sigiled quoted refs) vs plain text
  const segments: Array<{ text: string; protected: boolean }> = [];
  let segStart = 0;
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    // Sigil + bracketed ref: @[Klein Moretti]
    if (sigilSet.has(ch) && code[i + 1] === '[') {
      const closeIdx = code.indexOf(']', i + 2);
      if (closeIdx >= 0) {
        if (i > segStart) segments.push({ text: code.slice(segStart, i), protected: false });
        segments.push({ text: code.slice(i, closeIdx + 1), protected: true });
        i = closeIdx + 1;
        segStart = i;
        continue;
      }
    }
    // Sigil + quoted ref: @"Klein Moretti"
    if (sigilSet.has(ch) && code[i + 1] === '"') {
      let j = i + 2;
      while (j < code.length) {
        if (code[j] === '"') {
          if (code[j + 1] === '"') {
            j += 2;
            continue;
          }
          j++;
          break;
        }
        j++;
      }
      if (i > segStart) segments.push({ text: code.slice(segStart, i), protected: false });
      segments.push({ text: code.slice(i, j), protected: true });
      i = j;
      segStart = i;
      continue;
    }
    // Plain quoted string: "Some text"
    if (ch === '"') {
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === '"') {
          if (code[j + 1] === '"') {
            j += 2;
            continue;
          }
          j++;
          break;
        }
        j++;
      }
      if (i > segStart) segments.push({ text: code.slice(segStart, i), protected: false });
      segments.push({ text: code.slice(i, j), protected: true });
      i = j;
      segStart = i;
      continue;
    }
    i++;
  }
  if (segStart < code.length) {
    segments.push({ text: code.slice(segStart), protected: false });
  }

  let ambiguous: { term: string; candidates: string[] } | undefined;
  let didRewriteBareName = false;
  let passedValueOperator = false;

  const rewritten = segments
    .map((seg) => {
      if (seg.protected) return seg.text;
      // Split by whitespace while keeping punctuation
      const words = seg.text.split(/(\s+)/);
      const out: string[] = [];
      let wi = 0;
      while (wi < words.length) {
        const w = words[wi];
        if (!w || /^\s+$/.test(w)) {
          out.push(w);
          wi++;
          continue;
        }
        // Once we cross an assignment/description operator (=, +=, -=, :), do not rewrite field values
        if (w === '=' || w === '+=' || w === '-=' || w === ':') {
          passedValueOperator = true;
          out.push(w);
          wi++;
          continue;
        }
        if (passedValueOperator) {
          out.push(w);
          wi++;
          continue;
        }
        // Skip if already starts with sigil, dot-field continuation (e.g. ".status"), or reserved keyword
        if (
          sigilSet.has(w[0]) ||
          w.startsWith('.') ||
          reservedWords.has(w.toLowerCase().replace(/:$/, ''))
        ) {
          out.push(w);
          wi++;
          continue;
        }
        // Try longest run up to 4 words
        let matched = false;
        for (let span = 4; span >= 1; span--) {
          const endIdx = wi + (span - 1) * 2;
          if (endIdx >= words.length) continue;
          const rawTokens: string[] = [];
          let validSpan = true;
          for (let k = wi; k <= endIdx; k += 2) {
            const tok = words[k];
            if (
              !tok ||
              sigilSet.has(tok[0]) ||
              tok.startsWith('.') ||
              tok === '=' ||
              tok === '+=' ||
              tok === '-=' ||
              tok === ':' ||
              reservedWords.has(tok.toLowerCase().replace(/:$/, ''))
            ) {
              validSpan = false;
              break;
            }
            rawTokens.push(tok);
          }
          if (!validSpan) continue;
          // Handle trailing `.field` or `:` on match
          let trailingSuffix = '';
          const lastTok = rawTokens[rawTokens.length - 1];
          const dotIdx = lastTok.indexOf('.');
          if (dotIdx > 0) {
            rawTokens[rawTokens.length - 1] = lastTok.slice(0, dotIdx);
            trailingSuffix = lastTok.slice(dotIdx);
          } else if (lastTok.endsWith(':') && lastTok.length > 1) {
            rawTokens[rawTokens.length - 1] = lastTok.slice(0, -1);
            trailingSuffix = ':';
          }
          const phrase = rawTokens.join(' ');
          const norm = normalizeName(phrase);
          const hits = lookup.get(norm);
          if (hits && hits.length > 0) {
            if (hits.length > 1) {
              ambiguous = { term: phrase, candidates: hits.map((h) => formatReference(h.sigil, h.name)) };
              out.push(w);
              wi++;
              matched = true;
              break;
            }
            out.push(`${formatReference(hits[0].sigil, hits[0].name)}${trailingSuffix}`);
            didRewriteBareName = true;
            wi = endIdx + 1;
            matched = true;
            break;
          }
        }
        if (!matched) {
          out.push(w);
          wi++;
        }
      }
      return out.join('');
    })
    .join('');

  // Only emit unknownHint when sigil-less matching actively rewrote a bare name (so explicit sigil syntax is never broken!)
  let unknownHint: string | undefined;
  if (didRewriteBareName && !passedValueOperator) {
    const checkToks = tokenizeStatement(rewritten, sigilSet);
    const hasOperator = checkToks.some(
      (t) => t.kind === 'EQ' || t.kind === 'PLUSEQ' || t.kind === 'MINUSEQ' || t.kind === 'COLON' || t.kind === 'DOT',
    );
    const hasRef = checkToks.some((t) => t.kind === 'REF');
    if (hasRef && !hasOperator) {
      let skipNext = false;
      for (const tok of checkToks) {
        if (skipNext) {
          skipNext = false;
          continue;
        }
        if (tok.kind === 'WORD') {
          const lower = tok.value.toLowerCase();
          if (reservedWords.has(lower)) {
            if (['as', 'note', 'at', 'time', 'when', 'until', 'ctx', 'by'].includes(lower)) {
              skipNext = true;
            }
            continue;
          }
          if (!relWordSet.has(lower) && /^[A-Z]/.test(tok.value)) {
            unknownHint = tok.value;
            break;
          }
        }
      }
    }
  }

  return { rewritten, ambiguous, unknownHint };
}

/**
 * Parses a single statement (Canonical first, then Quick Lines Q9, Q7, Q1, Q4, Q5, Q2, Q3, Q6, Q8).
 */
function parseSingleStatement(
  code: string,
  sigils: Set<string>,
  timelineSigil: string | null,
  unitShort: string,
  unitSingular: string,
  stmtIndex: number,
): { parsed?: ParsedCall; error?: Diagnostic } {
  const trimmed = code.trim();
  const makeErr = (errCode: string, headline: string, detail?: string, fixText?: string): Diagnostic => ({
    code: errCode,
    severity: 'error',
    headline,
    detail,
    statementIndex: stmtIndex,
    quickFixes: fixText
      ? [{ label: `Use ${fixText}`, kind: 'replace_text', payload: { replacement: fixText } }]
      : [],
  });

  // 1. Check leading prefix `maybe` or `end`
  let work = trimmed;
  let maybe = false;
  let isEndPrefix = false;

  if (/^maybe\s+/i.test(work)) {
    maybe = true;
    work = work.replace(/^maybe\s+/i, '').trim();
  }
  if (/^end\s+/i.test(work)) {
    isEndPrefix = true;
    work = work.replace(/^end\s+/i, '').trim();
  }

  // Strip optional leading `=`
  if (work.startsWith('=')) {
    work = work.slice(1).trim();
  }

  // 2. Check Canonical Call: WORD(...)
  const canonicalMatch = work.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*\(([\s\S]*)\)$/);
  if (canonicalMatch) {
    const fnName = canonicalMatch[1].toUpperCase();
    const inner = canonicalMatch[2];
    const spec = FUNCTION_MAP.get(fnName);
    if (!spec) {
      // Find closest function name
      let best: string | null = null;
      let bestDist = 4;
      for (const f of FUNCTION_REGISTRY) {
        const d = levenshtein(fnName, f.name);
        if (d < bestDist) {
          bestDist = d;
          best = f.name;
        }
      }
      return {
        error: makeErr(
          'E_UNKNOWN_FUNCTION',
          best ? `Unknown command "${fnName}". Did you mean ${best}?` : `Unknown command "${fnName}".`,
          `Supported commands: ${FUNCTION_REGISTRY.map((f) => f.name).join(', ')}`,
          best ? `${maybe ? 'MAYBE ' : ''}${best}(${inner})` : undefined,
        ),
      };
    }

    // Parse comma-separated arguments inside (...)
    const argTokens = tokenizeStatement(inner, sigils);
    const args: ParsedArg[] = [];
    let i = 0;

    while (i < argTokens.length) {
      if (argTokens[i].kind === 'COMMA') {
        i++;
        continue;
      }

      // Named argument: WORD : VALUE
      if (
        argTokens[i].kind === 'WORD' &&
        argTokens[i + 1]?.kind === 'COLON' &&
        argTokens[i + 2]
      ) {
        const key = argTokens[i].value.toLowerCase();
        const valTok = argTokens[i + 2];
        const valType =
          valTok.kind === 'REF'
            ? 'ref'
            : valTok.kind === 'STRING'
              ? 'string'
              : valTok.kind === 'NUMBER'
                ? 'number'
                : 'word';
        args.push({
          kind: 'named',
          namedKey: key,
          namedValueType: valType,
          value: valTok.value,
          sigil: valTok.sigil,
        });
        i += 3;
        if (argTokens[i]?.kind === 'COMMA') i++;
        continue;
      }

      const tok = argTokens[i];

      // Detect unbracketed multi-word reference like NEW(@Ash King) -> helpful E_SYNTAX!
      if (tok.kind === 'REF' && argTokens[i + 1]?.kind === 'WORD') {
        const extraWords = [tok.value];
        let j = i + 1;
        while (j < argTokens.length && argTokens[j].kind === 'WORD') {
          extraWords.push(argTokens[j].value);
          j++;
        }
        const suggestedRef = `${tok.sigil}[${extraWords.join(' ')}]`;
        return {
          error: makeErr(
            'E_SYNTAX',
            `Names with spaces need brackets: use ${suggestedRef}.`,
            `Spaces inside a reference require square brackets.`,
            `${fnName}(${inner.replace(`${tok.sigil}${extraWords.join(' ')}`, suggestedRef)})`,
          ),
        };
      }

      if (tok.kind === 'REF') {
        args.push({ kind: 'ref', value: tok.value, sigil: tok.sigil });
        i++;
      } else if (tok.kind === 'STRING') {
        args.push({ kind: 'string', value: tok.value });
        i++;
      } else if (tok.kind === 'NUMBER') {
        args.push({ kind: 'number', value: tok.value });
        i++;
      } else if (tok.kind === 'WORD') {
        // Multi-word bare phrase (e.g. LINK(@a, rival of, @b))
        const words = [tok.value];
        let j = i + 1;
        while (j < argTokens.length && argTokens[j].kind === 'WORD') {
          words.push(argTokens[j].value);
          j++;
        }
        args.push({ kind: 'word', value: words.join(' ') });
        i = j;
      } else if (tok.kind === 'SYMBOL' && argTokens[i + 1]?.kind === 'WORD') {
        return {
          error: makeErr(
            'E_UNKNOWN_SIGIL',
            `No kind in this story uses the sigil "${tok.value}".`,
            `Check Story Settings > Kinds to see your configured sigils.`,
          ),
        };
      } else {
        return {
          error: makeErr(
            'E_SYNTAX',
            `Unexpected "${tok.raw}" inside ${fnName}(...).`,
            `Expected: ${spec.signature}`,
          ),
        };
      }

      if (argTokens[i] && argTokens[i].kind !== 'COMMA') {
        return {
          error: makeErr(
            'E_SYNTAX',
            `Missing comma before "${argTokens[i].raw}" in ${fnName}(...).`,
            `Expected: ${spec.signature}`,
          ),
        };
      }
      if (argTokens[i]?.kind === 'COMMA') i++;
    }

    return { parsed: { fnName, maybe, args } };
  }

  // 3. Quick Lines (A7.6) in exact order: Q9, Q7, Q1, Q4, Q5, Q2, Q3, Q6, Q8

  // Q9: Chapter marker — [Ch|Unit] NUMBER : ["Title"]
  const chRegex = new RegExp(
    `^(?:(?:ch|${unitShort}|${unitSingular})\\.?\\s+)?(\\d+(?:\\.\\d+)?)\\s*:(?:\\s*"((?:[^"]|"")*)")?\\s*$`,
    'i',
  );
  const q9 = work.match(chRegex);
  if (q9 && !maybe && !isEndPrefix) {
    const num = Number(q9[1]);
    if (Number.isNaN(num) || num < 0) {
      return { error: makeErr('E_BAD_CHAPTER', `Invalid ${unitSingular.toLowerCase()} number "${q9[1]}".`) };
    }
    const title = q9[2] !== undefined ? q9[2].replace(/""/g, '"') : undefined;
    return {
      parsed: {
        fnName: 'CHAPTER_MARKER',
        maybe: false,
        args: [],
        chapterMarker: num,
        chapterTitle: title,
      },
    };
  }

  const toks = tokenizeStatement(work, sigils);
  if (toks.length === 0) {
    return { error: makeErr('E_SYNTAX', 'Empty statement.') };
  }

  // Q7: EVENTSIGIL STRING { REF } ["at" REF] ["time" STRING] ["until" NUMBER]
  const isQ7Symbol =
    timelineSigil &&
    toks[0].kind === 'SYMBOL' &&
    toks[0].value === timelineSigil &&
    toks[1]?.kind === 'STRING';
  const isQ7QuotedRef =
    timelineSigil &&
    toks[0].kind === 'REF' &&
    toks[0].sigil === timelineSigil &&
    toks[0].raw.startsWith(`${timelineSigil}"`) &&
    !(toks.length >= 2 && (toks[1].kind === 'COLON' || toks[1].kind === 'DOT'));

  if (isQ7Symbol || isQ7QuotedRef) {
    const titleVal = isQ7Symbol ? toks[1].value : toks[0].value;
    const args: ParsedArg[] = [{ kind: 'string', value: titleVal }];
    let i = isQ7Symbol ? 2 : 1;
    while (i < toks.length) {
      const t = toks[i];
      const nextStep = toks[i + 1]?.kind === 'COLON' ? 2 : 1;
      const valTok = toks[i + nextStep];
      if (t.kind === 'REF') {
        args.push({ kind: 'ref', value: t.value, sigil: t.sigil });
        i++;
      } else if (t.kind === 'WORD' && t.value.toLowerCase() === 'at' && valTok?.kind === 'REF') {
        args.push({ kind: 'named', namedKey: 'at', namedValueType: 'ref', value: valTok.value, sigil: valTok.sigil });
        i += nextStep + 1;
      } else if (
        t.kind === 'WORD' &&
        (t.value.toLowerCase() === 'time' || t.value.toLowerCase() === 'when') &&
        valTok?.kind === 'STRING'
      ) {
        args.push({ kind: 'named', namedKey: 'time', namedValueType: 'string', value: valTok.value });
        i += nextStep + 1;
      } else if (t.kind === 'WORD' && t.value.toLowerCase() === 'until' && valTok?.kind === 'NUMBER') {
        args.push({ kind: 'named', namedKey: 'until', namedValueType: 'number', value: valTok.value });
        i += nextStep + 1;
      } else if (t.kind === 'WORD' && t.value.toLowerCase() === 'note' && valTok?.kind === 'STRING') {
        args.push({ kind: 'named', namedKey: 'note', namedValueType: 'string', value: valTok.value });
        i += nextStep + 1;
      } else {
        return {
          error: makeErr(
            'E_SYNTAX',
            `Unexpected "${t.raw}" in event line.`,
            `Try: ${timelineSigil}"Event Title" @Participant at %Place`,
          ),
        };
      }
    }
    return { parsed: { fnName: 'EVENT', maybe, args } };
  }

  // Q1: [maybe] REF ":" STRING -> DESC(ref, "desc") if maybe, else NEW(ref, "desc") (which emits DESC for existing entries too)
  if (toks.length === 3 && toks[0].kind === 'REF' && toks[1].kind === 'COLON' && toks[2].kind === 'STRING') {
    return {
      parsed: {
        fnName: maybe ? 'DESC' : 'NEW',
        maybe,
        args: [
          { kind: 'ref', value: toks[0].value, sigil: toks[0].sigil },
          { kind: 'string', value: toks[2].value },
        ],
      },
    };
  }

  // Q4 & Q5: REF "." KEY ("=" | "+=" | "-=") VALUE
  if (
    toks.length >= 5 &&
    toks[0].kind === 'REF' &&
    toks[1].kind === 'DOT' &&
    toks[2].kind === 'WORD' &&
    (toks[3].kind === 'EQ' || toks[3].kind === 'PLUSEQ' || toks[3].kind === 'MINUSEQ')
  ) {
    const valToks = toks.slice(4);
    const valStr =
      valToks.length === 1 && (valToks[0].kind === 'STRING' || valToks[0].kind === 'NUMBER' || valToks[0].kind === 'REF')
        ? valToks[0].value
        : valToks.map((t) => t.value).join(' ');
    const valKind =
      valToks.length === 1 && valToks[0].kind === 'REF'
        ? 'ref'
        : valToks.length === 1 && valToks[0].kind === 'NUMBER'
          ? 'number'
          : 'string';

    const fnName = toks[3].kind === 'EQ' ? 'SET' : toks[3].kind === 'PLUSEQ' ? 'ADD' : 'DROP';
    return {
      parsed: {
        fnName,
        maybe,
        args: [
          { kind: 'ref', value: toks[0].value, sigil: toks[0].sigil },
          { kind: 'word', value: toks[2].value },
          { kind: valKind, value: valStr, sigil: valToks[0]?.sigil },
        ],
      },
    };
  }

  // Q2: [maybe] REF "+" REF ["as" STRING] ["note" STRING] -> JOIN
  if (
    toks.length >= 3 &&
    toks[0].kind === 'REF' &&
    toks[1].kind === 'PLUS' &&
    toks[2].kind === 'REF'
  ) {
    const args: ParsedArg[] = [
      { kind: 'ref', value: toks[0].value, sigil: toks[0].sigil },
      { kind: 'ref', value: toks[2].value, sigil: toks[2].sigil },
    ];
    let j = 3;
    while (j < toks.length) {
      const joinStep = toks[j + 1]?.kind === 'COLON' ? 2 : 1;
      const joinVal = toks[j + joinStep];
      if (toks[j].kind === 'WORD' && toks[j].value.toLowerCase() === 'as' && joinVal?.kind === 'STRING') {
        args.push({ kind: 'named', namedKey: 'as', namedValueType: 'string', value: joinVal.value });
        j += joinStep + 1;
      } else if (toks[j].kind === 'WORD' && toks[j].value.toLowerCase() === 'note' && joinVal?.kind === 'STRING') {
        args.push({ kind: 'named', namedKey: 'note', namedValueType: 'string', value: joinVal.value });
        j += joinStep + 1;
      } else {
        return { error: makeErr('E_SYNTAX', 'Expected: @Member +#Group [as "Role"] [note "Text"].') };
      }
    }
    return { parsed: { fnName: 'JOIN', maybe, args } };
  }

  // Q3: REF "-" REF -> LEAVE
  if (toks.length === 3 && toks[0].kind === 'REF' && toks[1].kind === 'MINUS' && toks[2].kind === 'REF') {
    return {
      parsed: {
        fnName: 'LEAVE',
        maybe: false,
        args: [
          { kind: 'ref', value: toks[0].value, sigil: toks[0].sigil },
          { kind: 'ref', value: toks[2].value, sigil: toks[2].sigil },
        ],
      },
    };
  }

  // Q3b: [maybe] REF ("renamed" "to" | "becomes" | "name" "=") STRING ["note" STRING] -> RENAME
  if (toks.length >= 3 && toks[0].kind === 'REF' && !isEndPrefix) {
    let nameStrIdx = -1;
    if (
      toks.length >= 4 &&
      toks[1].kind === 'WORD' &&
      toks[1].value.toLowerCase() === 'renamed' &&
      toks[2].kind === 'WORD' &&
      toks[2].value.toLowerCase() === 'to' &&
      toks[3].kind === 'STRING'
    ) {
      nameStrIdx = 3;
    } else if (
      toks.length >= 3 &&
      toks[1].kind === 'WORD' &&
      (toks[1].value.toLowerCase() === 'becomes' || toks[1].value.toLowerCase() === 'renamed') &&
      toks[2].kind === 'STRING'
    ) {
      nameStrIdx = 2;
    } else if (
      toks.length >= 4 &&
      toks[1].kind === 'WORD' &&
      toks[1].value.toLowerCase() === 'name' &&
      toks[2].kind === 'EQ' &&
      toks[3].kind === 'STRING'
    ) {
      nameStrIdx = 3;
    }
    if (nameStrIdx > 0) {
      const args: ParsedArg[] = [
        { kind: 'ref', value: toks[0].value, sigil: toks[0].sigil },
        { kind: 'string', value: toks[nameStrIdx].value },
      ];
      let j = nameStrIdx + 1;
      while (j < toks.length) {
        const modStep = toks[j + 1]?.kind === 'COLON' ? 2 : 1;
        const modVal = toks[j + modStep];
        if (toks[j].kind === 'WORD' && toks[j].value.toLowerCase() === 'note' && modVal?.kind === 'STRING') {
          args.push({ kind: 'named', namedKey: 'note', namedValueType: 'string', value: modVal.value });
          j += modStep + 1;
        } else {
          return {
            error: makeErr(
              'E_SYNTAX',
              `Unexpected "${toks[j].raw}" in rename line.`,
              'Try: @Unknown renamed to "New Name" [note "Reason"]',
            ),
          };
        }
      }
      return { parsed: { fnName: 'RENAME', maybe, args } };
    }
  }

  // Q6: [maybe|end] REF PHRASE(1..4 words) REF ["as" STRING] ["note" STRING] -> LINK / UNLINK
  if (toks.length >= 3 && toks[0].kind === 'REF') {
    let secondRefIdx = -1;
    for (let i = 1; i < toks.length; i++) {
      if (toks[i].kind === 'REF') {
        secondRefIdx = i;
        break;
      }
      if (toks[i].kind !== 'WORD') break;
    }
    if (secondRefIdx >= 2 && secondRefIdx <= 5) {
      const phrase = toks
        .slice(1, secondRefIdx)
        .map((t) => t.value)
        .join(' ');
      const args: ParsedArg[] = [
        { kind: 'ref', value: toks[0].value, sigil: toks[0].sigil },
        { kind: 'word', value: phrase },
        { kind: 'ref', value: toks[secondRefIdx].value, sigil: toks[secondRefIdx].sigil },
      ];
      let j = secondRefIdx + 1;
      while (j < toks.length) {
        const modStep = toks[j + 1]?.kind === 'COLON' ? 2 : 1;
        const modVal = toks[j + modStep];
        if (toks[j].kind === 'WORD' && toks[j].value.toLowerCase() === 'as' && modVal?.kind === 'STRING') {
          args.push({ kind: 'named', namedKey: 'as', namedValueType: 'string', value: modVal.value });
          j += modStep + 1;
        } else if (toks[j].kind === 'WORD' && toks[j].value.toLowerCase() === 'note' && modVal?.kind === 'STRING') {
          args.push({ kind: 'named', namedKey: 'note', namedValueType: 'string', value: modVal.value });
          j += modStep + 1;
        } else {
          return {
            error: makeErr(
              'E_SYNTAX',
              `Unexpected "${toks[j].raw}" after link target.`,
              'Optional modifiers are: as "Role" and note "Text".',
            ),
          };
        }
      }
      return {
        parsed: {
          fnName: isEndPrefix ? 'UNLINK' : 'LINK',
          maybe: isEndPrefix ? false : maybe,
          args,
        },
      };
    }
  }

  // Q8: REF { REF } -> SEEN
  if (toks.every((t) => t.kind === 'REF') && !maybe && !isEndPrefix) {
    return {
      parsed: {
        fnName: 'SEEN',
        maybe: false,
        args: toks.map((t) => ({ kind: 'ref', value: t.value, sigil: t.sigil })),
      },
    };
  }

  // Helpful fallback for unknown sigil at start
  if (toks[0].kind === 'SYMBOL' && toks[1]?.kind === 'WORD') {
    return {
      error: makeErr(
        'E_UNKNOWN_SIGIL',
        `No kind uses the sigil "${toks[0].value}" in this story.`,
        'Add a kind with this sigil in Story Settings, or pick an existing sigil.',
      ),
    };
  }

  return {
    error: makeErr(
      'E_SYNTAX',
      `Could not understand "${trimmed}".`,
      'Try a quick line like @Name: "Description", @A relation @B, @A.field = value, or a command like LINK(@A, relation, @B).',
    ),
  };
}

interface ResolvedRef {
  entryId: string;
  name: string;
  kind: Kind;
  isStub: boolean;
  existsLater?: boolean;
}

/**
 * Full Formula Pipeline: split -> sigil-less pre-pass -> parse -> resolve -> validate -> ExecutionPlan.
 */
export function compileFormulas(input: string, ctx: ParseContext): ExecutionPlan {
  const chunks = splitStatements(input);
  const sigilToKind = new Map<string, Kind>();
  const kindsById = new Map<string, Kind>();
  const sigils = new Set<string>();
  let firstTimelineKind: Kind | null = null;

  for (const k of ctx.kinds) {
    kindsById.set(k.id, k);
    if (k.sigil) {
      sigilToKind.set(k.sigil, k);
      sigils.add(k.sigil);
    }
    if (k.isTimeline && !firstTimelineKind) {
      firstTimelineKind = k;
    }
  }

  const relsById = new Map<string, RelationType>(
    ctx.relationTypes.filter((r) => !r.archived).map((r) => [r.id, r]),
  );
  const entriesById = new Map<string, Entry>(
    ctx.entries.filter((e) => e.deletedAt === null).map((e) => [e.id, e]),
  );

  // Batch-local state so later statements see stubs & relations created earlier in the same text
  const stubEntries: PlannedStubEntry[] = [];
  const batchEntries = new Map<string, { id: string; kindId: string; name: string; chapter: UnitNumber }>();
  const newRelations: PlannedNewRelation[] = [];
  const batchRelations = new Map<string, RelationType>();
  const batchActiveLinks: Array<{
    fromId: string;
    toId: string;
    relId: string;
    certainty: Certainty;
    chapter: UnitNumber;
    role?: string;
    note?: string;
  }> = [];
  const batchUnlinkedKeys = new Set<string>();
  const makeBatchLinkKey = (fromId: string, toId: string, relId: string, directed: boolean) => {
    if (directed) return `${fromId}|${relId}|${toId}`;
    const [a, b] = fromId < toId ? [fromId, toId] : [toId, fromId];
    return `${a}|${relId}|${b}`;
  };
  const recordBatchUnlink = (fromId: string, toId: string, rel: RelationType) => {
    const key = makeBatchLinkKey(fromId, toId, rel.id, rel.directed);
    batchUnlinkedKeys.add(key);
    for (let i = batchActiveLinks.length - 1; i >= 0; i--) {
      const b = batchActiveLinks[i];
      if (
        b.relId === rel.id &&
        ((b.fromId === fromId && b.toId === toId) ||
          (!rel.directed && b.fromId === toId && b.toId === fromId))
      ) {
        batchActiveLinks.splice(i, 1);
      }
    }
  };
  const batchAliases = new Set<string>(); // `${entryId}|${normAlias}`
  const batchRenames = new Map<string, Array<{ name: string; chapter: UnitNumber }>>();

  const plannedStatements: PlannedStatement[] = [];
  const allDiagnostics: Diagnostic[] = [];

  let currentChapter = ctx.defaultChapter;

  const resolveRef = (
    sigil: string,
    rawName: string,
    chapter: UnitNumber,
    stmtIdx: number,
    stmtDiags: Diagnostic[],
  ): ResolvedRef | null => {
    const kind = sigilToKind.get(sigil);
    if (!kind) {
      stmtDiags.push({
        code: 'E_UNKNOWN_SIGIL',
        severity: 'error',
        headline: `No kind in this story uses the sigil "${sigil}".`,
        statementIndex: stmtIdx,
        quickFixes: [],
      });
      return null;
    }

    const norm = normalizeName(rawName);

    // 1. Check batch-local entries of same kind first (including batch renames)
    for (const b of batchEntries.values()) {
      if (b.kindId !== kind.id) continue;
      const bRenames = batchRenames.get(b.id) ?? [];
      const activeRename = [...bRenames].reverse().find((r) => r.chapter <= chapter);
      if (
        normalizeName(b.name) === norm ||
        bRenames.some((r) => r.chapter <= chapter && normalizeName(r.name) === norm)
      ) {
        return { entryId: b.id, name: activeRename?.name ?? b.name, kind, isStub: true };
      }
    }

    // 2. Exact match in existing entries of same kind (initial name, active RENAME <= chapter, batch RENAME <= chapter, or revealed alias <= chapter)
    const exactMatches: Entry[] = [];
    const futureMatches: Entry[] = [];

    for (const e of entriesById.values()) {
      if (e.kindId !== kind.id) continue;
      const tl = ctx.index.entryTimelines.get(e.id);
      const firstSeen = tl ? tl.firstSeen : Infinity;
      const nameExact = normalizeName(e.name) === norm;
      const renameExact =
        (tl?.names.some((n) => n.chapter <= chapter && normalizeName(n.value) === norm) ?? false) ||
        (batchRenames.get(e.id)?.some((r) => r.chapter <= chapter && normalizeName(r.name) === norm) ?? false);
      const aliasExact =
        tl?.aliases.some((a) => a.chapter <= chapter && normalizeName(a.name) === norm) ?? false;

      if (nameExact || renameExact || aliasExact) {
        if (firstSeen <= chapter) exactMatches.push(e);
        else futureMatches.push(e);
      }
    }

    if (exactMatches.length === 1) {
      const matched = exactMatches[0];
      const batchRenameList = batchRenames.get(matched.id) ?? [];
      const latestBatchRename = [...batchRenameList].reverse().find((r) => r.chapter <= chapter);
      const resolvedDisplayName =
        latestBatchRename?.name ?? getEntryNameAt(ctx.index, entriesById, matched.id, chapter);
      return { entryId: matched.id, name: resolvedDisplayName || matched.name, kind, isStub: false };
    }
    if (exactMatches.length > 1) {
      stmtDiags.push({
        code: 'E_AMBIGUOUS_REF',
        severity: 'error',
        headline: `"${rawName}" matches multiple ${kind.plural.toLowerCase()}: ${exactMatches.map((e) => e.name).join(', ')}.`,
        statementIndex: stmtIdx,
        quickFixes: exactMatches.map((e) => ({
          label: `Use ${e.name}`,
          kind: 'use_existing',
          payload: { entryId: e.id, name: e.name, sigil: kind.sigil, rawName },
        })),
      });
      return null;
    }

    // 3. Future entry (backfilling an earlier chapter)
    if (futureMatches.length === 1) {
      const fe = futureMatches[0];
      stmtDiags.push({
        code: 'W_FUTURE_ENTRY',
        severity: 'warning',
        headline: `${fe.name} first appears later; applying will move its first appearance to ${ctx.story.vocabulary.unitShort} ${chapter}.`,
        statementIndex: stmtIdx,
        quickFixes: [],
      });
      return { entryId: fe.id, name: fe.name, kind, isStub: false, existsLater: true };
    }

    // 4. Other kind exact match warning
    for (const e of entriesById.values()) {
      if (e.kindId === kind.id) continue;
      if (normalizeName(e.name) === norm) {
        const otherKind = kindsById.get(e.kindId);
        if (otherKind) {
          stmtDiags.push({
            code: 'W_OTHER_KIND_SAME_NAME',
            severity: 'warning',
            headline: `"${e.name}" already exists as a ${otherKind.name} (${otherKind.sigil}).`,
            statementIndex: stmtIdx,
            quickFixes: [
              {
                label: `Use ${formatReference(otherKind.sigil, e.name)}`,
                kind: 'replace_text',
                payload: {
                  find: formatReference(sigil, rawName),
                  replacement: formatReference(otherKind.sigil, e.name),
                },
              },
            ],
          });
          break;
        }
      }
    }

    // 5. Fuzzy match in same kind (never auto-merge!)
    const fuzzyHits: Entry[] = [];
    for (const e of entriesById.values()) {
      if (e.kindId !== kind.id) continue;
      const tl = ctx.index.entryTimelines.get(e.id);
      if (tl && tl.firstSeen > chapter) continue;
      if (isFuzzyNameMatch(norm, normalizeName(e.name))) {
        fuzzyHits.push(e);
      }
    }
    if (fuzzyHits.length > 0) {
      const top = fuzzyHits[0];
      stmtDiags.push({
        code: 'W_FUZZY_MATCH',
        severity: 'warning',
        headline: `"${rawName}" is similar to existing ${kind.name} "${top.name}".`,
        statementIndex: stmtIdx,
        quickFixes: [
          {
            label: `Use ${top.name} (+ alias)`,
            kind: 'use_existing_and_alias',
            payload: {
              entryId: top.id,
              name: top.name,
              sigil: kind.sigil,
              alias: rawName,
              find: formatReference(sigil, rawName),
              replacement: formatReference(kind.sigil, top.name),
            },
          },
          {
            label: `Use ${top.name}`,
            kind: 'replace_text',
            payload: {
              find: formatReference(sigil, rawName),
              replacement: formatReference(kind.sigil, top.name),
            },
          },
        ],
      });
    }

    // 6. Create stub
    const tempId = createId('stub');
    stubEntries.push({ tempId, kindId: kind.id, name: rawName, chapter });
    batchEntries.set(tempId, { id: tempId, kindId: kind.id, name: rawName, chapter });
    stmtDiags.push({
      code: 'W_NEW_ENTRY',
      severity: 'warning',
      headline: `New ${kind.name} "${rawName}" will be created at ${ctx.story.vocabulary.unitShort} ${chapter}.`,
      statementIndex: stmtIdx,
      quickFixes: [],
    });

    return { entryId: tempId, name: rawName, kind, isStub: true };
  };

  const resolveRelation = (
    phraseRaw: string,
    sourceKind: Kind,
    targetKind: Kind,
    stmtIdx: number,
    stmtDiags: Diagnostic[],
  ): { relation: RelationType; swapped: boolean; isNew: boolean } | null => {
    const norm = normalizePhrase(phraseRaw);
    const normBare = stripPhrasePreposition(norm);
    const allRels = [...relsById.values(), ...batchRelations.values()];

    const matches: Array<{ rel: RelationType; swapped: boolean; score: number }> = [];

    for (const r of allRels) {
      const forwardCandidates = [r.name, r.code.replace(/_/g, ' '), ...r.phrases].map(normalizePhrase);
      const reverseCandidates = [r.reverseName].filter(Boolean).map(normalizePhrase);

      let matchedForward = false;
      let matchedReverse = false;
      let score = 0;

      for (const fc of forwardCandidates) {
        if (fc === norm) {
          matchedForward = true;
          score = Math.max(score, 100);
        } else if (stripPhrasePreposition(fc) === normBare && normBare.length > 0) {
          matchedForward = true;
          score = Math.max(score, 85);
        } else if (fc.startsWith(norm) && norm.length >= 3) {
          matchedForward = true;
          score = Math.max(score, 60);
        }
      }

      if (r.directed) {
        for (const rc of reverseCandidates) {
          if (rc === norm) {
            matchedReverse = true;
            score = Math.max(score, 95);
          } else if (stripPhrasePreposition(rc) === normBare && normBare.length > 0) {
            matchedReverse = true;
            score = Math.max(score, 80);
          }
        }
      }

      if (matchedForward) matches.push({ rel: r, swapped: false, score });
      else if (matchedReverse) matches.push({ rel: r, swapped: true, score });
    }

    if (matches.length > 0) {
      // Disambiguate by allowed kinds first
      const kindCompatible = matches.filter((m) => {
        const sKind = m.swapped ? targetKind : sourceKind;
        const tKind = m.swapped ? sourceKind : targetKind;
        const sOk = m.rel.allowedSourceKindIds.length === 0 || m.rel.allowedSourceKindIds.includes(sKind.id);
        const tOk = m.rel.allowedTargetKindIds.length === 0 || m.rel.allowedTargetKindIds.includes(tKind.id);
        return sOk && tOk;
      });
      const pool = kindCompatible.length > 0 ? kindCompatible : matches;
      pool.sort((a, b) => b.score - a.score);

      const topScore = pool[0].score;
      const topTied = pool.filter((p) => p.score === topScore);
      if (topTied.length === 1) {
        return { relation: topTied[0].rel, swapped: topTied[0].swapped, isNew: false };
      }

      stmtDiags.push({
        code: 'E_AMBIGUOUS_PHRASE',
        severity: 'error',
        headline: `"${phraseRaw}" matches multiple relations: ${topTied.map((t) => t.rel.name).join(', ')}.`,
        statementIndex: stmtIdx,
        quickFixes: topTied.map((t) => ({
          label: `Use "${t.rel.name}"`,
          kind: 'replace_text',
          payload: { find: phraseRaw, replacement: `"${t.rel.name}"` },
        })),
      });
      return null;
    }

    // Unknown relation phrase -> create planned relation (requires acknowledgement!)
    const acked = ctx.acknowledgedRelations?.has(norm) ?? false;
    const tempId = createId('rel');
    const plannedRel: RelationType = {
      id: tempId,
      storyId: ctx.story.id,
      code: norm.replace(/\s+/g, '_'),
      name: phraseRaw.trim(),
      reverseName: phraseRaw.trim(),
      directed: true,
      color: '#64748B',
      lineStyle: 'solid',
      allowedSourceKindIds: [],
      allowedTargetKindIds: [],
      phrases: [phraseRaw.trim()],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: phraseRaw.trim(),
      sheetReverseHeading: phraseRaw.trim(),
      showOnMap: true,
      showOnCapture: false,
      captureLabel: `${phraseRaw.trim()}...`,
      aiHint: '',
      archived: false,
    };
    batchRelations.set(tempId, plannedRel);
    newRelations.push({ tempId, name: phraseRaw.trim(), directed: true });

    stmtDiags.push({
      code: 'W_NEW_RELATION',
      severity: 'warning',
      headline: `New relation "${phraseRaw.trim()}" is not configured yet.`,
      detail: acked
        ? 'Will be created when applied.'
        : 'Acknowledge to create this relation type.',
      statementIndex: stmtIdx,
      quickFixes: acked
        ? []
        : [
            {
              label: `Create relation "${phraseRaw.trim()}"`,
              kind: 'acknowledge_relation',
              payload: { phrase: norm, name: phraseRaw.trim() },
            },
          ],
    });

    return { relation: plannedRel, swapped: false, isNew: !acked };
  };

  const resolveField = (kind: Kind, rawKey: string): { fieldId: string; field: KindField | null } => {
    const normKey = normalizePhrase(rawKey);
    const activeFields = kind.fields.filter((f) => !f.archived);
    const byId = activeFields.find((f) => f.id.toLowerCase() === rawKey.toLowerCase());
    if (byId) return { fieldId: byId.id, field: byId };
    const byLabel = activeFields.find((f) => normalizePhrase(f.label) === normKey);
    if (byLabel) return { fieldId: byLabel.id, field: byLabel };
    return { fieldId: rawKey.toLowerCase(), field: null };
  };

  const getRoleRelation = (
    role: RoleName,
    fnName: string,
    stmtIdx: number,
    stmtDiags: Diagnostic[],
  ): RelationType | null => {
    const relId = ctx.story.roleMap[role];
    if (!relId || !relsById.has(relId)) {
      stmtDiags.push({
        code: 'E_ROLE_UNASSIGNED',
        severity: 'error',
        headline: `${fnName} needs a relation assigned to the "${role}" role in Story Settings.`,
        statementIndex: stmtIdx,
        quickFixes: [
          {
            label: `Assign ${role} role`,
            kind: 'assign_role',
            payload: { role },
          },
        ],
      });
      return null;
    }
    return relsById.get(relId)!;
  };

  const checkFeature = (
    feature: keyof Story['features'],
    label: string,
    stmtIdx: number,
    stmtDiags: Diagnostic[],
  ): boolean => {
    if (!ctx.story.features[feature]) {
      stmtDiags.push({
        code: 'E_FEATURE_OFF',
        severity: 'error',
        headline: `${label} is turned off for this story.`,
        detail: `Enable "${feature}" in Story Settings to use this.`,
        statementIndex: stmtIdx,
        quickFixes: [
          {
            label: `Turn on ${label}`,
            kind: 'enable_feature',
            payload: { feature },
          },
        ],
      });
      return false;
    }
    return true;
  };

  const addLinkOps = (
    fromRef: ResolvedRef,
    rel: RelationType,
    toRef: ResolvedRef,
    chapter: UnitNumber,
    certainty: Certainty,
    roleLabel: string | undefined,
    noteText: string | undefined,
    evidence: string | undefined,
    rawText: string,
    stmtId: string,
    stmtIdx: number,
    stmtDiags: Diagnostic[],
    ops: PlannedStatement['ops'],
  ): boolean => {
    // Self-link check
    if (fromRef.entryId === toRef.entryId) {
      stmtDiags.push({
        code: 'E_SELF_LINK',
        severity: 'error',
        headline: `${fromRef.name} cannot be linked to itself.`,
        statementIndex: stmtIdx,
        quickFixes: [],
      });
      return false;
    }

    // Linkable & hierarchy rules
    if (rel.hierarchy) {
      if (!toRef.kind.isGroup) {
        stmtDiags.push({
          code: 'E_NOT_GROUP',
          severity: 'error',
          headline: `${toRef.kind.name} "${toRef.name}" is not a group kind.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        return false;
      }
      // Cycle check: if toRef already has fromRef as an ancestor, adding fromRef -> toRef creates a cycle
      const hierarchyRelIds = new Set(
        [...relsById.values(), ...batchRelations.values()]
          .filter((r) => r.hierarchy)
          .map((r) => r.id),
      );
      const toAncestors = getGroupAncestors(ctx.index, toRef.entryId, hierarchyRelIds, chapter);
      // Also check batch-local hierarchy links
      const batchAncestors = new Set<string>(toAncestors);
      const queue = [toRef.entryId, ...toAncestors];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const bl of batchActiveLinks) {
          if (hierarchyRelIds.has(bl.relId) && bl.fromId === curr && !batchAncestors.has(bl.toId)) {
            batchAncestors.add(bl.toId);
            queue.push(bl.toId);
          }
        }
      }
      if (batchAncestors.has(fromRef.entryId)) {
        stmtDiags.push({
          code: 'E_CYCLE',
          severity: 'error',
          headline: `Adding ${fromRef.name} to ${toRef.name} would create a circular group hierarchy.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        return false;
      }
    } else {
      if (!fromRef.kind.linkable) {
        stmtDiags.push({
          code: 'E_NOT_LINKABLE',
          severity: 'error',
          headline: `${fromRef.kind.name} "${fromRef.name}" cannot have links.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        return false;
      }
      if (!toRef.kind.linkable && !toRef.kind.isGroup) {
        stmtDiags.push({
          code: 'E_NOT_LINKABLE',
          severity: 'error',
          headline: `${toRef.kind.name} "${toRef.name}" cannot be linked.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        return false;
      }
    }

    // Cross-kind allowed source/target warnings (non-blocking — warns cleanly if outside configured kinds)
    if (rel.allowedSourceKindIds.length > 0 && !rel.allowedSourceKindIds.includes(fromRef.kind.id)) {
      const allowedNames = rel.allowedSourceKindIds
        .map((kid) => kindsById.get(kid)?.name)
        .filter(Boolean)
        .join(', ');
      stmtDiags.push({
        code: 'W_WRONG_KIND',
        severity: 'warning',
        headline: `"${rel.name}" usually starts from ${allowedNames || 'another kind'}, not ${fromRef.kind.name}.`,
        statementIndex: stmtIdx,
        quickFixes: [],
      });
    }
    if (rel.allowedTargetKindIds.length > 0 && !rel.allowedTargetKindIds.includes(toRef.kind.id)) {
      const allowedNames = rel.allowedTargetKindIds
        .map((kid) => kindsById.get(kid)?.name)
        .filter(Boolean)
        .join(', ');
      stmtDiags.push({
        code: 'W_WRONG_KIND',
        severity: 'warning',
        headline: `"${rel.name}" usually points to ${allowedNames || 'another kind'}, not ${toRef.kind.name}.`,
        statementIndex: stmtIdx,
        quickFixes: [],
      });
    }

    // Check existing active link (duplicate or confirm suspected!)
    const activeAtChapter = getActiveLinks(ctx.index, chapter);
    const matchLink = (l: { fromId: string; toId: string; relationTypeId: string }) =>
      l.relationTypeId === rel.id &&
      ((l.fromId === fromRef.entryId && l.toId === toRef.entryId) ||
        (!rel.directed && l.fromId === toRef.entryId && l.toId === fromRef.entryId));

    const linkKey = makeBatchLinkKey(fromRef.entryId, toRef.entryId, rel.id, rel.directed);
    const existingActive = batchUnlinkedKeys.has(linkKey)
      ? undefined
      : activeAtChapter.find(matchLink);
    const batchActive = batchActiveLinks.find(
      (b) =>
        b.relId === rel.id &&
        ((b.fromId === fromRef.entryId && b.toId === toRef.entryId) ||
          (!rel.directed && b.fromId === toRef.entryId && b.toId === fromRef.entryId)),
    );

    if (existingActive) {
      const roleChanged =
        roleLabel !== undefined && roleLabel.trim() !== (existingActive.role ?? '').trim();
      const noteChanged =
        noteText !== undefined && noteText.trim() !== (existingActive.note ?? '').trim();

      if (roleChanged || noteChanged) {
        stmtDiags.push({
          code: 'W_LINK_UPDATED',
          severity: 'warning',
          headline: `Updates "${rel.name}" between ${fromRef.name} and ${toRef.name}${roleLabel ? ` to "${roleLabel}"` : ''}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
      } else if (existingActive.certainty === 'suspected' && certainty === 'confirmed') {
        stmtDiags.push({
          code: 'W_CONFIRMS',
          severity: 'warning',
          headline: `Confirms theory: ${fromRef.name} ${rel.name} ${toRef.name}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        ops.push({
          chapter,
          statementId: stmtId,
          op: 'CONFIRM',
          entryId: fromRef.entryId,
          targetId: toRef.entryId,
          payload: {
            confirmOp: 'LINK',
            relationTypeId: rel.id,
            targetId: toRef.entryId,
            evidence,
          },
          source: 'text',
          formulaText: rawText,
        });
        return true;
      } else {
        stmtDiags.push({
          code: 'W_DUPLICATE_LINK',
          severity: 'warning',
          headline: `${fromRef.name} ${rel.name} ${toRef.name} is already active in the app.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        stmtDiags.push({
          code: 'W_ALREADY_IN_APP',
          severity: 'warning',
          headline: `Already recorded: ${fromRef.name} ${rel.name} ${toRef.name}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        return true; // skipped duplicate
      }
    }

    if (batchActive) {
      const roleChanged =
        roleLabel !== undefined && roleLabel.trim() !== (batchActive.role ?? '').trim();
      const noteChanged =
        noteText !== undefined && noteText.trim() !== (batchActive.note ?? '').trim();

      if (roleChanged || noteChanged) {
        stmtDiags.push({
          code: 'W_LINK_UPDATED',
          severity: 'warning',
          headline: `Updates "${rel.name}" between ${fromRef.name} and ${toRef.name}${roleLabel ? ` to "${roleLabel}"` : ''}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
      } else {
        stmtDiags.push({
          code: 'W_DUPLICATE_LINK',
          severity: 'warning',
          headline: `Duplicate link skipped: ${fromRef.name} ${rel.name} ${toRef.name}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        return true;
      }
    }

    // Combine index active links + batch-local active links for cardinality & exclusive checks
    const combinedActive = [
      ...activeAtChapter.map((l) => ({
        fromId: l.fromId,
        toId: l.toId,
        relationTypeId: l.relationTypeId,
      })),
      ...batchActiveLinks.map((b) => ({
        fromId: b.fromId,
        toId: b.toId,
        relationTypeId: b.relId,
      })),
    ];

    const resolveEntryName = (id: string) =>
      entriesById.get(id)?.name ?? batchEntries.get(id)?.name ?? 'previous';

    // Cardinality replacements
    if (rel.cardinality === 'one_per_target') {
      const prevOwners = combinedActive.filter(
        (l) => l.relationTypeId === rel.id && l.toId === toRef.entryId && l.fromId !== fromRef.entryId,
      );
      for (const prev of prevOwners) {
        const prevName = resolveEntryName(prev.fromId);
        stmtDiags.push({
          code: 'W_CARDINALITY_REPLACED',
          severity: 'warning',
          headline: `Ends previous "${rel.name}" link from ${prevName} to ${toRef.name}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        ops.push({
          chapter,
          statementId: stmtId,
          op: 'UNLINK',
          entryId: prev.fromId,
          targetId: prev.toId,
          payload: { relationTypeId: rel.id, targetId: prev.toId },
          source: 'text',
          formulaText: rawText,
        });
        const bIdx = batchActiveLinks.findIndex(
          (b) => b.relId === rel.id && b.fromId === prev.fromId && b.toId === prev.toId,
        );
        if (bIdx >= 0) batchActiveLinks.splice(bIdx, 1);
      }
    } else if (rel.cardinality === 'one_per_source') {
      const prevTargets = combinedActive.filter(
        (l) => l.relationTypeId === rel.id && l.fromId === fromRef.entryId && l.toId !== toRef.entryId,
      );
      for (const prev of prevTargets) {
        const prevName = resolveEntryName(prev.toId);
        stmtDiags.push({
          code: 'W_CARDINALITY_REPLACED',
          severity: 'warning',
          headline: `Ends previous "${rel.name}" link from ${fromRef.name} to ${prevName}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        ops.push({
          chapter,
          statementId: stmtId,
          op: 'UNLINK',
          entryId: prev.fromId,
          targetId: prev.toId,
          payload: { relationTypeId: rel.id, targetId: prev.toId },
          source: 'text',
          formulaText: rawText,
        });
        const bIdx = batchActiveLinks.findIndex(
          (b) => b.relId === rel.id && b.fromId === prev.fromId && b.toId === prev.toId,
        );
        if (bIdx >= 0) batchActiveLinks.splice(bIdx, 1);
      }
    }

    // Exclusive set replacements (e.g. ally of vs enemy of)
    if (rel.exclusiveSet) {
      const siblingRelIds = new Set(
        [...relsById.values()]
          .filter((r) => r.id !== rel.id && r.exclusiveSet === rel.exclusiveSet)
          .map((r) => r.id),
      );
      const conflicting = combinedActive.filter(
        (l) =>
          siblingRelIds.has(l.relationTypeId) &&
          ((l.fromId === fromRef.entryId && l.toId === toRef.entryId) ||
            (l.fromId === toRef.entryId && l.toId === fromRef.entryId)),
      );
      for (const conf of conflicting) {
        const confRel = relsById.get(conf.relationTypeId);
        stmtDiags.push({
          code: 'W_EXCLUSIVE_REPLACED',
          severity: 'warning',
          headline: `Replaces conflicting "${confRel?.name ?? 'relation'}" between ${fromRef.name} and ${toRef.name}.`,
          statementIndex: stmtIdx,
          quickFixes: [],
        });
        ops.push({
          chapter,
          statementId: stmtId,
          op: 'UNLINK',
          entryId: conf.fromId,
          targetId: conf.toId,
          payload: { relationTypeId: conf.relationTypeId, targetId: conf.toId },
          source: 'text',
          formulaText: rawText,
        });
        const bIdx = batchActiveLinks.findIndex(
          (b) => b.relId === conf.relationTypeId && b.fromId === conf.fromId && b.toId === conf.toId,
        );
        if (bIdx >= 0) batchActiveLinks.splice(bIdx, 1);
      }
    }

    // Emit stub NEW ops if needed
    const ensureExists = (ref: ResolvedRef) => {
      if (ref.isStub && !ops.some((o) => o.op === 'NEW' && o.entryId === ref.entryId)) {
        const alreadyEmitted = plannedStatements.some((ps) =>
          ps.ops.some((o) => o.op === 'NEW' && o.entryId === ref.entryId),
        );
        if (!alreadyEmitted) {
          ops.push({
            chapter,
            statementId: stmtId,
            op: 'NEW',
            entryId: ref.entryId,
            targetId: null,
            payload: {},
            source: 'text',
            formulaText: rawText,
          });
        }
      } else if (ref.existsLater) {
        ops.push({
          chapter,
          statementId: stmtId,
          op: 'NEW',
          entryId: ref.entryId,
          targetId: null,
          payload: {},
          source: 'text',
          formulaText: rawText,
        });
      }
    };
    ensureExists(fromRef);
    ensureExists(toRef);

    ops.push({
      chapter,
      statementId: stmtId,
      op: 'LINK',
      entryId: fromRef.entryId,
      targetId: toRef.entryId,
      payload: {
        relationTypeId: rel.id,
        targetId: toRef.entryId,
        role: roleLabel,
        note: noteText,
        certainty,
        evidence,
      },
      source: 'text',
      formulaText: rawText,
    });

    if (batchActive) {
      batchActive.role = roleLabel !== undefined ? roleLabel : batchActive.role;
      batchActive.note = noteText !== undefined ? noteText : batchActive.note;
      batchActive.certainty = certainty;
      batchActive.chapter = chapter;
    } else {
      batchUnlinkedKeys.delete(linkKey);
      batchActiveLinks.push({
        fromId: fromRef.entryId,
        toId: toRef.entryId,
        relId: rel.id,
        certainty,
        chapter,
        role: roleLabel,
        note: noteText,
      });
    }

    return true;
  };

  for (const chunk of chunks) {
    const stmtId = createId('stmt');
    const stmtDiags: Diagnostic[] = [];
    const ops: PlannedStatement['ops'] = [];
    let codeToParse = chunk.code;

    // Optional sigil-less name matcher (typed text only)
    if (ctx.allowSigilLess) {
      const matched = applySigilLessMatcher(
        codeToParse,
        currentChapter,
        ctx,
        Array.from(batchEntries.values()),
      );
      if (matched.ambiguous) {
        stmtDiags.push({
          code: 'E_AMBIGUOUS_REF',
          severity: 'error',
          headline: `"${matched.ambiguous.term}" matches multiple entries. Pick one.`,
          statementIndex: chunk.index,
          quickFixes: matched.ambiguous.candidates.map((cand) => ({
            label: `Use ${cand}`,
            kind: 'replace_text',
            payload: { find: matched.ambiguous!.term, replacement: cand },
          })),
        });
      } else if (matched.unknownHint) {
        stmtDiags.push({
          code: 'E_SYNTAX',
          severity: 'error',
          headline: `"${matched.unknownHint}" is not in your entries. Pick a kind to create it.`,
          statementIndex: chunk.index,
          quickFixes: ctx.kinds.map((k) => ({
            label: `Create as ${k.name} (${k.sigil})`,
            kind: 'replace_text',
            payload: {
              find: matched.unknownHint!,
              replacement: formatReference(k.sigil, matched.unknownHint!),
            },
          })),
        });
      } else {
        codeToParse = matched.rewritten;
      }
    }

    if (stmtDiags.some((d) => d.severity === 'error')) {
      allDiagnostics.push(...stmtDiags);
      plannedStatements.push({
        index: chunk.index,
        statementId: stmtId,
        chapter: currentChapter,
        rawText: chunk.raw,
        canonicalText: chunk.code,
        plainPreview: chunk.code,
        evidence: chunk.evidence,
        ops: [],
        diagnostics: stmtDiags,
        valid: false,
      });
      continue;
    }

    const { parsed, error } = parseSingleStatement(
      codeToParse,
      sigils,
      firstTimelineKind?.sigil ?? null,
      ctx.story.vocabulary.unitShort,
      ctx.story.vocabulary.unitSingular,
      chunk.index,
    );

    if (error || !parsed) {
      if (error) stmtDiags.push(error);
      allDiagnostics.push(...stmtDiags);
      plannedStatements.push({
        index: chunk.index,
        statementId: stmtId,
        chapter: currentChapter,
        rawText: chunk.raw,
        canonicalText: chunk.code,
        plainPreview: chunk.code,
        evidence: chunk.evidence,
        ops: [],
        diagnostics: stmtDiags,
        valid: false,
      });
      continue;
    }

    // Handle Chapter Marker
    if (parsed.fnName === 'CHAPTER_MARKER' && parsed.chapterMarker !== undefined) {
      currentChapter = parsed.chapterMarker;
      if (parsed.chapterTitle !== undefined) {
        if (checkFeature('journal', `${ctx.story.vocabulary.unitSingular} journal`, chunk.index, stmtDiags)) {
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'CHAPTER',
            entryId: null,
            targetId: null,
            payload: { title: parsed.chapterTitle },
            source: 'text',
            formulaText: chunk.raw,
          });
        }
        allDiagnostics.push(...stmtDiags);
        plannedStatements.push({
          index: chunk.index,
          statementId: stmtId,
          chapter: currentChapter,
          rawText: chunk.raw,
          canonicalText: `CHAPTER(${quoteString(parsed.chapterTitle)})`,
          plainPreview: `${ctx.story.vocabulary.unitShort} ${currentChapter}: "${parsed.chapterTitle}"`,
          evidence: chunk.evidence,
          ops,
          diagnostics: stmtDiags,
          valid: !stmtDiags.some((d) => d.severity === 'error'),
        });
      }
      continue;
    }

    // Check maybe feature
    const certainty: Certainty = parsed.maybe ? 'suspected' : 'confirmed';
    if (parsed.maybe) {
      const spec = FUNCTION_MAP.get(parsed.fnName);
      if (!checkFeature('theories', 'Theories (maybe)', chunk.index, stmtDiags)) {
        // error pushed
      } else if (spec && !spec.allowsMaybe) {
        stmtDiags.push({
          code: 'E_SYNTAX',
          severity: 'error',
          headline: `"maybe" cannot be used with ${parsed.fnName}.`,
          statementIndex: chunk.index,
          quickFixes: [],
        });
      }
    }

    const posArgs = parsed.args.filter((a) => a.kind !== 'named');
    const namedArgs = new Map<string, ParsedArg>();
    for (const a of parsed.args) {
      if (a.kind === 'named' && a.namedKey) namedArgs.set(a.namedKey, a);
    }

    let plainPreview = chunk.code;
    let canonicalText = chunk.code;
    let needsAck = false;

    const ensureStubNew = (ref: ResolvedRef) => {
      if (ref.isStub) {
        const already =
          ops.some((o) => o.op === 'NEW' && o.entryId === ref.entryId) ||
          plannedStatements.some((ps) => ps.ops.some((o) => o.op === 'NEW' && o.entryId === ref.entryId));
        if (!already) {
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'NEW',
            entryId: ref.entryId,
            targetId: null,
            payload: {},
            source: 'text',
            formulaText: chunk.raw,
          });
        }
      } else if (ref.existsLater) {
        ops.push({
          chapter: currentChapter,
          statementId: stmtId,
          op: 'NEW',
          entryId: ref.entryId,
          targetId: null,
          payload: {},
          source: 'text',
          formulaText: chunk.raw,
        });
      }
    };

    if (!stmtDiags.some((d) => d.severity === 'error')) {
      switch (parsed.fnName) {
        case 'NEW': {
          if (posArgs.length < 1 || posArgs.length > 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'NEW expects an entry reference and an optional description in quotes.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          ensureStubNew(ref);
          const desc = posArgs[1]?.value;
          if (desc !== undefined) {
            ops.push({
              chapter: currentChapter,
              statementId: stmtId,
              op: 'DESC',
              entryId: ref.entryId,
              targetId: null,
              payload: { text: desc, certainty, evidence: chunk.evidence },
              source: 'text',
              formulaText: chunk.raw,
            });
            canonicalText = `${ref.isStub ? 'NEW' : 'DESC'}(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(desc)})`;
            plainPreview = `${ref.name}: ${desc}`;
          } else {
            if (!ref.isStub && !ref.existsLater) {
              ops.push({
                chapter: currentChapter,
                statementId: stmtId,
                op: 'NEW',
                entryId: ref.entryId,
                targetId: null,
                payload: { evidence: chunk.evidence },
                source: 'text',
                formulaText: chunk.raw,
              });
            }
            canonicalText = `NEW(${formatReference(ref.kind.sigil, ref.name)})`;
            plainPreview = `Introduce ${ref.name} (${ref.kind.name})`;
          }
          break;
        }

        case 'DESC': {
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'DESC expects an entry reference and a description in quotes.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          ensureStubNew(ref);
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'DESC',
            entryId: ref.entryId,
            targetId: null,
            payload: { text: posArgs[1].value, certainty, evidence: chunk.evidence },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}DESC(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(posArgs[1].value)})`;
          plainPreview = `${parsed.maybe ? 'Maybe: ' : ''}Describe ${ref.name}: ${posArgs[1].value}`;
          break;
        }

        case 'SET':
        case 'ADD':
        case 'DROP': {
          if (posArgs.length !== 3 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: `${parsed.fnName} expects (entry, field, value).`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          ensureStubNew(ref);
          const { fieldId, field } = resolveField(ref.kind, posArgs[1].value);
          let val = posArgs[2].value;
          let entryTargetId: string | null = null;
          let targetCanonicalRef: string | null = null;

          // Resolve cross-kind reference values (entry-type fields or explicit @/#/% references)
          if (posArgs[2].kind === 'ref' && posArgs[2].sigil) {
            const targetRef = resolveRef(posArgs[2].sigil, posArgs[2].value, currentChapter, chunk.index, stmtDiags);
            if (targetRef) {
              ensureStubNew(targetRef);
              entryTargetId = targetRef.entryId;
              val = targetRef.name;
              targetCanonicalRef = formatReference(targetRef.kind.sigil, targetRef.name);
              if (field?.type === 'entry' && field.entryKindId && targetRef.kind.id !== field.entryKindId) {
                const expectedKind = kindsById.get(field.entryKindId);
                stmtDiags.push({
                  code: 'W_FIELD_TYPE',
                  severity: 'warning',
                  headline: `"${field.label}" expects ${expectedKind?.name ?? 'another kind'}, got ${targetRef.kind.name} "${targetRef.name}" (will still be saved).`,
                  statementIndex: chunk.index,
                  quickFixes: [],
                });
              }
            }
          } else if (field?.type === 'entry' && field.entryKindId) {
            const normTarget = normalizeName(val);
            const matchedEntry = Array.from(entriesById.values()).find(
              (e) => e.kindId === field.entryKindId && normalizeName(e.name) === normTarget,
            );
            if (matchedEntry) {
              entryTargetId = matchedEntry.id;
              val = matchedEntry.name;
              const matchedKind = kindsById.get(matchedEntry.kindId);
              if (matchedKind) targetCanonicalRef = formatReference(matchedKind.sigil, matchedEntry.name);
            }
          }

          // Validate field type (warning only — never blocks!)
          if (field) {
            if (field.type === 'number' && Number.isNaN(Number(val))) {
              stmtDiags.push({
                code: 'W_FIELD_TYPE',
                severity: 'warning',
                headline: `"${val}" is not a number for field "${field.label}" (will still be saved).`,
                statementIndex: chunk.index,
                quickFixes: [],
              });
            } else if (
              field.type === 'choice' &&
              field.choices.length > 0 &&
              !field.choices.some((c) => c.value.toLowerCase() === val.toLowerCase())
            ) {
              stmtDiags.push({
                code: field.id === ref.kind.statusFieldId ? 'W_STATUS_NOT_IN_LIST' : 'W_FIELD_TYPE',
                severity: 'warning',
                headline: `"${val}" is not in "${field.label}" options (${field.choices.map((c) => c.value).join(', ')}).`,
                statementIndex: chunk.index,
                quickFixes: [],
              });
            }
          }

          // Check if confirming a suspected field value
          const snap = getEntrySnapshot(ctx.index, entriesById, kindsById, ref.entryId, currentChapter);
          const currentVal = snap?.fields[fieldId];
          const sameValue =
            currentVal &&
            ((entryTargetId && currentVal.targetId === entryTargetId) ||
              currentVal.value.toLowerCase() === val.toLowerCase());
          if (parsed.fnName === 'SET' && currentVal && sameValue) {
            if (currentVal.certainty === 'suspected' && certainty === 'confirmed') {
              stmtDiags.push({
                code: 'W_CONFIRMS',
                severity: 'warning',
                headline: `Confirms theory: ${ref.name}'s ${field?.label ?? posArgs[1].value} is ${val}.`,
                statementIndex: chunk.index,
                quickFixes: [],
              });
            } else if (currentVal.certainty === certainty) {
              stmtDiags.push({
                code: 'W_ALREADY_IN_APP',
                severity: 'warning',
                headline: `${ref.name}'s ${field?.label ?? posArgs[1].value} is already "${val}".`,
                statementIndex: chunk.index,
                quickFixes: [],
              });
            }
          }

          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: parsed.fnName,
            entryId: ref.entryId,
            targetId: entryTargetId,
            payload: {
              fieldId,
              key: posArgs[1].value.toLowerCase(),
              value: val,
              targetId: entryTargetId ?? undefined,
              certainty,
              evidence: chunk.evidence,
            },
            source: 'text',
            formulaText: chunk.raw,
          });
          const prefix = parsed.maybe ? 'MAYBE ' : '';
          canonicalText = `${prefix}${parsed.fnName}(${formatReference(ref.kind.sigil, ref.name)}, ${posArgs[1].value}, ${targetCanonicalRef ?? quoteString(val)})`;
          const fieldLabel = field?.label ?? posArgs[1].value;
          plainPreview =
            parsed.fnName === 'SET'
              ? `${parsed.maybe ? 'Maybe: ' : ''}${ref.name}: ${fieldLabel} = ${val}`
              : parsed.fnName === 'ADD'
                ? `${ref.name}: add "${val}" to ${fieldLabel}`
                : `${ref.name}: remove "${val}" from ${fieldLabel}`;
          break;
        }

        case 'STATUS': {
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'STATUS expects (entry, value).',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          if (!ref.kind.statusFieldId) {
            stmtDiags.push({
              code: 'E_NO_STATUS_FIELD',
              severity: 'error',
              headline: `${ref.kind.name} does not have a status field configured.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          ensureStubNew(ref);
          const statusField = ref.kind.fields.find((f) => f.id === ref.kind.statusFieldId);
          const val = posArgs[1].value;
          if (
            statusField &&
            statusField.choices.length > 0 &&
            !statusField.choices.some((c) => c.value.toLowerCase() === val.toLowerCase())
          ) {
            stmtDiags.push({
              code: 'W_STATUS_NOT_IN_LIST',
              severity: 'warning',
              headline: `"${val}" is outside ${ref.kind.name}'s status options.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
          }
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'SET',
            entryId: ref.entryId,
            targetId: null,
            payload: {
              fieldId: ref.kind.statusFieldId,
              key: statusField?.label.toLowerCase() ?? 'status',
              value: val,
              certainty,
              evidence: chunk.evidence,
            },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}STATUS(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(val)})`;
          plainPreview = `${parsed.maybe ? 'Maybe: ' : ''}${ref.name} is ${val}`;
          break;
        }

        case 'ALIAS': {
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'ALIAS expects (entry, "alias name").',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          const aliasName = posArgs[1].value;
          const normAlias = normalizeName(aliasName);
          const ctxVal = namedArgs.get('ctx')?.value;
          const byArg = namedArgs.get('by');
          let byId: string | undefined;
          if (byArg && byArg.namedValueType === 'ref' && byArg.sigil) {
            const byRef = resolveRef(byArg.sigil, byArg.value, currentChapter, chunk.index, stmtDiags);
            if (byRef) byId = byRef.entryId;
          }

          // Dedupe alias
          const snap = getEntrySnapshot(ctx.index, entriesById, kindsById, ref.entryId, currentChapter);
          const alreadyOnEntry =
            snap?.aliases.some((a) => normalizeName(a.name) === normAlias) ||
            batchAliases.has(`${ref.entryId}|${normAlias}`);
          if (alreadyOnEntry) {
            stmtDiags.push({
              code: 'W_ALREADY_IN_APP',
              severity: 'warning',
              headline: `${ref.name} already has the alias "${aliasName}".`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            plainPreview = `${ref.name} already known as "${aliasName}"`;
            break;
          }

          // Conflict check against other entries
          for (const other of entriesById.values()) {
            if (other.id !== ref.entryId && normalizeName(other.name) === normAlias) {
              stmtDiags.push({
                code: 'W_ALIAS_CONFLICT',
                severity: 'warning',
                headline: `Another entry is already named "${other.name}".`,
                statementIndex: chunk.index,
                quickFixes: [],
              });
              break;
            }
          }

          ensureStubNew(ref);
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'ALIAS',
            entryId: ref.entryId,
            targetId: null,
            payload: { name: aliasName, ctx: ctxVal, byId, certainty, evidence: chunk.evidence },
            source: 'text',
            formulaText: chunk.raw,
          });
          batchAliases.add(`${ref.entryId}|${normAlias}`);
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}ALIAS(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(aliasName)}${ctxVal ? `, ctx: ${quoteString(ctxVal)}` : ''})`;
          plainPreview = `${ref.name} also known as "${aliasName}"${ctxVal ? ` (${ctxVal})` : ''}`;
          break;
        }

        case 'RENAME': {
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'RENAME expects (entry, "New Name").',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          const nextName = posArgs[1].value.trim();
          if (!nextName) {
            stmtDiags.push({
              code: 'E_SYNTAX',
              severity: 'error',
              headline: 'New name cannot be empty.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const noteText = namedArgs.get('note')?.value;
          if (normalizeName(ref.name) === normalizeName(nextName)) {
            stmtDiags.push({
              code: 'W_ALREADY_IN_APP',
              severity: 'warning',
              headline: `${ref.name} is already named "${nextName}" at ${ctx.story.vocabulary.unitShort} ${currentChapter}.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            plainPreview = `${ref.name} already named "${nextName}"`;
            break;
          }
          ensureStubNew(ref);
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'RENAME',
            entryId: ref.entryId,
            targetId: null,
            payload: {
              name: nextName,
              note: noteText,
              certainty,
              evidence: chunk.evidence,
            },
            source: 'text',
            formulaText: chunk.raw,
          });
          const prevRenames = batchRenames.get(ref.entryId) ?? [];
          prevRenames.push({ name: nextName, chapter: currentChapter });
          batchRenames.set(ref.entryId, prevRenames);
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}RENAME(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(nextName)}${noteText ? `, note: ${quoteString(noteText)}` : ''})`;
          plainPreview = `${parsed.maybe ? 'Maybe: ' : ''}${ref.name} → "${nextName}"${noteText ? ` (${noteText})` : ''}`;
          break;
        }

        case 'LINK': {
          if (posArgs.length !== 3 || posArgs[0].kind !== 'ref' || posArgs[2].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'LINK expects (fromEntry, relation, toEntry).',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const a = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          const b = resolveRef(posArgs[2].sigil!, posArgs[2].value, currentChapter, chunk.index, stmtDiags);
          if (!a || !b) break;
          const resolvedRel = resolveRelation(posArgs[1].value, a.kind, b.kind, chunk.index, stmtDiags);
          if (!resolvedRel) break;
          if (resolvedRel.isNew) needsAck = true;

          const fromRef = resolvedRel.swapped ? b : a;
          const toRef = resolvedRel.swapped ? a : b;
          const roleLabel = namedArgs.get('as')?.value;
          const noteText = namedArgs.get('note')?.value;

          addLinkOps(
            fromRef,
            resolvedRel.relation,
            toRef,
            currentChapter,
            certainty,
            roleLabel,
            noteText,
            chunk.evidence,
            chunk.raw,
            stmtId,
            chunk.index,
            stmtDiags,
            ops,
          );
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}LINK(${formatReference(fromRef.kind.sigil, fromRef.name)}, ${quoteString(resolvedRel.relation.name)}, ${formatReference(toRef.kind.sigil, toRef.name)}${roleLabel ? `, as: ${quoteString(roleLabel)}` : ''}${noteText ? `, note: ${quoteString(noteText)}` : ''})`;
          plainPreview = `${parsed.maybe ? 'Theory: ' : ''}${fromRef.name} ${resolvedRel.relation.name} ${toRef.name}${roleLabel ? ` as ${roleLabel}` : ''}`;
          break;
        }

        case 'UNLINK': {
          if (posArgs.length !== 3 || posArgs[0].kind !== 'ref' || posArgs[2].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'UNLINK expects (fromEntry, relation, toEntry).',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const a = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          const b = resolveRef(posArgs[2].sigil!, posArgs[2].value, currentChapter, chunk.index, stmtDiags);
          if (!a || !b) break;
          const resolvedRel = resolveRelation(posArgs[1].value, a.kind, b.kind, chunk.index, stmtDiags);
          if (!resolvedRel) break;

          const fromRef = resolvedRel.swapped ? b : a;
          const toRef = resolvedRel.swapped ? a : b;
          const activeLinks = getActiveLinks(ctx.index, currentChapter);
          const found = activeLinks.some(
            (l) =>
              l.relationTypeId === resolvedRel.relation.id &&
              ((l.fromId === fromRef.entryId && l.toId === toRef.entryId) ||
                (!resolvedRel.relation.directed && l.fromId === toRef.entryId && l.toId === fromRef.entryId)),
          ) || batchActiveLinks.some((bl) => bl.relId === resolvedRel.relation.id && bl.fromId === fromRef.entryId && bl.toId === toRef.entryId);

          if (!found) {
            stmtDiags.push({
              code: 'W_NO_ACTIVE_LINK',
              severity: 'warning',
              headline: `No active "${resolvedRel.relation.name}" link found between ${fromRef.name} and ${toRef.name}.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
          }

          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'UNLINK',
            entryId: fromRef.entryId,
            targetId: toRef.entryId,
            payload: { relationTypeId: resolvedRel.relation.id, targetId: toRef.entryId, evidence: chunk.evidence },
            source: 'text',
            formulaText: chunk.raw,
          });
          recordBatchUnlink(fromRef.entryId, toRef.entryId, resolvedRel.relation);
          canonicalText = `UNLINK(${formatReference(fromRef.kind.sigil, fromRef.name)}, ${quoteString(resolvedRel.relation.name)}, ${formatReference(toRef.kind.sigil, toRef.name)})`;
          plainPreview = `End link: ${fromRef.name} ${resolvedRel.relation.name} ${toRef.name}`;
          break;
        }

        case 'JOIN':
        case 'OWN':
        case 'MOVE': {
          const roleName: RoleName =
            parsed.fnName === 'JOIN' ? 'membership' : parsed.fnName === 'OWN' ? 'ownership' : 'location';
          const roleRel = getRoleRelation(roleName, parsed.fnName, chunk.index, stmtDiags);
          if (!roleRel) break;
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref' || posArgs[1].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: `${parsed.fnName} expects two entry references.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const a = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          const b = resolveRef(posArgs[1].sigil!, posArgs[1].value, currentChapter, chunk.index, stmtDiags);
          if (!a || !b) break;
          if (parsed.fnName === 'JOIN' && !b.kind.isGroup) {
            stmtDiags.push({
              code: 'E_NOT_GROUP',
              severity: 'error',
              headline: `${b.kind.name} "${b.name}" is not a group kind.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const roleLabel = namedArgs.get('as')?.value;
          addLinkOps(
            a,
            roleRel,
            b,
            currentChapter,
            certainty,
            roleLabel,
            undefined,
            chunk.evidence,
            chunk.raw,
            stmtId,
            chunk.index,
            stmtDiags,
            ops,
          );
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}${parsed.fnName}(${formatReference(a.kind.sigil, a.name)}, ${formatReference(b.kind.sigil, b.name)}${roleLabel ? `, as: ${quoteString(roleLabel)}` : ''})`;
          plainPreview = `${parsed.maybe ? 'Theory: ' : ''}${a.name} ${roleRel.name} ${b.name}${roleLabel ? ` as ${roleLabel}` : ''}`;
          break;
        }

        case 'LEAVE':
        case 'LOSE': {
          const roleName: RoleName = parsed.fnName === 'LEAVE' ? 'membership' : 'ownership';
          const roleRel = getRoleRelation(roleName, parsed.fnName, chunk.index, stmtDiags);
          if (!roleRel) break;
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref' || posArgs[1].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: `${parsed.fnName} expects two entry references.`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const a = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          const b = resolveRef(posArgs[1].sigil!, posArgs[1].value, currentChapter, chunk.index, stmtDiags);
          if (!a || !b) break;
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'UNLINK',
            entryId: a.entryId,
            targetId: b.entryId,
            payload: { relationTypeId: roleRel.id, targetId: b.entryId, evidence: chunk.evidence },
            source: 'text',
            formulaText: chunk.raw,
          });
          recordBatchUnlink(a.entryId, b.entryId, roleRel);
          canonicalText = `${parsed.fnName}(${formatReference(a.kind.sigil, a.name)}, ${formatReference(b.kind.sigil, b.name)})`;
          plainPreview = `${a.name} ends ${roleRel.name} ${b.name}`;
          break;
        }

        case 'EVENT': {
          const partRel = getRoleRelation('participation', 'EVENT', chunk.index, stmtDiags);
          if (!partRel) break;
          if (posArgs.length < 1 || posArgs[0].kind !== 'string') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'EVENT requires a title in quotes as the first argument.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const kindArg = namedArgs.get('kind')?.value;
          const timelineKind = kindArg
            ? ctx.kinds.find((k) => k.isTimeline && normalizeName(k.name) === normalizeName(kindArg))
            : firstTimelineKind;
          if (!timelineKind) {
            stmtDiags.push({
              code: 'E_KIND_MISMATCH',
              severity: 'error',
              headline: kindArg
                ? `No timeline kind named "${kindArg}" found.`
                : 'This story has no timeline kind configured for events.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }

          const title = posArgs[0].value;
          const evRef = resolveRef(timelineKind.sigil, title, currentChapter, chunk.index, stmtDiags);
          if (!evRef) break;
          ensureStubNew(evRef);

          const atArg = namedArgs.get('at');
          let atRef: ResolvedRef | null = null;
          if (atArg && atArg.namedValueType === 'ref' && atArg.sigil) {
            atRef = resolveRef(atArg.sigil, atArg.value, currentChapter, chunk.index, stmtDiags);
            if (atRef) ensureStubNew(atRef);
          }

          const timeLabel = namedArgs.get('time')?.value;
          const untilArg = namedArgs.get('until')?.value;
          const untilNum = untilArg !== undefined ? Number(untilArg) : undefined;
          const noteText = namedArgs.get('note')?.value;

          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'EVENT',
            entryId: evRef.entryId,
            targetId: atRef?.entryId ?? null,
            payload: {
              title,
              atId: atRef?.entryId,
              timeLabel,
              until: untilNum !== undefined && !Number.isNaN(untilNum) ? untilNum : undefined,
              note: noteText,
              evidence: chunk.evidence,
            },
            source: 'text',
            formulaText: chunk.raw,
          });

          const participantNames: string[] = [];
          const participantCanonical: string[] = [];
          for (let p = 1; p < posArgs.length; p++) {
            const pa = posArgs[p];
            if (pa.kind !== 'ref') continue;
            const pRef = resolveRef(pa.sigil!, pa.value, currentChapter, chunk.index, stmtDiags);
            if (!pRef) continue;
            ensureStubNew(pRef);
            participantNames.push(pRef.name);
            participantCanonical.push(formatReference(pRef.kind.sigil, pRef.name));
            ops.push({
              chapter: currentChapter,
              statementId: stmtId,
              op: 'LINK',
              entryId: pRef.entryId,
              targetId: evRef.entryId,
              payload: { relationTypeId: partRel.id, targetId: evRef.entryId, certainty: 'confirmed', evidence: chunk.evidence },
              source: 'text',
              formulaText: chunk.raw,
            });
          }

          canonicalText = `EVENT(${quoteString(title)}${participantCanonical.length ? `, ${participantCanonical.join(', ')}` : ''}${atRef ? `, at: ${formatReference(atRef.kind.sigil, atRef.name)}` : ''}${timeLabel ? `, time: ${quoteString(timeLabel)}` : ''}${untilNum !== undefined ? `, until: ${untilNum}` : ''})`;
          plainPreview = `Event "${title}"${participantNames.length ? ` with ${participantNames.join(', ')}` : ''}${atRef ? ` at ${atRef.name}` : ''}`;
          break;
        }

        case 'SEEN': {
          if (posArgs.length < 1 || !posArgs.every((a) => a.kind === 'ref')) {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'SEEN expects one or more entry references.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const refs: ResolvedRef[] = [];
          for (const pa of posArgs) {
            const r = resolveRef(pa.sigil!, pa.value, currentChapter, chunk.index, stmtDiags);
            if (r) {
              ensureStubNew(r);
              refs.push(r);
            }
          }
          if (refs.length > 0) {
            ops.push({
              chapter: currentChapter,
              statementId: stmtId,
              op: 'SEEN',
              entryId: refs[0].entryId,
              targetId: null,
              payload: { entryIds: refs.map((r) => r.entryId) },
              source: 'text',
              formulaText: chunk.raw,
            });
            canonicalText = `SEEN(${refs.map((r) => formatReference(r.kind.sigil, r.name)).join(', ')})`;
            plainPreview = `Present in ${ctx.story.vocabulary.unitShort} ${currentChapter}: ${refs.map((r) => r.name).join(', ')}`;
          }
          break;
        }

        case 'QUOTE': {
          if (!checkFeature('quotes', 'Quotes', chunk.index, stmtDiags)) break;
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'QUOTE expects (entry, "quoted text").',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          ensureStubNew(ref);
          const pageVal = namedArgs.get('page')?.value;
          const pageNum = pageVal !== undefined ? Number(pageVal) : undefined;
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'QUOTE',
            entryId: ref.entryId,
            targetId: null,
            payload: { text: posArgs[1].value, page: pageNum, certainty },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}QUOTE(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(posArgs[1].value)}${pageNum !== undefined ? `, page: ${pageNum}` : ''})`;
          plainPreview = `${parsed.maybe ? 'Maybe quote' : 'Quote'} on ${ref.name}: "${posArgs[1].value}"`;
          break;
        }

        case 'NOTE': {
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'NOTE expects (entry, "observation").',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const ref = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          if (!ref) break;
          ensureStubNew(ref);
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'NOTE',
            entryId: ref.entryId,
            targetId: null,
            payload: { text: posArgs[1].value, certainty },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `${parsed.maybe ? 'MAYBE ' : ''}NOTE(${formatReference(ref.kind.sigil, ref.name)}, ${quoteString(posArgs[1].value)})`;
          plainPreview = `${parsed.maybe ? 'Maybe note' : 'Note'} on ${ref.name}: ${posArgs[1].value}`;
          break;
        }

        case 'MERGE': {
          if (posArgs.length !== 2 || posArgs[0].kind !== 'ref' || posArgs[1].kind !== 'ref') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'MERGE expects (survivingEntry, absorbedEntry).',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const keep = resolveRef(posArgs[0].sigil!, posArgs[0].value, currentChapter, chunk.index, stmtDiags);
          const abs = resolveRef(posArgs[1].sigil!, posArgs[1].value, currentChapter, chunk.index, stmtDiags);
          if (!keep || !abs) break;
          if (keep.entryId === abs.entryId) {
            stmtDiags.push({
              code: 'E_SELF_LINK',
              severity: 'error',
              headline: 'Cannot merge an entry into itself.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'MERGE',
            entryId: keep.entryId,
            targetId: abs.entryId,
            payload: { absorbedId: abs.entryId },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `MERGE(${formatReference(keep.kind.sigil, keep.name)}, ${formatReference(abs.kind.sigil, abs.name)})`;
          plainPreview = `Merge ${abs.name} into ${keep.name} from ${ctx.story.vocabulary.unitShort} ${currentChapter}`;
          break;
        }

        case 'CHAPTER': {
          if (!checkFeature('journal', `${ctx.story.vocabulary.unitSingular} journal`, chunk.index, stmtDiags)) break;
          if (posArgs.length !== 1 || posArgs[0].kind !== 'string') {
            stmtDiags.push({
              code: 'E_ARG_COUNT',
              severity: 'error',
              headline: 'CHAPTER expects a title in quotes.',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const summary = namedArgs.get('summary')?.value;
          ops.push({
            chapter: currentChapter,
            statementId: stmtId,
            op: 'CHAPTER',
            entryId: null,
            targetId: null,
            payload: { title: posArgs[0].value, summary },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `CHAPTER(${quoteString(posArgs[0].value)}${summary ? `, summary: ${quoteString(summary)}` : ''})`;
          plainPreview = `${ctx.story.vocabulary.unitShort} ${currentChapter}: "${posArgs[0].value}"`;
          break;
        }

        case 'ARC': {
          if (!checkFeature('arcs', ctx.story.vocabulary.arcPlural, chunk.index, stmtDiags)) break;
          if (posArgs.length !== 3 || posArgs[0].kind !== 'string' || posArgs[1].kind !== 'number' || posArgs[2].kind !== 'number') {
            stmtDiags.push({
              code: 'E_BAD_ARC',
              severity: 'error',
              headline: 'ARC expects ("Name", startNumber, endNumber).',
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          const from = Number(posArgs[1].value);
          const to = Number(posArgs[2].value);
          if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
            stmtDiags.push({
              code: 'E_BAD_ARC',
              severity: 'error',
              headline: `Arc end (${to}) must be greater than or equal to start (${from}).`,
              statementIndex: chunk.index,
              quickFixes: [],
            });
            break;
          }
          ops.push({
            chapter: from,
            statementId: stmtId,
            op: 'ARC',
            entryId: null,
            targetId: null,
            payload: { arcName: posArgs[0].value, from, to },
            source: 'text',
            formulaText: chunk.raw,
          });
          canonicalText = `ARC(${quoteString(posArgs[0].value)}, ${from}, ${to})`;
          plainPreview = `${ctx.story.vocabulary.arcSingular} "${posArgs[0].value}" (${from}–${to})`;
          break;
        }
      }
    }

    const hasStmtError = stmtDiags.some((d) => d.severity === 'error');
    allDiagnostics.push(...stmtDiags);
    plannedStatements.push({
      index: chunk.index,
      statementId: stmtId,
      chapter: currentChapter,
      rawText: chunk.raw,
      canonicalText,
      plainPreview,
      evidence: chunk.evidence,
      ops: hasStmtError ? [] : ops,
      diagnostics: stmtDiags,
      valid: !hasStmtError && !needsAck,
      needsAcknowledgement: needsAck,
    });
  }

  return {
    statements: plannedStatements,
    stubEntries,
    newRelations,
    diagnostics: allDiagnostics,
    hasErrors: allDiagnostics.some((d) => d.severity === 'error'),
    validCount: plannedStatements.filter((s) => s.valid).length,
  };
}

/**
 * Applies all valid statements of an ExecutionPlan to the database atomically.
 * Supports replacing an existing statement in place (preserving its seq position) for Amendment A8.2.
 */
export function applyExecutionPlan(
  db: ChronicleDatabase,
  storyId: string,
  plan: ExecutionPlan,
  source: OpSource,
  options?: { replaceStatementId?: string; autoAcknowledgeRelations?: boolean },
): { db: ChronicleDatabase; batchId: string; appliedCount: number; createdEntryIds: string[] } {
  const validStatements = plan.statements.filter(
    (s) => s.valid || (options?.autoAcknowledgeRelations && s.needsAcknowledgement && !s.diagnostics.some((d) => d.severity === 'error')),
  );
  if (validStatements.length === 0) {
    return { db, batchId: '', appliedCount: 0, createdEntryIds: [] };
  }

  const now = Date.now();
  const batchId = createId('batch');
  const tempEntryMap = new Map<string, string>();
  const tempRelMap = new Map<string, string>();

  // Determine referenced temp IDs from valid statements
  const usedIds = new Set<string>();
  const usedRelIds = new Set<string>();
  for (const s of validStatements) {
    for (const op of s.ops) {
      if (op.entryId) usedIds.add(op.entryId);
      if (op.targetId) usedIds.add(op.targetId);
      if (op.payload.targetId) usedIds.add(op.payload.targetId);
      if (op.payload.atId) usedIds.add(op.payload.atId);
      if (op.payload.entryIds) op.payload.entryIds.forEach((id) => usedIds.add(id));
      if (op.payload.relationTypeId) usedRelIds.add(op.payload.relationTypeId);
    }
  }

  const newEntries: Entry[] = [];
  for (const stub of plan.stubEntries) {
    if (!usedIds.has(stub.tempId)) continue;
    const realId = createId('ent');
    tempEntryMap.set(stub.tempId, realId);
    newEntries.push({
      id: realId,
      storyId,
      kindId: stub.kindId,
      name: stub.name,
      pinned: false,
      minor: false,
      createdAt: now,
      deletedAt: null,
    });
  }

  const newRels: RelationType[] = [];
  for (const nr of plan.newRelations) {
    if (!usedRelIds.has(nr.tempId)) continue;
    const realId = createId('rel');
    tempRelMap.set(nr.tempId, realId);
    newRels.push({
      id: realId,
      storyId,
      code: normalizePhrase(nr.name).replace(/\s+/g, '_'),
      name: nr.name,
      reverseName: nr.name,
      directed: nr.directed,
      color: '#64748B',
      lineStyle: 'solid',
      allowedSourceKindIds: [],
      allowedTargetKindIds: [],
      phrases: [nr.name],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: nr.name,
      sheetReverseHeading: nr.name,
      showOnMap: true,
      showOnCapture: false,
      captureLabel: `${nr.name}...`,
      aiHint: '',
      archived: false,
    });
  }

  const mapEntryId = (id: string | null | undefined): string | null => {
    if (!id) return null;
    return tempEntryMap.get(id) ?? id;
  };
  const mapRelId = (id: string | undefined): string | undefined => {
    if (!id) return undefined;
    return tempRelMap.get(id) ?? id;
  };

  let logs = db.logs.slice();
  let baseSeq = logs.reduce((max, l) => (l.storyId === storyId ? Math.max(max, l.seq) : max), 0);

  // If replacing an existing statement, soft-delete its old ops and reuse its seq
  let replaceSeq: number | null = null;
  if (options?.replaceStatementId) {
    const oldOps = logs.filter((l) => l.statementId === options.replaceStatementId && l.deletedAt === null);
    if (oldOps.length > 0) {
      replaceSeq = oldOps[0].seq;
      logs = logs.map((l) =>
        l.statementId === options.replaceStatementId && l.deletedAt === null
          ? { ...l, deletedAt: now }
          : l,
      );
    }
  }

  const appendedOps: LogOp[] = [];
  for (const stmt of validStatements) {
    const seq = replaceSeq !== null ? replaceSeq : ++baseSeq;
    let sub = 0;
    for (const op of stmt.ops) {
      const payload = { ...op.payload };
      if (payload.targetId) payload.targetId = mapEntryId(payload.targetId) ?? undefined;
      if (payload.atId) payload.atId = mapEntryId(payload.atId) ?? undefined;
      if (payload.absorbedId) payload.absorbedId = mapEntryId(payload.absorbedId) ?? undefined;
      if (payload.byId) payload.byId = mapEntryId(payload.byId) ?? undefined;
      if (payload.entryIds) {
        payload.entryIds = payload.entryIds.map((eid) => mapEntryId(eid)!).filter(Boolean);
      }
      if (payload.relationTypeId) payload.relationTypeId = mapRelId(payload.relationTypeId);

      appendedOps.push({
        id: createId('op'),
        storyId,
        chapter: op.chapter,
        seq,
        sub: sub++,
        batchId,
        statementId: stmt.statementId,
        op: op.op,
        entryId: mapEntryId(op.entryId),
        targetId: mapEntryId(op.targetId),
        payload,
        source,
        formulaText: stmt.canonicalText || op.formulaText,
        createdAt: now,
        editedAt: replaceSeq !== null ? now : null,
        deletedAt: null,
      });
    }
  }

  return {
    db: {
      ...db,
      entries: [...db.entries, ...newEntries],
      relationTypes: [...db.relationTypes, ...newRels],
      logs: [...logs, ...appendedOps],
    },
    batchId,
    appliedCount: validStatements.length,
    createdEntryIds: newEntries.map((e) => e.id),
  };
}

/**
 * Undoes an entire batch atomically by soft-deleting its ops and any stub entries only created by it.
 */
export function undoBatch(db: ChronicleDatabase, batchId: string): ChronicleDatabase {
  const now = Date.now();
  const batchOps = db.logs.filter((l) => l.batchId === batchId && l.deletedAt === null);
  if (batchOps.length === 0) return db;

  const newEntryIds = new Set(
    batchOps.filter((o) => o.op === 'NEW' && o.entryId).map((o) => o.entryId!),
  );

  const nextLogs = db.logs.map((l) =>
    l.batchId === batchId && l.deletedAt === null ? { ...l, deletedAt: now } : l,
  );

  // Soft-delete stub entries that have zero remaining non-deleted ops
  const nextEntries = db.entries.map((e) => {
    if (!newEntryIds.has(e.id) || e.deletedAt !== null) return e;
    const hasRemaining = nextLogs.some(
      (l) => l.deletedAt === null && (l.entryId === e.id || l.targetId === e.id),
    );
    return hasRemaining ? e : { ...e, deletedAt: now };
  });

  return { ...db, logs: nextLogs, entries: nextEntries };
}

/**
 * Dependency check before deleting a statement (Amendment A8.2 / 9.4).
 * Returns any other active operations that depend on an entry created ONLY by this statement.
 */
export function findDependentOps(db: ChronicleDatabase, statementId: string): LogOp[] {
  const targetOps = db.logs.filter((l) => l.statementId === statementId && l.deletedAt === null);
  const createdEntries = new Set(
    targetOps.filter((o) => o.op === 'NEW' && o.entryId).map((o) => o.entryId!),
  );
  if (createdEntries.size === 0) return [];

  const deps: LogOp[] = [];
  for (const eid of createdEntries) {
    const otherNew = db.logs.some(
      (l) =>
        l.deletedAt === null &&
        l.statementId !== statementId &&
        l.op === 'NEW' &&
        l.entryId === eid,
    );
    if (otherNew) continue;
    for (const l of db.logs) {
      if (l.deletedAt !== null || l.statementId === statementId) continue;
      if (
        l.entryId === eid ||
        l.targetId === eid ||
        l.payload.atId === eid ||
        l.payload.entryIds?.includes(eid)
      ) {
        deps.push(l);
      }
    }
  }
  return deps;
}

export function softDeleteStatement(
  db: ChronicleDatabase,
  statementId: string,
  cascade: boolean,
): ChronicleDatabase {
  const now = Date.now();
  const deps = findDependentOps(db, statementId);
  if (deps.length > 0 && !cascade) {
    return db;
  }
  const stmtIdsToDelete = new Set<string>([statementId]);
  if (cascade) {
    for (const d of deps) stmtIdsToDelete.add(d.statementId);
  }

  const nextLogs = db.logs.map((l) =>
    stmtIdsToDelete.has(l.statementId) && l.deletedAt === null ? { ...l, deletedAt: now } : l,
  );

  // Soft-delete entries whose NEW op was removed and have no remaining ops
  const affectedEntries = new Set(
    db.logs
      .filter((l) => stmtIdsToDelete.has(l.statementId) && l.op === 'NEW' && l.entryId)
      .map((l) => l.entryId!),
  );
  const nextEntries = db.entries.map((e) => {
    if (!affectedEntries.has(e.id) || e.deletedAt !== null) return e;
    const stillHasOps = nextLogs.some((l) => l.deletedAt === null && l.entryId === e.id);
    return stillHasOps ? e : { ...e, deletedAt: now };
  });

  return { ...db, logs: nextLogs, entries: nextEntries };
}

export function restoreSoftDeletedStatement(db: ChronicleDatabase, statementId: string): ChronicleDatabase {
  const restoredOps = db.logs.filter((l) => l.statementId === statementId && l.deletedAt !== null);
  const entryIds = new Set<string>();
  for (const o of restoredOps) {
    if (o.entryId) entryIds.add(o.entryId);
    if (o.targetId) entryIds.add(o.targetId);
  }
  return {
    ...db,
    logs: db.logs.map((l) => (l.statementId === statementId ? { ...l, deletedAt: null } : l)),
    entries: db.entries.map((e) => (entryIds.has(e.id) ? { ...e, deletedAt: null } : e)),
  };
}

/**
 * Helper to compile & apply a raw script cleanly against a story (used by fixtures, seeders, and batch apply).
 */
export function runFormulaScript(
  db: ChronicleDatabase,
  storyId: string,
  script: string,
  defaultChapter: UnitNumber,
  source: OpSource = 'text',
  options?: { allowSigilLess?: boolean; autoAcknowledgeRelations?: boolean },
): { db: ChronicleDatabase; plan: ExecutionPlan; batchId: string } {
  const story = db.stories.find((s) => s.id === storyId)!;
  const kinds = db.kinds.filter((k) => k.storyId === storyId);
  const relationTypes = db.relationTypes.filter((r) => r.storyId === storyId);
  const entries = db.entries.filter((e) => e.storyId === storyId);
  const index = buildStoryIndex(storyId, db.logs, relationTypes);

  const plan = compileFormulas(script, {
    story,
    kinds,
    relationTypes,
    entries,
    index,
    defaultChapter,
    allowSigilLess: options?.allowSigilLess ?? false,
    acknowledgedRelations: options?.autoAcknowledgeRelations
      ? new Set(
          // Pre-acknowledge unknown relations when running trusted scripts
          Array.from({ length: 0 }),
        )
      : undefined,
  });

  const applied = applyExecutionPlan(db, storyId, plan, source, {
    autoAcknowledgeRelations: options?.autoAcknowledgeRelations,
  });
  return { db: applied.db, plan, batchId: applied.batchId };
}

/**
 * Change an entry's kind while optionally remapping existing field IDs to fields on the target kind (A8.3).
 * Unmapped fields or fields mapped to '__keep__' retain their stored value as custom fields.
 */
export function changeEntryKindWithMapping(
  db: ChronicleDatabase,
  entryId: string,
  newKindId: string,
  fieldMap: Record<string, string> = {},
): ChronicleDatabase {
  const targetKind = db.kinds.find((k) => k.id === newKindId);
  if (!targetKind) return db;
  const fieldLabelById = new Map(targetKind.fields.map((f) => [f.id, f.label.toLowerCase()]));

  const nextEntries = db.entries.map((e) =>
    e.id === entryId ? { ...e, kindId: newKindId } : e,
  );

  const hasMappings = Object.keys(fieldMap).length > 0;
  const nextLogs = hasMappings
    ? db.logs.map((op) => {
        if (op.deletedAt !== null || op.entryId !== entryId) return op;
        const isFieldOp =
          op.op === 'SET' ||
          op.op === 'ADD' ||
          op.op === 'DROP' ||
          (op.op === 'CONFIRM' && op.payload.confirmOp === 'SET');
        if (!isFieldOp) return op;
        const oldKey = op.payload.fieldId ?? op.payload.key;
        if (!oldKey) return op;
        const mapped = fieldMap[oldKey];
        if (!mapped || mapped === '__keep__' || mapped === oldKey) return op;
        return {
          ...op,
          payload: {
            ...op.payload,
            fieldId: mapped,
            key: fieldLabelById.get(mapped) ?? op.payload.key,
          },
        };
      })
    : db.logs;

  return {
    ...db,
    entries: nextEntries,
    logs: nextLogs,
  };
}

/**
 * Archive a relation type, optionally reassigning all active link/unlink/confirm ops
 * and story roleMap references to another active relation type (A5 / A8.4).
 */
export function reassignRelationAndArchive(
  db: ChronicleDatabase,
  storyId: string,
  oldRelId: string,
  reassignToRelId: string | null,
): ChronicleDatabase {
  const validTarget =
    reassignToRelId && reassignToRelId !== oldRelId
      ? db.relationTypes.find((r) => r.storyId === storyId && r.id === reassignToRelId && !r.archived)
      : null;

  const nextLogs = validTarget
    ? db.logs.map((op) => {
        if (op.storyId !== storyId || op.deletedAt !== null) return op;
        if (op.payload.relationTypeId !== oldRelId) return op;
        return {
          ...op,
          payload: {
            ...op.payload,
            relationTypeId: validTarget.id,
          },
        };
      })
    : db.logs;

  const nextStories = db.stories.map((s) => {
    if (s.id !== storyId) return s;
    const nextRoleMap: Story['roleMap'] = { ...s.roleMap };
    const roles: Array<keyof Story['roleMap']> = [
      'membership',
      'ownership',
      'location',
      'participation',
    ];
    for (const role of roles) {
      if (nextRoleMap[role] === oldRelId) {
        nextRoleMap[role] = validTarget ? validTarget.id : null;
      }
    }
    return { ...s, roleMap: nextRoleMap };
  });

  const nextRelations = db.relationTypes.map((r) =>
    r.id === oldRelId ? { ...r, archived: true } : r,
  );

  return {
    ...db,
    stories: nextStories,
    relationTypes: nextRelations,
    logs: nextLogs,
  };
}

/**
 * Copy an entry's name, description, and aliases from another story into the target story at Chapter 0 (Section 7).
 */
export function fetchEntryFromAnotherStory(
  db: ChronicleDatabase,
  sourceEntryId: string,
  targetStoryId: string,
  targetKindId: string,
): { db: ChronicleDatabase; newEntryId: string | null } {
  const sourceEntry = db.entries.find((e) => e.id === sourceEntryId && e.deletedAt === null);
  const targetKind = db.kinds.find((k) => k.id === targetKindId && k.storyId === targetStoryId);
  if (!sourceEntry || !targetKind) return { db, newEntryId: null };

  const sourceStory = db.stories.find((s) => s.id === sourceEntry.storyId);
  const sourceRels = db.relationTypes.filter((r) => r.storyId === sourceEntry.storyId);
  const sourceEntriesMap = new Map(
    db.entries.filter((e) => e.storyId === sourceEntry.storyId).map((e) => [e.id, e]),
  );
  const sourceKindsMap = new Map(
    db.kinds.filter((k) => k.storyId === sourceEntry.storyId).map((k) => [k.id, k]),
  );
  const sourceIndex = buildStoryIndex(sourceEntry.storyId, db.logs, sourceRels);
  const snap = getEntrySnapshot(
    sourceIndex,
    sourceEntriesMap,
    sourceKindsMap,
    sourceEntry.id,
    sourceStory?.viewChapter ?? sourceIndex.maxChapter,
    { showFuture: true },
  );

  const now = Date.now();
  const newEntryId = createId('ent');
  const batchId = createId('batch');
  const existingTargetLogs = db.logs.filter((l) => l.storyId === targetStoryId);
  let seq = existingTargetLogs.reduce((max, l) => Math.max(max, l.seq), 0) + 1;

  const newEntry: Entry = {
    id: newEntryId,
    storyId: targetStoryId,
    kindId: targetKind.id,
    name: sourceEntry.name,
    pinned: false,
    minor: false,
    createdAt: now,
    deletedAt: null,
  };

  const newOps: LogOp[] = [];
  const newStmtId = createId('stmt');
  newOps.push({
    id: createId('op'),
    storyId: targetStoryId,
    chapter: 0,
    seq: seq++,
    sub: 0,
    batchId,
    statementId: newStmtId,
    op: 'NEW',
    entryId: newEntryId,
    targetId: null,
    payload: {
      name: sourceEntry.name,
      certainty: 'confirmed',
    },
    source: 'tap',
    formulaText: `NEW(${formatReference(targetKind.sigil, sourceEntry.name)})`,
    createdAt: now,
    editedAt: null,
    deletedAt: null,
  });

  if (snap?.description) {
    newOps.push({
      id: createId('op'),
      storyId: targetStoryId,
      chapter: 0,
      seq: seq++,
      sub: 0,
      batchId,
      statementId: createId('stmt'),
      op: 'DESC',
      entryId: newEntryId,
      targetId: null,
      payload: {
        text: snap.description,
        certainty: 'confirmed',
      },
      source: 'tap',
      formulaText: `DESC(${formatReference(targetKind.sigil, sourceEntry.name)}, ${quoteString(snap.description)})`,
      createdAt: now,
      editedAt: null,
      deletedAt: null,
    });
  }

  if (snap && snap.aliases.length > 0) {
    for (const al of snap.aliases) {
      newOps.push({
        id: createId('op'),
        storyId: targetStoryId,
        chapter: 0,
        seq: seq++,
        sub: 0,
        batchId,
        statementId: createId('stmt'),
        op: 'ALIAS',
        entryId: newEntryId,
        targetId: null,
        payload: {
          name: al.name,
          ctx: al.ctx,
          certainty: al.certainty,
        },
        source: 'tap',
        formulaText: `ALIAS(${formatReference(targetKind.sigil, sourceEntry.name)}, ${quoteString(al.name)})`,
        createdAt: now,
        editedAt: null,
        deletedAt: null,
      });
    }
  }

  return {
    db: {
      ...db,
      entries: [...db.entries, newEntry],
      logs: [...db.logs, ...newOps],
    },
    newEntryId,
  };
}

/**
 * Replace all active ops of an existing batch with a newly compiled ExecutionPlan atomically.
 */
export function replaceBatchOps(
  db: ChronicleDatabase,
  storyId: string,
  batchId: string,
  newPlan: ExecutionPlan,
  source: OpSource = 'text',
): { db: ChronicleDatabase; batchId: string } {
  const withoutOld = undoBatch(db, batchId);
  return applyExecutionPlan(withoutOld, storyId, newPlan, source);
}

