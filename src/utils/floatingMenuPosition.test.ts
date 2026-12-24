import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFloatingMenuRect } from './floatingMenuPosition';

test('anchors directly below trigger with exact left alignment on desktop', () => {
  const res = computeFloatingMenuRect({
    triggerRect: { left: 574, right: 750, top: 254, bottom: 284, width: 176, height: 30 },
    viewportWidth: 1440,
    viewportHeight: 900,
  });

  assert.equal(res.visible, true);
  assert.equal(res.placement, 'below');
  assert.equal(res.left, 574);
  assert.equal(res.top, 288);
  assert.equal(res.width, 230);
  assert.equal(res.maxListHeight, 240);
});

test('clamps horizontally inside narrow mobile viewport when trigger is near right edge', () => {
  const res = computeFloatingMenuRect({
    triggerRect: { left: 260, right: 380, top: 120, bottom: 150, width: 120, height: 30 },
    viewportWidth: 390,
    viewportHeight: 844,
    minWidth: 260,
    maxWidth: 320,
  });

  assert.equal(res.visible, true);
  assert.equal(res.placement, 'below');
  assert.equal(res.width, 260);
  // 390 - 260 - 8 = 122
  assert.equal(res.left, 122);
  assert.ok(res.left >= 8);
  assert.ok(res.left + res.width <= 382);
});

test('flips above trigger when near bottom of viewport and shrinks list height if tight', () => {
  const res = computeFloatingMenuRect({
    triggerRect: { left: 100, right: 260, top: 760, bottom: 790, width: 160, height: 30 },
    viewportWidth: 1280,
    viewportHeight: 840,
  });

  assert.equal(res.visible, true);
  assert.equal(res.placement, 'above');
  assert.equal(res.top, undefined);
  assert.equal(res.bottom, 840 - 760 + 4);
  assert.equal(res.maxListHeight, 240);
});

test('caps scrollable list height cleanly on short viewports (e.g. mobile with keyboard)', () => {
  const res = computeFloatingMenuRect({
    triggerRect: { left: 16, right: 200, top: 180, bottom: 210, width: 184, height: 30 },
    viewportWidth: 390,
    viewportHeight: 380,
    chromeHeight: 56,
    maxListCap: 240,
  });

  assert.equal(res.visible, true);
  assert.equal(res.placement, 'above');
  // spaceAbove = 180 - 4 - 8 = 168; 168 - 56 = 112
  assert.equal(res.maxListHeight, 112);
});

test('marks menu hidden when trigger scrolls completely out of viewport', () => {
  const scrolledAbove = computeFloatingMenuRect({
    triggerRect: { left: 100, right: 260, top: -40, bottom: -10, width: 160, height: 30 },
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(scrolledAbove.visible, false);

  const scrolledBelow = computeFloatingMenuRect({
    triggerRect: { left: 100, right: 260, top: 910, bottom: 940, width: 160, height: 30 },
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(scrolledBelow.visible, false);
});
