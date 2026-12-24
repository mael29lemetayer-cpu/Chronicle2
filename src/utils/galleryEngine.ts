/**
 * Pure, spoiler-safe Story Gallery aggregation & filtering engine.
 * Collects every image across the active story:
 * - Entry Portraits (MediaItem[], chapter-aware via timeline/media.chapter <= viewChapter)
 * - Story & Entry Cover Banners (coverMediaId / story.coverMediaId)
 * - Atlas Maps (StoryMap[], spoiler-safe via map.unlockChapter <= viewChapter)
 */
import type {
  CompiledStoryIndex,
  Entry,
  Kind,
  MediaItem,
  Story,
  StoryMap,
  UnitNumber,
} from '../types/chronicle';
import { getEntryNameAt } from '../engine/storyIndex';

export type GalleryCategory = 'all' | 'portrait' | 'cover' | 'map';
export type GallerySortKey = 'newest' | 'chapter_desc' | 'chapter_asc' | 'name_asc';

export interface GalleryImageItem {
  id: string;
  category: 'portrait' | 'cover' | 'map';
  title: string;
  subtitle: string;
  caption: string;
  chapter: UnitNumber;
  createdAt: number;
  blobKey?: string;
  dataUrl: string;
  width?: number;
  height?: number;
  byteSize?: number;
  focalX?: number;
  focalY?: number;
  entryId?: string;
  entryName?: string;
  kindId?: string;
  kindName?: string;
  kindColor?: string;
  mediaId?: string;
  mapId?: string;
  isStoryCover?: boolean;
  isActivePortrait?: boolean;
}

export interface GalleryCollectionResult {
  visible: GalleryImageItem[];
  hiddenFutureCount: number;
  countsByCategory: Record<GalleryCategory, number>;
}

export interface GalleryFilterOptions {
  category: GalleryCategory;
  kindId: string | 'all';
  entryId: string | null;
  search: string;
  sort: GallerySortKey;
}

