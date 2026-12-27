export type GlobalShortcutAction =
  | 'toggle_search'
  | 'undo'
  | 'redo'
  | 'open_shortcuts'
  | 'open_capture'
  | 'chapter_prev'
  | 'chapter_next'
  | 'chapter_prev_10'
  | 'chapter_next_10'
  | 'nav_back'
  | 'nav_forward';

export interface ShortcutKeyLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export interface ShortcutResolutionContext {
  isEditableTarget: boolean;
  hasBlockingModal: boolean;
}

export interface ShortcutDocItem {
  keys: string[];
  label: string;
  detail?: string;
}

export interface ShortcutDocGroup {
  title: string;
  items: ShortcutDocItem[];
}

export const SHORTCUT_GROUPS: ShortcutDocGroup[] = [
  {
    title: 'Capture & Editing',
    items: [
      { keys: ['C'], label: 'Open Quick Capture', detail: 'Logs at the current viewing chapter' },
      { keys: ['⌘/Ctrl', 'Z'], label: 'Undo last edit' },
      { keys: ['⌘/Ctrl', '⇧', 'Z'], label: 'Redo edit', detail: 'Or Ctrl+Y on Windows/Linux' },
    ],
  },
  {
    title: 'Chapter Scrubbing',
    items: [
      { keys: ['['], label: 'Previous chapter (-1)' },
      { keys: [']'], label: 'Next chapter (+1)', detail: 'Respects Spoiler Lock' },
      { keys: ['⇧', '['], label: 'Jump back 10 chapters' },
      { keys: ['⇧', ']'], label: 'Jump forward 10 chapters' },
    ],
  },
  {
    title: 'Navigation & Search',
    items: [
      { keys: ['⌘/Ctrl', 'K'], label: 'Global Search & Quick Jump' },
      { keys: ['Alt', '←'], label: 'Navigate back' },
      { keys: ['Alt', '→'], label: 'Navigate forward' },
      { keys: ['?'], label: 'Open keyboard shortcuts' },
      { keys: ['Esc'], label: 'Close active dialog or drawer' },
    ],
  },
];

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function' && el.getAttribute('role') === 'textbox') return true;
  return false;
}

/**
 * Resolves a global desktop keyboard shortcut deterministically while never
 * interfering with text inputs, modals, or browser-reserved chords.
 */
export function resolveGlobalShortcut(
  event: ShortcutKeyLike,
  ctx: ShortcutResolutionContext,
): GlobalShortcutAction | null {
  const mod = Boolean(event.metaKey || event.ctrlKey);
  const alt = Boolean(event.altKey);
  const shift = Boolean(event.shiftKey);
  const key = event.key;
  const lower = key.toLowerCase();

  // Cmd/Ctrl+K works even when focused inside inputs to summon Quick Search
  if (mod && !alt && lower === 'k') {
    return 'toggle_search';
  }

  // Never intercept typing inside inputs/textareas/selects/contenteditable
  if (ctx.isEditableTarget) return null;

  // Undo / Redo
  if (mod && !alt) {
    if (lower === 'z' && !shift) return 'undo';
    if ((lower === 'z' && shift) || lower === 'y') return 'redo';
    return null;
  }

  // Alt+Left / Alt+Right history navigation (skip when a modal is open)
  if (alt && !mod && !shift && !ctx.hasBlockingModal) {
    if (key === 'ArrowLeft') return 'nav_back';
    if (key === 'ArrowRight') return 'nav_forward';
    return null;
  }

  if (alt || mod || ctx.hasBlockingModal) return null;

  // Single-key shortcuts (only when no modal is blocking)
  if (key === '?') return 'open_shortcuts';
  if (lower === 'c' && !shift) return 'open_capture';
  if (key === '[') return 'chapter_prev';
  if (key === ']') return 'chapter_next';
  if (key === '{') return 'chapter_prev_10';
  if (key === '}') return 'chapter_next_10';

  return null;
}
