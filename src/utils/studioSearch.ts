/**
 * Pure Story Studio 5-Hub router and cross-hub settings search index.
 */

export type StudioHub = 'story' | 'schema' | 'capture' | 'interface' | 'data';
export type SchemaSubTab = 'kinds' | 'relations' | 'shortcuts';

export type LegacySettingsTab =
  | 'kinds'
  | 'relations'
  | 'presets'
  | 'templates'
  | 'appearance'
  | 'bin';

export type SettingsTab = StudioHub | LegacySettingsTab;

export interface StudioSettingCatalogItem {
  id: string;
  title: string;
  description: string;
  hub: StudioHub;
  schemaSub?: SchemaSubTab;
  sectionKey?: string;
  keywords: string[];
}

export function resolveStudioRoute(tab: SettingsTab | string | undefined): {
  hub: StudioHub;
  schemaSub?: SchemaSubTab;
  sectionKey?: string;
} {
  switch (tab) {
    case 'story':
      return { hub: 'story' };
    case 'schema':
      return { hub: 'schema' };
    case 'kinds':
      return { hub: 'schema', schemaSub: 'kinds' };
    case 'relations':
      return { hub: 'schema', schemaSub: 'relations' };
    case 'capture':
    case 'presets':
      return { hub: 'capture' };
    case 'interface':
    case 'appearance':
      return { hub: 'interface' };
    case 'data':
    case 'templates':
      return { hub: 'data' };
    case 'bin':
      return { hub: 'data', sectionKey: 'data:bin' };
    default:
      return { hub: 'story' };
  }
}

export const STUDIO_HUB_META: Array<{ id: StudioHub; label: string; description: string }> = [
  { id: 'story', label: 'Story', description: 'Identity, reading safety, arcs, recap & maps' },
  { id: 'schema', label: 'Schema', description: 'Kinds, role ladders, relations & shortcut roles' },
  { id: 'capture', label: 'Capture', description: 'Capture presets, smart suggestions & extraction' },
  { id: 'interface', label: 'Interface', description: 'Theme, palettes, motion, navigation & overlays' },
  { id: 'data', label: 'Data', description: 'Cloud sync, blueprints, media storage, backups & bin' },
];

