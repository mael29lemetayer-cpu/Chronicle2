import { useEffect, useState } from 'react';
import {
  getCachedObjectUrl,
  resolveMediaObjectUrl,
  subscribeMediaKey,
} from '../data/mediaStore';

/**
 * Resolves a MediaItem or StoryMap image reference (dedicated blobKey OR legacy dataUrl)
 * into a ready-to-render image src with zero-flicker in-memory ObjectURL caching.
 */
export function useMediaUrl(blobKey?: string | null, fallbackDataUrl?: string | null): string | null {
  const [url, setUrl] = useState<string | null>(() => {
    if (blobKey) {
      return getCachedObjectUrl(blobKey) || fallbackDataUrl || null;
    }
    return fallbackDataUrl || null;
  });

  useEffect(() => {
    let active = true;
    if (!blobKey) {
      setUrl(fallbackDataUrl || null);
      return;
    }

    const syncFromCacheOrLoad = () => {
      const cached = getCachedObjectUrl(blobKey);
      if (cached) {
        if (active) setUrl(cached);
        return;
      }
      resolveMediaObjectUrl(blobKey).then((resolved) => {
        if (!active) return;
        setUrl(resolved || fallbackDataUrl || null);
      });
    };

    syncFromCacheOrLoad();
    const unsub = subscribeMediaKey(blobKey, () => {
      if (!active) return;
      syncFromCacheOrLoad();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [blobKey, fallbackDataUrl]);

  return url;
}
