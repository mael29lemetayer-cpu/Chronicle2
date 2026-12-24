/**
 * Chronicle Motion & Feel Engine — Single Source of Truth for Developers & Users.
 *
 * Developers can tune every preset's timing, easing curves, pixel distances,
 * stagger caps, and canvas physics right inside `MOTION_PRESETS` and
 * `MOTION_SPEED_MULTIPLIERS`.
 *
 * Users can pick a global Motion Level (`off` | `subtle` | `smooth` | `expressive`),
 * Speed (`crisp` | `natural` | `relaxed`), per-area toggles (`navigation`,
 * `microInteractions`, `canvasPhysics`, `ambient`), system reduced-motion respect,
 * and mobile micro-haptics inside Studio → Appearance or the Appearance Drawer.
 */
import type {
  MotionAreaToggles,
  MotionLevel,
  MotionSettings,
  MotionSpeed,
} from '../types/chronicle';
import type { ViewportCamera } from './viewportZoom';

export interface MotionPresetSpec {
  id: MotionLevel;
  label: string;
  shortLabel: string;
  tagline: string;
  /** Base UI transition durations (ms) before speed multiplier */
  fastMs: number;
  baseMs: number;
  slowMs: number;
  springMs: number;
  /** CSS easing curves */
  easeStandard: string;
  easeDecelerate: string;
  easeSpring: string;
  /** Spatial feel tokens */
  slidePx: number;
  hoverLiftPx: number;
  pressScale: number;
  popoverScaleFrom: number;
  /** Capped list stagger (keeps 600+ entry stories instant) */
  staggerStepMs: number;
  staggerCap: number;
  /** Canvas physics tokens (Mindmap & Atlas Maps) */
  cameraFlyMs: number;
  nodeMorphMs: number;
  /** Exponential friction per 16ms frame (0 = no inertia, 0.88 = smooth glide) */
  inertiaFriction: number;
  inertiaMinVelocity: number;
  /** Ambient SVG animation speeds (ms) */
  flowCycleMs: number;
  rippleMs: number;
}

export const DEFAULT_MOTION_AREAS: MotionAreaToggles = {
  navigation: true,
  microInteractions: true,
  canvasPhysics: true,
  ambient: true,
};

export const DEFAULT_MOTION_SETTINGS: MotionSettings = {
  level: 'smooth',
  speed: 'natural',
  respectSystemReducedMotion: true,
  haptics: true,
  areas: { ...DEFAULT_MOTION_AREAS },
};

export const MOTION_SPEED_MULTIPLIERS: Record<
  MotionSpeed,
  { id: MotionSpeed; label: string; factor: number; hint: string }
> = {
  crisp: { id: 'crisp', label: 'Crisp (0.75×)', factor: 0.75, hint: 'Snappier, ultra-responsive' },
  natural: { id: 'natural', label: 'Natural (1×)', factor: 1.0, hint: 'Balanced editorial feel' },
  relaxed: { id: 'relaxed', label: 'Relaxed (1.35×)', factor: 1.35, hint: 'Softer, unhurried glide' },
};

/**
 * Developer-tunable Motion Presets.
 * Adjust any timing, curve, distance, or physics constant here and the entire
 * app (CSS tokens, Mindmap physics, Atlas fly-to, and Studio sandbox) updates together.
 */
