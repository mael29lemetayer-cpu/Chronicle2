/**
 * Pure bridge helpers for Chronicle's optional native Android WebView shell.
 * Enables system-wide floating arrow overlay above other apps while keeping
 * web browser usage 100% functional with zero external dependencies.
 */

export type OverlaySide = 'left' | 'right';
export type OverlayShape = 'tab' | 'pill' | 'circle' | 'bookmark' | 'chevron';
export type OverlaySize = 'xs' | 'sm' | 'md' | 'lg';

const VALID_SHAPES = new Set<OverlayShape>(['tab', 'pill', 'circle', 'bookmark', 'chevron']);
const VALID_SIZES = new Set<OverlaySize>(['xs', 'sm', 'md', 'lg']);
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface AndroidOverlayConfig {
  enabled: boolean;
  side: OverlaySide;
  yPercent: number;
  opacity: number;
  compact: boolean;
  shape?: OverlayShape;
  size?: OverlaySize;
  color?: string;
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
  updateOverlayStyle?: (
    shape: string,
    size: string,
    color: string,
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

export function sanitizeOverlayHexColor(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!HEX_COLOR_RE.test(trimmed)) return '';
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function clampOverlayConfig(config: AndroidOverlayConfig): Required<AndroidOverlayConfig> {
  const side: OverlaySide = config.side === 'left' ? 'left' : 'right';
  const rawY = Number(config.yPercent);
  const yPercent = Math.max(10, Math.min(88, Math.round(Number.isFinite(rawY) ? rawY : 50)));
  const rawOpacity = Number(config.opacity);
  const opacity = Math.max(0, Math.min(1, Number.isFinite(rawOpacity) ? rawOpacity : 0.9));
  const shape: OverlayShape =
    config.shape && VALID_SHAPES.has(config.shape) ? config.shape : 'tab';
  const size: OverlaySize =
    config.size && VALID_SIZES.has(config.size) ? config.size : 'md';
  const color = sanitizeOverlayHexColor(config.color);
  return {
    enabled: Boolean(config.enabled),
    side,
    yPercent,
    opacity: Number(opacity.toFixed(2)),
    compact: Boolean(config.compact),
    shape,
    size,
    color,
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
    if (typeof bridge.updateOverlayStyle === 'function') {
      bridge.updateOverlayStyle(safe.shape, safe.size, safe.color);
    }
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
