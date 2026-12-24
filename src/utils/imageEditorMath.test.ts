import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCropHandleDrag,
  applyTonePreset,
  buildCssFilterString,
  computeOutputDimensions,
  createDefaultImageEditState,
  fitCenteredCropForAspect,
  getOrientedDimensions,
  isImageEditModified,
  rotateStep90,
} from './imageEditorMath';

test('getOrientedDimensions swaps width and height at 90 and 270 degrees', () => {
  assert.deepEqual(getOrientedDimensions(1200, 800, 0), { width: 1200, height: 800, aspect: 1.5 });
  assert.deepEqual(getOrientedDimensions(1200, 800, 90), { width: 800, height: 1200, aspect: 800 / 1200 });
  assert.deepEqual(getOrientedDimensions(1200, 800, 180), { width: 1200, height: 800, aspect: 1.5 });
  assert.deepEqual(getOrientedDimensions(1200, 800, 270), { width: 800, height: 1200, aspect: 800 / 1200 });
});

test('fitCenteredCropForAspect centers a 1:1 square inside a 16:9 image', () => {
  const rect = fitCenteredCropForAspect('1:1', 16 / 9);
  assert.equal(rect.h, 1);
  assert.ok(Math.abs(rect.w - 9 / 16) < 0.0001);
  assert.ok(Math.abs(rect.x - (1 - rect.w) / 2) < 0.0001);
  assert.equal(rect.y, 0);
});

test('applyCropHandleDrag moves and resizes while staying clamped inside [0,1]', () => {
  const start = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };
  const moved = applyCropHandleDrag(start, 'move', 0.9, -0.5, 'free', 1);
  assert.equal(moved.x, 0.5);
  assert.equal(moved.y, 0);
  assert.equal(moved.w, 0.5);
  assert.equal(moved.h, 0.5);

  // Aspect-locked 1:1 resize on 16:9 stage preserves physical square ratio
  const sqStart = fitCenteredCropForAspect('1:1', 16 / 9);
  const resized = applyCropHandleDrag(sqStart, 'se', -0.1, -0.1, '1:1', 16 / 9);
  const physicalRatio = (resized.w * 16) / (resized.h * 9);
  assert.ok(Math.abs(physicalRatio - 1) < 0.02);
});

test('rotateStep90 wraps cleanly in both directions', () => {
  assert.equal(rotateStep90(0, 1), 90);
  assert.equal(rotateStep90(270, 1), 0);
  assert.equal(rotateStep90(0, -1), 270);
  assert.equal(rotateStep90(90, -1), 0);
});

test('tone presets and CSS filter string generation', () => {
  const base = createDefaultImageEditState('free');
  assert.equal(buildCssFilterString(base), 'none');
  assert.equal(isImageEditModified(base), false);

  const manga = applyTonePreset(base, 'manga_bw');
  assert.equal(isImageEditModified(manga), true);
  const filter = buildCssFilterString(manga);
  assert.ok(filter.includes('grayscale(100%)'));
  assert.ok(filter.includes('contrast(132%)'));
});

test('computeOutputDimensions caps longest edge to maxPx', () => {
  const state = createDefaultImageEditState('free');
  state.crop = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
  const dims = computeOutputDimensions(2000, 1000, state, 500);
  assert.equal(dims.cropW, 1000);
  assert.equal(dims.cropH, 500);
  assert.equal(dims.outW, 500);
  assert.equal(dims.outH, 250);
});