export const MOTION_PRESETS: Record<MotionLevel, MotionPresetSpec> = {
  off: {
    id: 'off',
    label: 'Off (Instant)',
    shortLabel: 'Off',
    tagline: 'Zero animations — immediate snaps everywhere',
    fastMs: 0,
    baseMs: 0,
    slowMs: 0,
    springMs: 0,
    easeStandard: 'linear',
    easeDecelerate: 'linear',
    easeSpring: 'linear',
    slidePx: 0,
    hoverLiftPx: 0,
    pressScale: 1,
    popoverScaleFrom: 1,
    staggerStepMs: 0,
    staggerCap: 0,
    cameraFlyMs: 0,
    nodeMorphMs: 0,
    inertiaFriction: 0,
    inertiaMinVelocity: 999,
    flowCycleMs: 0,
    rippleMs: 0,
  },
  subtle: {
    id: 'subtle',
    label: 'Subtle',
    shortLabel: 'Subtle',
    tagline: 'Whisper-quiet fades and gentle focus cues',
    fastMs: 110,
    baseMs: 165,
    slowMs: 240,
    springMs: 210,
    easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
    easeDecelerate: 'cubic-bezier(0.16, 1, 0.3, 1)',
    easeSpring: 'cubic-bezier(0.22, 1, 0.36, 1)',
    slidePx: 4,
    hoverLiftPx: 1,
    pressScale: 0.99,
    popoverScaleFrom: 0.985,
    staggerStepMs: 12,
    staggerCap: 8,
    cameraFlyMs: 260,
    nodeMorphMs: 240,
    inertiaFriction: 0.82,
    inertiaMinVelocity: 0.35,
    flowCycleMs: 2400,
    rippleMs: 1300,
  },
  smooth: {
    id: 'smooth',
    label: 'Smooth',
    shortLabel: 'Smooth',
    tagline: 'Tactile editorial glide, fluid fly-to & gentle inertia',
    fastMs: 140,
    baseMs: 220,
    slowMs: 320,
    springMs: 290,
    easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
    easeDecelerate: 'cubic-bezier(0.16, 1, 0.3, 1)',
    easeSpring: 'cubic-bezier(0.22, 1.12, 0.36, 1)',
    slidePx: 8,
    hoverLiftPx: 2,
    pressScale: 0.98,
    popoverScaleFrom: 0.965,
    staggerStepMs: 18,
    staggerCap: 12,
    cameraFlyMs: 380,
    nodeMorphMs: 360,
    inertiaFriction: 0.89,
    inertiaMinVelocity: 0.22,
    flowCycleMs: 1650,
    rippleMs: 1150,
  },
  expressive: {
    id: 'expressive',
    label: 'Expressive',
    shortLabel: 'Expressive',
    tagline: 'Lively spring choreography, richer camera sweep & motion',
    fastMs: 175,
    baseMs: 280,
    slowMs: 420,
    springMs: 370,
    easeStandard: 'cubic-bezier(0.2, 0, 0, 1)',
    easeDecelerate: 'cubic-bezier(0.14, 1, 0.28, 1)',
    easeSpring: 'cubic-bezier(0.22, 1.24, 0.34, 1)',
    slidePx: 14,
    hoverLiftPx: 3.5,
    pressScale: 0.965,
    popoverScaleFrom: 0.935,
    staggerStepMs: 26,
    staggerCap: 14,
    cameraFlyMs: 520,
    nodeMorphMs: 480,
    inertiaFriction: 0.925,
    inertiaMinVelocity: 0.16,
    flowCycleMs: 1250,
    rippleMs: 980,
  },
};

export interface ResolvedMotionProfile {
  effectiveLevel: MotionLevel;
  speed: MotionSpeed;
  speedFactor: number;
  reducedBySystem: boolean;
  allowNavigation: boolean;
  allowMicroInteractions: boolean;
  allowCanvasPhysics: boolean;
  allowAmbient: boolean;
  allowHaptics: boolean;
  fastMs: number;
  baseMs: number;
  slowMs: number;
  springMs: number;
  easeStandard: string;
  easeDecelerate: string;
  easeSpring: string;
  slidePx: number;
  hoverLiftPx: number;
  pressScale: number;
  popoverScaleFrom: number;
  staggerStepMs: number;
  staggerCap: number;
  cameraFlyMs: number;
  nodeMorphMs: number;
  inertiaFriction: number;
  inertiaMinVelocity: number;
  flowCycleMs: number;
  rippleMs: number;
}

