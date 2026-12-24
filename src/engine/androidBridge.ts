/**
 * Pure bridge helpers for Chronicle's optional native Android WebView shell.
 * Enables system-wide floating arrow overlay above other apps while keeping
 * web browser usage 100% functional with zero external dependencies.
 */

export type OverlaySide = 'left' | 'right';

export interface AndroidOverlayConfig {
  enabled: boolean;
  side: OverlaySide;
  yPercent: number;
  opacity: number;
  compact: boolean;
}

export interface ChronicleAndroidBridge {
  isNativeAndroid?: () => boolean;
  getAppVersion?: () => string;
  hasOverlayPermission?: () => boolean;
  requestOverlayPermission?: () => void;
  isOverlayRunning?: () => boolean;
  startOverlay?: () => void;
  stopOverlay?: () => void;
  updateOverlayConfig?: (
    enabled: boolean,
    side: string,
    yPercent: number,
    opacity: number,
    compact: boolean,
  ) => void;
  openMainApp?: (route?: string, entryId?: string) => void;
  collapseOverlay?: () => void;
  notifyDatabaseUpdated?: () => void;
}

export interface OverlayLaunchParams {
  isOverlayWindow: boolean;
  initialRoute: string | null;
  initialEntryId: string | null;
}

export const ANDROID_DB_SYNC_EVENT = 'chronicle-sync-db';
export const ANDROID_OVERLAY_STATE_EVENT = 'chronicle-android-overlay-state';

export function parseLaunchParams(search: string): OverlayLaunchParams {
  const cleaned = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(cleaned);
  const rawOverlay = (params.get('overlay') ?? '').trim().toLowerCase();
  const isOverlayWindow = rawOverlay === '1' || rawOverlay === 'true' || rawOverlay === 'yes';
  const rawRoute = params.get('route')?.trim() || null;
  const rawEntryId = params.get('entryId')?.trim() || null;
  return {
    isOverlayWindow,
    initialRoute: rawRoute,
    initialEntryId: rawEntryId,
  };
}

export function isOverlayWindowMode(search: string): boolean {
  return parseLaunchParams(search).isOverlayWindow;
}

export function clampOverlayConfig(config: AndroidOverlayConfig): AndroidOverlayConfig {
  const side: OverlaySide = config.side === 'left' ? 'left' : 'right';
  const yPercent = Math.max(10, Math.min(88, Math.round(Number(config.yPercent) || 50)));
  const opacity = Math.max(0.3, Math.min(1, Number(config.opacity) || 0.9));
  return {
    enabled: Boolean(config.enabled),
    side,
    yPercent,
    opacity: Number(opacity.toFixed(2)),
    compact: Boolean(config.compact),
  };
}

export function getAndroidBridge(
  win: { ChronicleAndroid?: ChronicleAndroidBridge } | undefined = typeof window !== 'undefined'
    ? (window as unknown as { ChronicleAndroid?: ChronicleAndroidBridge })
    : undefined,
): ChronicleAndroidBridge | null {
  const candidate = win?.ChronicleAndroid;
  if (!candidate || typeof candidate !== 'object') return null;
  try {
    if (typeof candidate.isNativeAndroid === 'function' && !candidate.isNativeAndroid()) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

export function getAndroidOverlayStatus(
  bridge: ChronicleAndroidBridge | null = getAndroidBridge(),
): {
  isNative: boolean;
  hasPermission: boolean;
  isRunning: boolean;
  appVersion: string | null;
} {
  if (!bridge) {
    return {
      isNative: false,
      hasPermission: false,
      isRunning: false,
      appVersion: null,
    };
  }
  let hasPermission = false;
  let isRunning = false;
  let appVersion: string | null = null;
  try {
    hasPermission = Boolean(bridge.hasOverlayPermission?.());
  } catch {
    hasPermission = false;
  }
  try {
    isRunning = Boolean(bridge.isOverlayRunning?.());
  } catch {
    isRunning = false;
  }
  try {
    appVersion = bridge.getAppVersion?.() ?? null;
  } catch {
    appVersion = null;
  }
  return {
    isNative: true,
    hasPermission,
    isRunning,
    appVersion,
  };
}

export function syncOverlayConfigToAndroid(
  config: AndroidOverlayConfig,
  bridge: ChronicleAndroidBridge | null = getAndroidBridge(),
): boolean {
  if (!bridge || typeof bridge.updateOverlayConfig !== 'function') return false;
  const safe = clampOverlayConfig(config);
  try {
    bridge.updateOverlayConfig(
      safe.enabled,
      safe.side,
      safe.yPercent,
      safe.opacity,
      safe.compact,
    );
    return true;
  } catch {
    return false;
  }
}

export function notifyAndroidDbUpdated(
  bridge: ChronicleAndroidBridge | null = getAndroidBridge(),
): boolean {
  if (!bridge || typeof bridge.notifyDatabaseUpdated !== 'function') return false;
  try {
    bridge.notifyDatabaseUpdated();
    return true;
  } catch {
    return false;
  }
}
