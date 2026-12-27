import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEditableKeyboardTarget,
  resolveGlobalShortcut,
} from './keyboardShortcuts';

test('resolveGlobalShortcut handles Cmd/Ctrl+K even inside editable fields or modals', () => {
  assert.equal(
    resolveGlobalShortcut(
      { key: 'k', metaKey: true },
      { isEditableTarget: true, hasBlockingModal: true },
    ),
    'toggle_search',
  );
  assert.equal(
    resolveGlobalShortcut(
      { key: 'K', ctrlKey: true },
      { isEditableTarget: false, hasBlockingModal: false },
    ),
    'toggle_search',
  );
});

test('resolveGlobalShortcut blocks non-search shortcuts inside editable targets', () => {
  const ctx = { isEditableTarget: true, hasBlockingModal: false };
  assert.equal(resolveGlobalShortcut({ key: '?' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: 'c' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: '[' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: ']' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: 'z', metaKey: true }, ctx), null);
});

test('resolveGlobalShortcut handles undo and redo chords', () => {
  const ctx = { isEditableTarget: false, hasBlockingModal: false };
  assert.equal(resolveGlobalShortcut({ key: 'z', ctrlKey: true }, ctx), 'undo');
  assert.equal(
    resolveGlobalShortcut({ key: 'z', metaKey: true, shiftKey: true }, ctx),
    'redo',
  );
  assert.equal(resolveGlobalShortcut({ key: 'y', ctrlKey: true }, ctx), 'redo');
});

test('resolveGlobalShortcut handles chapter scrubbing, capture, help, and history navigation', () => {
  const ctx = { isEditableTarget: false, hasBlockingModal: false };
  assert.equal(resolveGlobalShortcut({ key: '[' }, ctx), 'chapter_prev');
  assert.equal(resolveGlobalShortcut({ key: ']' }, ctx), 'chapter_next');
  assert.equal(resolveGlobalShortcut({ key: '{', shiftKey: true }, ctx), 'chapter_prev_10');
  assert.equal(resolveGlobalShortcut({ key: '}', shiftKey: true }, ctx), 'chapter_next_10');
  assert.equal(resolveGlobalShortcut({ key: 'c' }, ctx), 'open_capture');
  assert.equal(resolveGlobalShortcut({ key: 'C', shiftKey: true }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: '?', shiftKey: true }, ctx), 'open_shortcuts');
  assert.equal(resolveGlobalShortcut({ key: 'ArrowLeft', altKey: true }, ctx), 'nav_back');
  assert.equal(resolveGlobalShortcut({ key: 'ArrowRight', altKey: true }, ctx), 'nav_forward');
});

test('resolveGlobalShortcut suppresses single-key & Alt shortcuts when a blocking modal is open', () => {
  const ctx = { isEditableTarget: false, hasBlockingModal: true };
  assert.equal(resolveGlobalShortcut({ key: '[' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: ']' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: 'c' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: '?' }, ctx), null);
  assert.equal(resolveGlobalShortcut({ key: 'ArrowLeft', altKey: true }, ctx), null);
});

test('isEditableKeyboardTarget detects inputs, textareas, selects, contentEditable, and role=textbox', () => {
  assert.equal(isEditableKeyboardTarget({ tagName: 'INPUT' } as unknown as EventTarget), true);
  assert.equal(isEditableKeyboardTarget({ tagName: 'textarea' } as unknown as EventTarget), true);
  assert.equal(isEditableKeyboardTarget({ tagName: 'SELECT' } as unknown as EventTarget), true);
  assert.equal(
    isEditableKeyboardTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    true,
  );
  assert.equal(
    isEditableKeyboardTarget({
      tagName: 'DIV',
      getAttribute: (n: string) => (n === 'role' ? 'textbox' : null),
    } as unknown as EventTarget),
    true,
  );
  assert.equal(isEditableKeyboardTarget({ tagName: 'BUTTON' } as unknown as EventTarget), false);
  assert.equal(isEditableKeyboardTarget(null), false);
});