export function normalizeMotionSettings(input?: Partial<MotionSettings> | null): MotionSettings {
  const level: MotionLevel =
    input?.level && input.level in MOTION_PRESETS ? input.level : DEFAULT_MOTION_SETTINGS.level;
  const speed: MotionSpeed =
    input?.speed && input.speed in MOTION_SPEED_MULTIPLIERS
      ? input.speed
      : DEFAULT_MOTION_SETTINGS.speed;
  return {
    level,
    speed,
    respectSystemReducedMotion:
      input?.respectSystemReducedMotion ?? DEFAULT_MOTION_SETTINGS.respectSystemReducedMotion,
    haptics: input?.haptics ?? DEFAULT_MOTION_SETTINGS.haptics,
    areas: {
      navigation: input?.areas?.navigation ?? DEFAULT_MOTION_AREAS.navigation,
      microInteractions:
        input?.areas?.microInteractions ?? DEFAULT_MOTION_AREAS.microInteractions,
      canvasPhysics: input?.areas?.canvasPhysics ?? DEFAULT_MOTION_AREAS.canvasPhysics,
      ambient: input?.areas?.ambient ?? DEFAULT_MOTION_AREAS.ambient,
    },
  };
}

export function resolveEffectiveMotion(
  input?: Partial<MotionSettings> | null,
  systemPrefersReducedMotion = false,
): ResolvedMotionProfile {
  const normalized = normalizeMotionSettings(input);
  const reducedBySystem =
    normalized.respectSystemReducedMotion && systemPrefersReducedMotion && normalized.level !== 'off';
  const effectiveLevel: MotionLevel = reducedBySystem ? 'off' : normalized.level;
  const spec = MOTION_PRESETS[effectiveLevel];
  const speedFactor = MOTION_SPEED_MULTIPLIERS[normalized.speed].factor;
  const scaleMs = (ms: number) => (ms <= 0 ? 0 : Math.round(ms * speedFactor));

  const isOff = effectiveLevel === 'off';
  const allowNavigation = !isOff && normalized.areas.navigation;
  const allowMicroInteractions = !isOff && normalized.areas.microInteractions;
  const allowCanvasPhysics = !isOff && normalized.areas.canvasPhysics;
  const allowAmbient = !isOff && normalized.areas.ambient;

  return {
    effectiveLevel,
    speed: normalized.speed,
    speedFactor,
    reducedBySystem,
    allowNavigation,
    allowMicroInteractions,
    allowCanvasPhysics,
    allowAmbient,
    allowHaptics: normalized.haptics && !reducedBySystem,
    fastMs: scaleMs(spec.fastMs),
    baseMs: scaleMs(spec.baseMs),
    slowMs: scaleMs(spec.slowMs),
    springMs: scaleMs(spec.springMs),
    easeStandard: spec.easeStandard,
    easeDecelerate: spec.easeDecelerate,
    easeSpring: spec.easeSpring,
    slidePx: allowNavigation ? spec.slidePx : 0,
    hoverLiftPx: allowMicroInteractions ? spec.hoverLiftPx : 0,
    pressScale: allowMicroInteractions ? spec.pressScale : 1,
    popoverScaleFrom: allowNavigation ? spec.popoverScaleFrom : 1,
    staggerStepMs: allowAmbient ? scaleMs(spec.staggerStepMs) : 0,
    staggerCap: allowAmbient ? spec.staggerCap : 0,
    cameraFlyMs: allowCanvasPhysics ? scaleMs(spec.cameraFlyMs) : 0,
    nodeMorphMs: allowCanvasPhysics ? scaleMs(spec.nodeMorphMs) : 0,
    inertiaFriction: allowCanvasPhysics ? spec.inertiaFriction : 0,
    inertiaMinVelocity: spec.inertiaMinVelocity,
    flowCycleMs: allowAmbient ? scaleMs(spec.flowCycleMs) : 0,
    rippleMs: allowAmbient ? scaleMs(spec.rippleMs) : 0,
  };
}

/**
 * Generates CSS custom properties applied to `document.documentElement`.
 */
