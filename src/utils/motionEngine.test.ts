import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MOTION_SETTINGS,
  interpolateCamera,
  interpolateNodePositions,
  normalizeMotionSettings,
  resolveEffectiveMotion,
  stepInertiaVelocity,
  toMotionCssVariables,
} from './motionEngine';

test('resolveEffectiveMotion resolves presets, speed multipliers, and system reduced-motion cleanly', () => {
  const smoothNatural = resolveEffectiveMotion(DEFAULT_MOTION_SETTINGS, false);
  assert.equal(smoothNatural.effectiveLevel, 'smooth');
  assert.equal(smoothNatural.reducedBySystem, false);
  assert.equal(smoothNatural.baseMs, 220);
  assert.equal(smoothNatural.cameraFlyMs, 380);
  assert.equal(smoothNatural.allowCanvasPhysics, true);

  const crisp = resolveEffectiveMotion({ level: 'smooth', speed: 'crisp' }, false);
  assert.ok(crisp.baseMs < smoothNatural.baseMs);
  assert.ok(crisp.cameraFlyMs < smoothNatural.cameraFlyMs);

  const relaxed = resolveEffectiveMotion({ level: 'expressive', speed: 'relaxed' }, false);
  assert.ok(relaxed.baseMs > smoothNatural.baseMs);
  assert.ok(relaxed.slidePx > smoothNatural.slidePx);

  // System prefers-reduced-motion overrides when respectSystemReducedMotion is true
  const systemReduced = resolveEffectiveMotion(
    { level: 'expressive', respectSystemReducedMotion: true },
    true,
  );
  assert.equal(systemReduced.effectiveLevel, 'off');
  assert.equal(systemReduced.reducedBySystem, true);
  assert.equal(systemReduced.baseMs, 0);
  assert.equal(systemReduced.cameraFlyMs, 0);
  assert.equal(systemReduced.allowNavigation, false);

  // Ignoring system reduced-motion honors explicit user choice
  const overrideSystem = resolveEffectiveMotion(
    { level: 'smooth', respectSystemReducedMotion: false },
    true,
  );
  assert.equal(overrideSystem.effectiveLevel, 'smooth');
  assert.equal(overrideSystem.reducedBySystem, false);
  assert.equal(overrideSystem.baseMs, 220);
});

test('per-area toggles disable only targeted motion systems without breaking others', () => {
  const profile = resolveEffectiveMotion(
    {
      level: 'smooth',
      areas: {
        navigation: false,
        microInteractions: true,
        canvasPhysics: false,
        ambient: false,
      },
    },
    false,
  );
  assert.equal(profile.allowNavigation, false);
  assert.equal(profile.slidePx, 0);
  assert.equal(profile.allowMicroInteractions, true);
  assert.ok(profile.hoverLiftPx > 0);
  assert.equal(profile.allowCanvasPhysics, false);
  assert.equal(profile.cameraFlyMs, 0);
  assert.equal(profile.inertiaFriction, 0);
  assert.equal(profile.allowAmbient, false);
  assert.equal(profile.staggerCap, 0);

  const cssVars = toMotionCssVariables(profile);
  assert.equal(cssVars['--motion-slide-px'], '0px');
  assert.equal(cssVars['--motion-stagger-step'], '0ms');
  assert.equal(cssVars['--motion-base'], '220ms');
});

test('normalizeMotionSettings safely fills missing fields from older saved DBs', () => {
  const normalized = normalizeMotionSettings(undefined);
  assert.deepEqual(normalized, DEFAULT_MOTION_SETTINGS);

  const partial = normalizeMotionSettings({ level: 'subtle' });
  assert.equal(partial.level, 'subtle');
  assert.equal(partial.speed, 'natural');
  assert.equal(partial.areas.canvasPhysics, true);
});

test('interpolateCamera eases smoothly from start to target camera', () => {
  const start = { x: 0, y: 0, zoom: 0.5 };
  const end = { x: 200, y: -100, zoom: 2.0 };

  const at0 = interpolateCamera(start, end, 0);
  assert.deepEqual(at0, start);

  const atHalf = interpolateCamera(start, end, 0.5);
  assert.ok(atHalf.x > 100 && atHalf.x < 200, 'ease-out should advance past linear midpoint');
  assert.ok(atHalf.y < -50 && atHalf.y > -100);
  assert.ok(atHalf.zoom > 0.5 && atHalf.zoom < 2.0);

  const at1 = interpolateCamera(start, end, 1);
  assert.deepEqual(at1, end);
});

test('stepInertiaVelocity decays monotonically and halts cleanly below threshold', () => {
  let vx = 18;
  let vy = -12;
  let steps = 0;
  let totalDx = 0;
  while (steps < 200) {
    const next = stepInertiaVelocity(vx, vy, 16.67, 0.88, 0.25);
    if (next.done) break;
    assert.ok(Math.abs(next.vx) < Math.abs(vx));
    totalDx += next.dx;
    vx = next.vx;
    vy = next.vy;
    steps += 1;
  }
  assert.ok(steps > 5 && steps < 80, `expected smooth finite glide, got ${steps} steps`);
  assert.ok(totalDx > 30);

  const disabled = stepInertiaVelocity(18, -12, 16.67, 0, 0.25);
  assert.equal(disabled.done, true);
  assert.equal(disabled.dx, 0);
});

test('interpolateNodePositions morphs existing nodes and places new nodes cleanly', () => {
  const from = new Map([['a', { x: 0, y: 0 }]]);
  const to = new Map([
    ['a', { x: 100, y: 50 }],
    ['b', { x: 20, y: 40 }],
  ]);

  const mid = interpolateNodePositions(from, to, 0.5);
  const aMid = mid.get('a')!;
  assert.ok(aMid.x > 50 && aMid.x < 100);
  assert.deepEqual(mid.get('b'), { x: 20, y: 40 });

  const done = interpolateNodePositions(from, to, 1);
  assert.deepEqual(done.get('a'), { x: 100, y: 50 });
});
