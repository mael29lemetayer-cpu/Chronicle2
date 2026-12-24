import React, { useMemo, useState } from 'react';
import {
  Activity,
  Compass,
  Hand,
  MousePointerClick,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wind,
} from 'lucide-react';
import type {
  MotionAreaToggles,
  MotionLevel,
  MotionSettings,
  MotionSpeed,
} from '../types/chronicle';
import {
  DEFAULT_MOTION_SETTINGS,
  MOTION_PRESETS,
  MOTION_SPEED_MULTIPLIERS,
  detectSystemReducedMotion,
  normalizeMotionSettings,
  resolveEffectiveMotion,
  triggerMicroHaptic,
} from '../utils/motionEngine';

const LEVEL_ORDER: MotionLevel[] = ['off', 'subtle', 'smooth', 'expressive'];
const SPEED_ORDER: MotionSpeed[] = ['crisp', 'natural', 'relaxed'];

interface MotionSettingsPanelProps {
  motion?: MotionSettings;
  onChange: (next: MotionSettings) => void;
}

/**
 * Full Motion & Feel customization panel inside Studio -> Appearance,
 * complete with intensity presets, speed multiplier, per-area switches,
 * reduced-motion respect, mobile micro-haptics, and an interactive Live Feel Sandbox.
 */