export function toMotionCssVariables(profile: ResolvedMotionProfile): Record<string, string> {
  return {
    '--motion-fast': `${profile.fastMs}ms`,
    '--motion-base': `${profile.baseMs}ms`,
    '--motion-slow': `${profile.slowMs}ms`,
    '--motion-spring': `${profile.springMs}ms`,
    '--motion-ease': profile.easeStandard,
    '--motion-ease-out': profile.easeDecelerate,
    '--motion-ease-spring': profile.easeSpring,
    '--motion-slide-px': `${profile.slidePx}px`,
    '--motion-hover-lift': `${profile.hoverLiftPx}px`,
    '--motion-press-scale': `${profile.pressScale}`,
    '--motion-popover-scale': `${profile.popoverScaleFrom}`,
    '--motion-stagger-step': `${profile.staggerStepMs}ms`,
    '--motion-flow-cycle': `${profile.flowCycleMs}ms`,
    '--motion-ripple-ms': `${profile.rippleMs}ms`,
  };
}

/* ============================================================================
   Pure Easing & Canvas Physics Helpers (shared by Mindmap & Atlas Maps)
   ============================================================================ */

export function clamp01(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function easeOutQuart(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 4);
}

export function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Smoothly interpolates between two ViewportCamera states using ease-out cubic
 * with log-space zoom interpolation so zoom feels perceptually uniform.
 */
export function interpolateCamera(
  from: ViewportCamera,
  to: ViewportCamera,
  rawT: number,
): ViewportCamera {
  const t = easeOutCubic(rawT);
  if (t <= 0) return { ...from };
  if (t >= 1) return { ...to };

  const safeFromZ = Math.max(0.01, from.zoom);
  const safeToZ = Math.max(0.01, to.zoom);
  const zoom = Math.exp(Math.log(safeFromZ) + (Math.log(safeToZ) - Math.log(safeFromZ)) * t);
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    zoom,
  };
}

/**
 * Steps kinetic pan inertia by dtMs (frame-rate independent exponential friction).
 * Returns next velocity & displacement, plus `done` when below rest threshold.
 */
export function stepInertiaVelocity(
  vx: number,
  vy: number,
  dtMs: number,
  frictionPer16Ms: number,
  minSpeed: number,
): { dx: number; dy: number; vx: number; vy: number; done: boolean } {
  if (frictionPer16Ms <= 0 || dtMs <= 0) {
    return { dx: 0, dy: 0, vx: 0, vy: 0, done: true };
  }
  const frames = Math.min(3, dtMs / 16.667);
  const decay = Math.pow(frictionPer16Ms, frames);
  const nextVx = vx * decay;
  const nextVy = vy * decay;
  const speed = Math.hypot(nextVx, nextVy);
  if (speed < minSpeed) {
    return { dx: 0, dy: 0, vx: 0, vy: 0, done: true };
  }
  return {
    dx: nextVx * frames,
    dy: nextVy * frames,
    vx: nextVx,
    vy: nextVy,
    done: false,
  };
}

/**
 * Smoothly morphs a Map of 2D node positions from `from` to `to` at progress `rawT`.
 */
export function interpolateNodePositions(
  from: Map<string, { x: number; y: number }>,
  to: Map<string, { x: number; y: number }>,
  rawT: number,
): Map<string, { x: number; y: number }> {
  const t = easeOutQuart(rawT);
  const out = new Map<string, { x: number; y: number }>();
  for (const [id, target] of to.entries()) {
    const start = from.get(id);
    if (!start || t >= 1) {
      out.set(id, { x: target.x, y: target.y });
    } else if (t <= 0) {
      out.set(id, { x: start.x, y: start.y });
    } else {
      out.set(id, {
        x: start.x + (target.x - start.x) * t,
        y: start.y + (target.y - start.y) * t,
      });
    }
  }
  return out;
}

/**
 * Optional micro-haptic pulse for touch devices (Android Chrome, etc.).
 * Safe no-op on desktop browsers and iOS Safari where navigator.vibrate is absent.
 */
export function triggerMicroHaptic(enabled: boolean, durationMs = 7): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore unsupported vibration permission errors
    }
  }
}

export function detectSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
