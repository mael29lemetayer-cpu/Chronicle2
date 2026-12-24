import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampOverlayConfig,
  getAndroidBridge,
  getAndroidOverlayStatus,
  isOverlayWindowMode,
  notifyAndroidDbUpdated,
  parseLaunchParams,
  syncOverlayConfigToAndroid,
  type ChronicleAndroidBridge,
} from './androidBridge';
import { buildZipArchive, computeCrc32 } from './zipBuilder';

test('parseLaunchParams detects overlay window mode and deep-link route/entryId', () => {
  assert.equal(isOverlayWindowMode(''), false);
  assert.equal(isOverlayWindowMode('?overlay=0'), false);
  assert.equal(isOverlayWindowMode('?overlay=1'), true);
  assert.equal(isOverlayWindowMode('?overlay=true'), true);

  const deep = parseLaunchParams('?overlay=0&route=entry&entryId=ent_123');
  assert.equal(deep.isOverlayWindow, false);
  assert.equal(deep.initialRoute, 'entry');
  assert.equal(deep.initialEntryId, 'ent_123');
});

test('clampOverlayConfig enforces safe bounds including 0% stealth opacity and style fields', () => {
  const clamped = clampOverlayConfig({
    enabled: true,
    side: 'left',
    yPercent: 99,
    opacity: 0,
    compact: false,
    shape: 'circle',
    size: 'lg',
    color: '#0f9',
  });
  assert.deepEqual(clamped, {
    enabled: true,
    side: 'left',
    yPercent: 88,
    opacity: 0,
    compact: false,
    shape: 'circle',
    size: 'lg',
    color: '#00FF99',
  });

  const low = clampOverlayConfig({
    enabled: false,
    side: 'right',
    yPercent: -5,
    opacity: 2.5,
    compact: true,
    shape: 'invalid' as unknown as 'tab',
    size: 'huge' as unknown as 'md',
    color: 'not-a-color',
  });
  assert.equal(low.yPercent, 10);
  assert.equal(low.opacity, 1);
  assert.equal(low.shape, 'tab');
  assert.equal(low.size, 'md');
  assert.equal(low.color, '');

  const negOpacity = clampOverlayConfig({
    enabled: true,
    side: 'right',
    yPercent: 50,
    opacity: -0.4,
    compact: true,
  });
  assert.equal(negOpacity.opacity, 0);
});

test('Android bridge adapter safely handles browser absence and native calls', () => {
  assert.equal(getAndroidBridge({}), null);
  assert.deepEqual(getAndroidOverlayStatus(null), {
    isNative: false,
    hasPermission: false,
    isRunning: false,
    appVersion: null,
  });

  let syncedArgs: unknown[] | null = null;
  let syncedStyleArgs: unknown[] | null = null;
  let dbNotified = false;
  const mockBridge: ChronicleAndroidBridge = {
    isNativeAndroid: () => true,
    getAppVersion: () => '1.0.0',
    hasOverlayPermission: () => true,
    isOverlayRunning: () => true,
    updateOverlayConfig: (...args) => {
      syncedArgs = args;
    },
    updateOverlayStyle: (...args) => {
      syncedStyleArgs = args;
    },
    notifyDatabaseUpdated: () => {
      dbNotified = true;
    },
  };

  const detected = getAndroidBridge({ ChronicleAndroid: mockBridge });
  assert.ok(detected);
  assert.deepEqual(getAndroidOverlayStatus(detected), {
    isNative: true,
    hasPermission: true,
    isRunning: true,
    appVersion: '1.0.0',
  });

  const synced = syncOverlayConfigToAndroid(
    {
      enabled: true,
      side: 'right',
      yPercent: 45,
      opacity: 0.85,
      compact: true,
      shape: 'pill',
      size: 'sm',
      color: '#4F46E5',
    },
    detected,
  );
  assert.equal(synced, true);
  assert.deepEqual(syncedArgs, [true, 'right', 45, 0.85, true]);
  assert.deepEqual(syncedStyleArgs, ['pill', 'sm', '#4F46E5']);

  assert.equal(notifyAndroidDbUpdated(detected), true);
  assert.equal(dbNotified, true);
});

test('buildZipArchive produces a valid PKZIP archive with exact CRC32 and EOCD', () => {
  const enc = new TextEncoder();
  assert.equal(computeCrc32(enc.encode('123456789')), 0xcbf43926);

  const zip = buildZipArchive([
    { path: 'android-shell/README.txt', content: enc.encode('Chronicle Android Shell') },
    { path: 'android-shell/app/test.kt', content: enc.encode('package com.chronicle.app\n') },
  ]);

  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  // Local file header signature PK\x03\x04
  assert.equal(view.getUint32(0, true), 0x04034b50);
  // End of Central Directory signature PK\x05\x06 at tail
  const eocdOffset = zip.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50);
  // Entry count = 2
  assert.equal(view.getUint16(eocdOffset + 8, true), 2);
  assert.equal(view.getUint16(eocdOffset + 10, true), 2);
});