export const STUDIO_SETTINGS_CATALOG: StudioSettingCatalogItem[] = [
  {
    id: 'story-vocab',
    title: 'Story Identity & Vocabulary',
    description: 'Title, emoji, chapter/episode words, and enabled modules',
    hub: 'story',
    sectionKey: 'story:vocab',
    keywords: ['title', 'name', 'emoji', 'chapter', 'episode', 'vocabulary', 'features', 'modules'],
  },
  {
    id: 'story-reading',
    title: 'Reading, Bookmark & Spoiler Safety',
    description: 'Spoiler Lock, Fog of War, sheet defaults, hover previews & overview widgets',
    hub: 'story',
    sectionKey: 'story-workspace-reading',
    keywords: ['spoiler', 'lock', 'fog', 'war', 'peek', 'bookmark', 'reading', 'overview', 'banner', 'hover'],
  },
  {
    id: 'story-recap',
    title: 'Recap Card & Counters',
    description: 'Summary bar and live counters shown at the top of Library',
    hub: 'story',
    sectionKey: 'story:recap',
    keywords: ['recap', 'counters', 'library', 'summary', 'stats'],
  },
  {
    id: 'story-arcs',
    title: 'Arcs & Volumes',
    description: 'Define chapter ranges and colors for story arcs',
    hub: 'story',
    sectionKey: 'story:arcs',
    keywords: ['arcs', 'volumes', 'sagas', 'chapter ranges'],
  },
  {
    id: 'story-atlas',
    title: 'Maps & Journey (Atlas)',
    description: 'Location relations, journey tracking, and portrait map pins',
    hub: 'story',
    sectionKey: 'story:atlas',
    keywords: ['atlas', 'map', 'maps', 'journey', 'pins', 'location', 'movement', 'territory'],
  },
  {
    id: 'schema-kinds',
    title: 'Kinds & Group Role Hierarchies',
    description: 'Entity types, fields, portraits, sheet layouts & default Group role ladders',
    hub: 'schema',
    schemaSub: 'kinds',
    keywords: ['kinds', 'character', 'faction', 'organization', 'group', 'hierarchy', 'ladder', 'roles', 'fields', 'sigil', 'portrait', 'presets'],
  },
  {
    id: 'schema-relations',
    title: 'Relations & Link Rules',
    description: 'Relationship verbs, direction, cardinality, colors & line styles',
    hub: 'schema',
    schemaSub: 'relations',
    keywords: ['relations', 'links', 'edges', 'cardinality', 'directed', 'phrases', 'line style'],
  },
  {
    id: 'schema-shortcuts',
    title: 'Shortcut Roles & Custom Actions',
    description: 'Membership, ownership, location, participation & 1-tap shortcuts',
    hub: 'schema',
    schemaSub: 'shortcuts',
    sectionKey: 'schema:shortcuts',
    keywords: ['shortcuts', 'roles', 'membership', 'join', 'own', 'move', 'event', 'participation'],
  },
  {
    id: 'capture-presets',
    title: 'Capture Presets',
    description: 'Reusable one-tap templates for new entries, multi-pick, and formulas',
    hub: 'capture',
    sectionKey: 'capture:presets',
    keywords: ['presets', 'capture', 'templates', 'quick', 'macro'],
  },
  {
    id: 'capture-organic',
    title: 'Organic Suggestions & Smart Prompts',
    description: 'Automatic schema hints and workflow recommendations while logging',
    hub: 'capture',
    sectionKey: 'capture:organic',
    keywords: ['organic', 'suggestions', 'auto', 'smart', 'prompts', 'hints'],
  },
  {
    id: 'capture-ai',
    title: 'Batch Extract & AI Settings',
    description: 'Chapter extraction context depth, token budget & evidence rules',
    hub: 'capture',
    sectionKey: 'capture:ai',
    keywords: ['ai', 'extract', 'batch', 'token', 'evidence', 'detail'],
  },
  {
    id: 'interface-theme',
    title: 'Theme, Palettes & Visual Style',
    description: 'Paper/Sepia/Dark/AMOLED themes, story palettes, accent, density & typography',
    hub: 'interface',
    sectionKey: 'app:theme',
    keywords: ['theme', 'dark', 'light', 'sepia', 'amoled', 'palette', 'color', 'accent', 'font', 'typography', 'density', 'corners', 'vibrancy'],
  },
  {
    id: 'interface-motion',
    title: 'Motion & Feel',
    description: 'Animation intensity, speed, area toggles & haptic feedback',
    hub: 'interface',
    sectionKey: 'app:motion',
    keywords: ['motion', 'animation', 'reduced', 'haptics', 'pace', 'speed'],
  },
  {
    id: 'interface-nav',
    title: 'Navigation & Default View',
    description: 'Landing page and visible desktop/mobile workspace tabs',
    hub: 'interface',
    sectionKey: 'interface:nav',
    keywords: ['navigation', 'nav', 'tabs', 'sidebar', 'mobile', 'landing', 'default view', 'hidden tools'],
  },
  {
    id: 'interface-arrow',
    title: 'Floating Quick-Capture Arrow',
    description: 'Form, size, color, transparency & edge docking for the quick arrow',
    hub: 'interface',
    sectionKey: 'app:arrow',
    keywords: ['arrow', 'floating', 'overlay', 'transparency', 'opacity', 'size', 'dock', 'quick capture'],
  },
  {
    id: 'interface-android',
    title: 'Android System-Wide Overlay',
    description: 'Companion Android APK overlay bubble controls',
    hub: 'interface',
    sectionKey: 'app:android',
    keywords: ['android', 'apk', 'bubble', 'system overlay', 'phone'],
  },
  {
    id: 'data-sync',
    title: 'Cloud Sync (GitHub Vault & Google Drive)',
    description: 'Manage story sync on GitHub and full-quality images on Google Drive',
    hub: 'data',
    sectionKey: 'data:sync',
    keywords: ['sync', 'cloud', 'github', 'drive', 'google', 'vault', 'token'],
  },
  {
    id: 'data-templates',
    title: 'Story Blueprints & Templates',
    description: 'Save, export, and import reusable story structures',
    hub: 'data',
    sectionKey: 'tpl:templates',
    keywords: ['templates', 'blueprints', 'export template', 'import template'],
  },
  {
    id: 'data-media',
    title: 'Media Storage & Local Folder',
    description: 'IndexedDB image cache, linked local folder, and unused blob cleanup',
    hub: 'data',
    sectionKey: 'data:media',
    keywords: ['media', 'storage', 'images', 'portraits', 'folder', 'cleanup', 'prune', 'disk'],
  },
  {
    id: 'data-backup',
    title: 'Backup, Export & Scale Benchmark',
    description: 'Full JSON backup/restore, Obsidian Markdown export & benchmark fixture',
    hub: 'data',
    sectionKey: 'tpl:backup',
    keywords: ['backup', 'json', 'export', 'import', 'obsidian', 'markdown', 'benchmark'],
  },
  {
    id: 'data-bin',
    title: 'Recycle Bin & 30-Day Story Bin',
    description: 'Restore or permanently purge deleted entries, logs, notes & stories',
    hub: 'data',
    sectionKey: 'data:bin',
    keywords: ['bin', 'trash', 'deleted', 'restore', 'purge', '30 days'],
  },
];

export function searchStudioSettings(query: string): StudioSettingCatalogItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  return STUDIO_SETTINGS_CATALOG.filter((item) => {
    const hay = `${item.title} ${item.description} ${item.hub} ${item.keywords.join(' ')}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