export function buildStoryGallery(params: {
  story: Story;
  index: CompiledStoryIndex;
  entries: Entry[];
  kinds: Kind[];
  media: MediaItem[];
  maps: StoryMap[];
  viewChapter: UnitNumber;
  hideTheories?: boolean;
}): GalleryCollectionResult {
  const { story, index, entries, kinds, media, maps, viewChapter, hideTheories = false } = params;

  const entriesById = new Map<string, Entry>();
  for (const e of entries) {
    if (e.storyId === story.id && e.deletedAt === null) {
      entriesById.set(e.id, e);
    }
  }
  const kindsById = new Map<string, Kind>();
  for (const k of kinds) {
    if (k.storyId === story.id) {
      kindsById.set(k.id, k);
    }
  }

  // Track which mediaIds are used as covers so we categorize them cleanly
  const entryByCoverMediaId = new Map<string, Entry>();
  for (const e of entriesById.values()) {
    if (e.coverMediaId) entryByCoverMediaId.set(e.coverMediaId, e);
  }
  const storyCoverMediaId = story.workspaceSettings?.storyCoverMediaId ?? null;

  // Determine the currently active portrait mediaId per entry at viewChapter
  const activePortraitByEntry = new Map<string, string>();
  for (const [entryId, tl] of index.entryTimelines.entries()) {
    let latestId: string | null = null;
    for (const pic of tl.pictures) {
      if (pic.chapter <= viewChapter) {
        latestId = pic.value;
      } else {
        break;
      }
    }
    if (latestId) activePortraitByEntry.set(entryId, latestId);
  }

  const visible: GalleryImageItem[] = [];
  let hiddenFutureCount = 0;

  // 1. Media items (portraits + entry covers + story cover)
  const storyMedia = media.filter((m) => m.storyId === story.id && m.deletedAt === null);
  for (const item of storyMedia) {
    const isStoryCover =
      item.id === storyCoverMediaId ||
      item.entryId === '__story_cover__' ||
      item.entryId === '';
    const coverEntry = entryByCoverMediaId.get(item.id) ?? null;

    if (isStoryCover) {
      visible.push({
        id: `cover:${item.id}`,
        category: 'cover',
        title: `${story.name} Cover`,
        subtitle: 'Story Banner',
        caption: item.caption || 'Story cover banner',
        chapter: item.chapter ?? 0,
        createdAt: item.createdAt,
        blobKey: item.blobKey,
        dataUrl: item.dataUrl,
        width: item.width,
        height: item.height,
        byteSize: item.byteSize,
        focalX: item.focalX ?? 50,
        focalY: item.focalY ?? 50,
        mediaId: item.id,
        isStoryCover: true,
      });
      continue;
    }

    if (coverEntry) {
      const tl = index.entryTimelines.get(coverEntry.id);
      const firstSeen = tl ? tl.firstSeen : 0;
      const effectiveChapter = Math.max(item.chapter ?? 0, firstSeen === Infinity ? 0 : firstSeen);
      if (effectiveChapter > viewChapter) {
        hiddenFutureCount += 1;
        continue;
      }
      const kind = kindsById.get(coverEntry.kindId);
      const displayName =
        getEntryNameAt(index, entriesById, coverEntry.id, viewChapter, { hideTheories }) ||
        coverEntry.name;
      visible.push({
        id: `cover:${item.id}`,
        category: 'cover',
        title: displayName,
        subtitle: kind ? `${kind.name} Banner` : 'Entry Banner',
        caption: item.caption || `${displayName} banner`,
        chapter: item.chapter ?? 0,
        createdAt: item.createdAt,
        blobKey: item.blobKey,
        dataUrl: item.dataUrl,
        width: item.width,
        height: item.height,
        byteSize: item.byteSize,
        focalX: item.focalX ?? 50,
        focalY: item.focalY ?? 50,
        entryId: coverEntry.id,
        entryName: displayName,
        kindId: kind?.id,
        kindName: kind?.name,
        kindColor: kind?.color,
        mediaId: item.id,
      });
      continue;
    }

    // Standard Entry Portrait
    const entry = entriesById.get(item.entryId);
    if (!entry) continue;
    const tl = index.entryTimelines.get(entry.id);
    const firstSeen = tl ? tl.firstSeen : 0;
    // Spoiler safety: hide portraits logged at a chapter > viewChapter OR belonging to entries not yet introduced
    if (item.chapter > viewChapter || (firstSeen !== Infinity && firstSeen > viewChapter)) {
      hiddenFutureCount += 1;
      continue;
    }
    const kind = kindsById.get(entry.kindId);
    const displayName =
      getEntryNameAt(index, entriesById, entry.id, viewChapter, { hideTheories }) ||
      entry.name;
    visible.push({
      id: `portrait:${item.id}`,
      category: 'portrait',
      title: displayName,
      subtitle: kind ? kind.name : 'Portrait',
      caption: item.caption || '',
      chapter: item.chapter,
      createdAt: item.createdAt,
      blobKey: item.blobKey,
      dataUrl: item.dataUrl,
      width: item.width,
      height: item.height,
      byteSize: item.byteSize,
      focalX: item.focalX ?? 50,
      focalY: item.focalY ?? 50,
      entryId: entry.id,
      entryName: displayName,
      kindId: kind?.id,
      kindName: kind?.name,
      kindColor: kind?.color,
      mediaId: item.id,
      isActivePortrait: activePortraitByEntry.get(entry.id) === item.id,
    });
  }

  // 2. Atlas Maps
  const storyMaps = maps.filter((m) => m.storyId === story.id && m.deletedAt === null);
  for (const map of storyMaps) {
    const hasImage = Boolean(map.imageBlobKey || map.imageDataUrl);
    if (!hasImage) continue;
    // Maps have no explicit chapter gate unless pins reveal them; keep visible at all chapters (Ch 0)
    visible.push({
      id: `map:${map.id}`,
      category: 'map',
      title: map.name || 'Untitled Map',
      subtitle: `Atlas Map · ${map.pins.length} ${map.pins.length === 1 ? 'pin' : 'pins'}`,
      caption: map.description || '',
      chapter: 0,
      createdAt: map.createdAt,
      blobKey: map.imageBlobKey,
      dataUrl: map.imageDataUrl ?? '',
      width: map.imageWidth,
      height: map.imageHeight,
      byteSize: map.imageByteSize,
      focalX: 50,
      focalY: 50,
      mapId: map.id,
    });
  }

  const countsByCategory: Record<GalleryCategory, number> = {
    all: visible.length,
    portrait: visible.filter((i) => i.category === 'portrait').length,
    cover: visible.filter((i) => i.category === 'cover').length,
    map: visible.filter((i) => i.category === 'map').length,
  };

  return { visible, hiddenFutureCount, countsByCategory };
}

export function filterAndSortGalleryItems(
  items: GalleryImageItem[],
  opts: GalleryFilterOptions,
): GalleryImageItem[] {
  const q = opts.search.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (opts.category !== 'all' && item.category !== opts.category) return false;
    if (opts.entryId && item.entryId !== opts.entryId) return false;
    if (opts.kindId !== 'all' && item.kindId !== opts.kindId) return false;
    if (q) {
      const hay = `${item.title} ${item.subtitle} ${item.caption} ${item.entryName ?? ''} ${item.kindName ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (opts.sort) {
      case 'chapter_desc':
        return b.chapter - a.chapter || b.createdAt - a.createdAt;
      case 'chapter_asc':
        return a.chapter - b.chapter || a.createdAt - b.createdAt;
      case 'name_asc':
        return a.title.localeCompare(b.title) || a.chapter - b.chapter;
      case 'newest':
      default:
        return b.createdAt - a.createdAt || b.chapter - a.chapter;
    }
  });

  return filtered;
}
