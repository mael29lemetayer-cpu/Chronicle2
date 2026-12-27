/**
 * Centralized registry of localStorage preference keys so UI preferences
 * stay uniform and easy to inspect or clear per story.
 */
export const STORAGE_KEYS = {
  chromeHidden: 'chronicle.ui.chromeHidden',
  libraryPrefs: (storyId: string) => `chronicle.library.prefs.${storyId}`,
  mapView: (storyId: string, field: string) => `chronicle.map.${storyId}.${field}`,
  studioAccordion: (tab: string) => `chronicle.studio.accordion.${tab}`,
  legacyCapturePresets: (storyId: string) => `chronicle.capture.presets.${storyId}`,
  captureBatchDraft: (storyId: string) => `chronicle.capture.batchDraft.${storyId}`,
  captureTapStaged: (storyId: string) => `chronicle.capture.tapStaged.${storyId}`,
  backupNudge: 'chronicle.backup.nudge.v1',
} as const;