export function MotionSettingsPanel({ motion, onChange }: MotionSettingsPanelProps) {
  const normalized = useMemo(() => normalizeMotionSettings(motion), [motion]);
  const systemReduced = useMemo(() => detectSystemReducedMotion(), []);
  const resolved = useMemo(
    () => resolveEffectiveMotion(normalized, systemReduced),
    [normalized, systemReduced],
  );

  // Live Feel Sandbox state
  const [tapCount, setTapCount] = useState(0);
  const [flyTargetIdx, setFlyTargetIdx] = useState(0);
  const [rippleKey, setRippleKey] = useState(0);

  const patchMotion = (patch: Partial<MotionSettings>) => {
    onChange({
      ...normalized,
      ...patch,
      areas: {
        ...normalized.areas,
        ...(patch.areas ?? {}),
      },
    });
  };

  const toggleArea = (key: keyof MotionAreaToggles) => {
    patchMotion({
      areas: {
        ...normalized.areas,
        [key]: !normalized.areas[key],
      },
    });
  };

  const sandboxNodes = [
    { x: 46, y: 42, label: 'Tingen' },
    { x: 162, y: 26, label: 'Backlund' },
    { x: 244, y: 66, label: 'Bayam' },
  ];
  const activeSandboxNode = sandboxNodes[flyTargetIdx % sandboxNodes.length];

  const areaRows: Array<{
    key: keyof MotionAreaToggles;
    label: string;
    desc: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'navigation',
      label: 'Pages, Drawers & Modals',
      desc: 'Directional slide transitions, smooth drawers, command palette & toasts',
      icon: <Compass className="h-3.5 w-3.5" />,
    },
    {
      key: 'microInteractions',
      label: 'Tactile Press & Hover Lift',
      desc: 'Springy button press, subtle card lift, and story-accent cross-fade',
      icon: <MousePointerClick className="h-3.5 w-3.5" />,
    },
    {
      key: 'canvasPhysics',
      label: 'Mindmap & Atlas Physics',
      desc: 'Smooth camera fly-to, layout morphing, and kinetic pan glide on release',
      icon: <Wind className="h-3.5 w-3.5" />,
    },
    {
      key: 'ambient',
      label: 'Ambient Motion & Flow',
      desc: 'Capped Library card cascade, flowing journey paths, target ripple & chapter pop',
      icon: <Sparkles className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="flex flex-col gap-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 -mt-1">
        <p className="text-[11.5px] text-[var(--muted)] leading-relaxed">
          Tune how Chronicle glides, springs, and responds across every view — from completely
          instant to lively &amp; expressive.
        </p>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_MOTION_SETTINGS })}
          className="chronicle-tactile inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
        >
          <RotateCcw className="h-3 w-3" />
          Reset defaults
        </button>
      </div>

      {/* System Reduced Motion Warning Notice */}
      {resolved.reducedBySystem && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            Your device has <strong>Reduce Motion</strong> enabled, so Chronicle is running in{' '}
            <strong>Off (Instant)</strong> mode. Turn off &ldquo;Respect device Reduced Motion&rdquo;
            below to preview animations anyway.
          </div>
        </div>
      )}

      {/* 1. Motion Intensity Presets */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[var(--text)]">Motion Intensity</span>
          <span className="font-mono-code text-[10.5px] text-[var(--muted)] tabular-nums">
            {resolved.baseMs === 0
              ? 'Instant (0ms)'
              : `${resolved.baseMs}ms UI · ${resolved.cameraFlyMs}ms Fly-To`}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {LEVEL_ORDER.map((lvl) => {
            const spec = MOTION_PRESETS[lvl];
            const active = normalized.level === lvl;
            return (
              <button
                key={lvl}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  triggerMicroHaptic(normalized.haptics, 6);
                  patchMotion({ level: lvl });
                }}
                className={`chronicle-tactile flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="font-semibold text-xs">{spec.label}</span>
                <span className="text-[10.5px] leading-snug opacity-80">{spec.tagline}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Animation Pace */}
      <div className="space-y-2">
        <span className="font-semibold text-[var(--text)]">Animation Pace</span>
        <div className="grid grid-cols-3 gap-2">
          {SPEED_ORDER.map((sp) => {
            const spec = MOTION_SPEED_MULTIPLIERS[sp];
            const active = normalized.speed === sp;
            return (
              <button
                key={sp}
                type="button"
                disabled={normalized.level === 'off'}
                aria-pressed={active}
                onClick={() => {
                  triggerMicroHaptic(normalized.haptics, 5);
                  patchMotion({ speed: sp });
                }}
                className={`chronicle-tactile flex flex-col items-center gap-0.5 rounded-xl border p-2 text-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="font-semibold text-[11.5px]">{spec.label}</span>
                <span className="text-[10px] opacity-80">{spec.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Per-Area Switches */}
      <div className="space-y-2">
        <span className="font-semibold text-[var(--text)]">Customize by Area</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {areaRows.map((row) => {
            const checked = normalized.areas[row.key];
            return (
              <label
                key={row.key}
                className={`flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
                  normalized.level === 'off'
                    ? 'opacity-50 border-[var(--border)] bg-[var(--surface-2)]'
                    : checked
                      ? 'border-[var(--accent)]/40 bg-[var(--surface-2)]'
                      : 'border-[var(--border)] bg-[var(--surface-2)]/60'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="mt-0.5 text-[var(--accent)] shrink-0">{row.icon}</span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text)] leading-tight">{row.label}</div>
                    <div className="text-[10.5px] text-[var(--muted)] leading-snug mt-0.5">
                      {row.desc}
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={normalized.level === 'off'}
                  onChange={() => toggleArea(row.key)}
                  className="mt-0.5 accent-[var(--accent)] shrink-0"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* 4. Accessibility & Mobile Haptics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 cursor-pointer">
          <div className="flex items-start gap-2 min-w-0">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)] mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-[var(--text)]">Respect device Reduced Motion</div>
              <div className="text-[10.5px] text-[var(--muted)]">
                Auto-disables animations if OS requests it
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={normalized.respectSystemReducedMotion}
            onChange={(e) => patchMotion({ respectSystemReducedMotion: e.target.checked })}
            className="accent-[var(--accent)] shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 cursor-pointer">
          <div className="flex items-start gap-2 min-w-0">
            <Smartphone className="h-3.5 w-3.5 text-[var(--accent)] mt-0.5 shrink-0" />
            <div>
              <div className="font-semibold text-[var(--text)]">Mobile Micro-Haptics</div>
              <div className="text-[10.5px] text-[var(--muted)]">
                Subtle 7ms tap vibration on bottom bar &amp; controls
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={normalized.haptics}
            onChange={(e) => {
              const next = e.target.checked;
              patchMotion({ haptics: next });
              if (next) triggerMicroHaptic(true, 9);
            }}
            className="accent-[var(--accent)] shrink-0"
          />
        </label>
      </div>

      {/* 5. Interactive Live Feel Sandbox */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--canvas)]/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink)]">
            <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
            Live Feel Sandbox
          </div>
          <span className="text-[10.5px] text-[var(--muted)]">
            Try press, card lift &amp; camera fly-to right here
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1.35fr] gap-3 items-stretch">
          {/* Tactile Press + Card Lift Preview */}
          <div className="flex flex-col justify-between gap-2.5">
            <div className="chronicle-card-lift rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 cursor-default">
              <div className="text-[11px] font-semibold text-[var(--ink)]">
                Hover Lift Card Preview
              </div>
              <p className="text-[10.5px] text-[var(--muted)] mt-0.5">
                Hover or press to test lift ({resolved.hoverLiftPx}px) &amp; spring scale (
                {resolved.pressScale}×).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerMicroHaptic(resolved.allowHaptics, 8);
                  setTapCount((c) => c + 1);
                }}
                className="chronicle-tactile flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Hand className="h-3.5 w-3.5" />
                Test Tactile Tap
                {tapCount > 0 && (
                  <span
                    key={tapCount}
                    className="chronicle-chapter-pop font-mono-code text-[10.5px] bg-white/20 rounded px-1.5 py-0.5"
                  >
                    {tapCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerMicroHaptic(resolved.allowHaptics, 7);
                  setFlyTargetIdx((i) => (i + 1) % sandboxNodes.length);
                  setRippleKey((k) => k + 1);
                }}
                className="chronicle-tactile inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer shrink-0"
              >
                <Play className="h-3 w-3" />
                Test Fly-To
              </button>
            </div>
          </div>

          {/* Mini SVG Camera Fly-To + Flowing Path + Radar Ripple Preview */}
          <div className="relative rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden h-[108px]">
            <svg viewBox="0 0 290 100" className="w-full h-full">
              {/* Flowing dashed route line */}
              <path
                d="M 46 42 Q 108 10 162 26 T 244 66"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeDasharray="6 6"
                strokeOpacity="0.65"
                className={resolved.allowAmbient ? 'chronicle-flow-line' : ''}
              />

              {/* Nodes */}
              {sandboxNodes.map((n, idx) => {
                const isTarget = idx === flyTargetIdx % sandboxNodes.length;
                return (
                  <g
                    key={n.label}
                    onClick={() => {
                      setFlyTargetIdx(idx);
                      setRippleKey((k) => k + 1);
                    }}
                    className="cursor-pointer"
                  >
                    {isTarget && (
                      <circle
                        key={`ripple_${rippleKey}_${idx}`}
                        cx={n.x}
                        cy={n.y}
                        r={10}
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2"
                        className={resolved.allowAmbient ? 'chronicle-target-ripple' : 'opacity-0'}
                      />
                    )}
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r={isTarget ? 7 : 5}
                      fill={isTarget ? 'var(--accent)' : 'var(--surface-2)'}
                      stroke="var(--accent)"
                      strokeWidth="2"
                      style={{
                        transition: resolved.allowCanvasPhysics
                          ? `r ${resolved.fastMs}ms ease, fill ${resolved.fastMs}ms ease`
                          : 'none',
                      }}
                    />
                    <text
                      x={n.x}
                      y={n.y + 18}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isTarget ? '700' : '500'}
                      fill="var(--ink)"
                      opacity={isTarget ? 1 : 0.7}
                    >
                      {n.label}
                    </text>
                  </g>
                );
              })}

              {/* Animated camera focus reticle gliding smoothly between nodes */}
              <g
                style={{
                  transform: `translate(${activeSandboxNode.x}px, ${activeSandboxNode.y}px)`,
                  transition: resolved.allowCanvasPhysics
                    ? `transform ${resolved.cameraFlyMs}ms ${resolved.easeDecelerate}`
                    : 'none',
                }}
              >
                <rect
                  x={-16}
                  y={-14}
                  width={32}
                  height={28}
                  rx={6}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  opacity={0.75}
                />
              </g>
            </svg>
            <span className="pointer-events-none absolute right-2 top-1.5 rounded bg-[var(--surface)]/85 px-1.5 py-0.5 font-mono-code text-[9.5px] text-[var(--muted)]">
              Target: {activeSandboxNode.label}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Compact 4-button Motion Intensity quick bar for the top-bar Appearance Drawer.
 */
export function QuickMotionPresetBar({
  motion,
  onChange,
}: {
  motion?: MotionSettings;
  onChange: (next: MotionSettings) => void;
}) {
  const normalized = useMemo(() => normalizeMotionSettings(motion), [motion]);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-[var(--text)]">Motion &amp; Feel</span>
        <span className="text-[10.5px] text-[var(--muted)]">
          {MOTION_PRESETS[normalized.level].shortLabel} · {MOTION_SPEED_MULTIPLIERS[normalized.speed].label}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {LEVEL_ORDER.map((lvl) => {
          const spec = MOTION_PRESETS[lvl];
          const active = normalized.level === lvl;
          return (
            <button
              key={lvl}
              type="button"
              aria-pressed={active}
              onClick={() => {
                triggerMicroHaptic(normalized.haptics, 6);
                onChange({ ...normalized, level: lvl });
              }}
              className={`chronicle-tactile rounded-lg border py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--border-strong)]'
              }`}
            >
              {spec.shortLabel}
            </button>
          );
        })}
      </div>
    </div>
  );
}
