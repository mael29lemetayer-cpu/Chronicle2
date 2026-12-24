import type { CapturePreset } from '../types/chronicle';

/**
 * Merges story-persisted presets with any legacy localStorage presets for that story
 * without creating duplicate IDs, preserving DB presets as authoritative.
 */
export function mergeLegacyPresets(
  storyPresets: CapturePreset[] | undefined,
  legacyLocalPresets: CapturePreset[] | undefined,
): { merged: CapturePreset[]; hadLegacyAdditions: boolean } {
  const base = Array.isArray(storyPresets) ? storyPresets.slice() : [];
  const legacy = Array.isArray(legacyLocalPresets) ? legacyLocalPresets : [];
  if (legacy.length === 0) {
    return { merged: base, hadLegacyAdditions: false };
  }

  const seenIds = new Set(base.map((p) => p.id));
  let hadLegacyAdditions = false;
  for (const p of legacy) {
    if (!p || !p.id || seenIds.has(p.id)) continue;
    base.push(p);
    seenIds.add(p.id);
    hadLegacyAdditions = true;
  }

  return { merged: base, hadLegacyAdditions };
}

/**
 * Safely reads legacy localStorage presets for a story (if any exist).
 */
export function readLegacyLocalPresets(storyId: string): CapturePreset[] {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(`chronicle.capture.presets.${storyId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CapturePreset[]) : [];
  } catch {
    return [];
  }
}
