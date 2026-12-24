export interface TriggerRectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface FloatingMenuPositionInput {
  triggerRect: TriggerRectLike;
  viewportWidth: number;
  viewportHeight: number;
  /** Offset of visual viewport relative to layout viewport (e.g. mobile pinch-zoom) */
  viewportOffsetTop?: number;
  viewportOffsetLeft?: number;
  minWidth?: number;
  maxWidth?: number;
  /** Desired height of the entire menu (header + list) used for flip-up heuristics */
  preferredHeight?: number;
  /** Non-list chrome inside the menu (search input, padding, filter chips) subtracted from maxListHeight */
  chromeHeight?: number;
  /** Cap on the scrollable list area height */
  maxListCap?: number;
  gap?: number;
  margin?: number;
}

export interface FloatingMenuPositionResult {
  visible: boolean;
  placement: 'below' | 'above';
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxListHeight: number;
}

/**
 * Pure viewport-clamped positioning math for portaled searchable dropdowns and comboboxes.
 * Guarantees menus always anchor cleanly to their trigger, flip above when near the bottom,
 * clamp horizontally inside narrow mobile viewports, and shrink their scrollable list height
 * instead of overflowing off-screen.
 */
export function computeFloatingMenuRect(
  input: FloatingMenuPositionInput,
): FloatingMenuPositionResult {
  const {
    triggerRect,
    viewportWidth,
    viewportHeight,
    viewportOffsetTop = 0,
    viewportOffsetLeft = 0,
    minWidth = 230,
    maxWidth = 340,
    preferredHeight = 260,
    chromeHeight = 56,
    maxListCap = 240,
    gap = 4,
    margin = 8,
  } = input;

  const vw = Math.max(160, viewportWidth);
  const vh = Math.max(160, viewportHeight);

  const visibleTop = viewportOffsetTop;
  const visibleBottom = viewportOffsetTop + vh;
  const visibleLeft = viewportOffsetLeft;
  const visibleRight = viewportOffsetLeft + vw;

  // Hide cleanly if the trigger has scrolled completely out of the visible viewport
  const isOutOfView =
    triggerRect.bottom <= visibleTop + 2 ||
    triggerRect.top >= visibleBottom - 2 ||
    triggerRect.right <= visibleLeft + 2 ||
    triggerRect.left >= visibleRight - 2;

  const maxAllowedW = Math.max(140, vw - margin * 2);
  const width = Math.round(
    Math.min(Math.max(triggerRect.width, minWidth), Math.min(maxWidth, maxAllowedW)),
  );

  const minLeft = visibleLeft + margin;
  const maxLeft = Math.max(minLeft, visibleRight - width - margin);
  const left = Math.round(Math.max(minLeft, Math.min(triggerRect.left, maxLeft)));

  const spaceBelow = Math.max(0, visibleBottom - triggerRect.bottom - gap - margin);
  const spaceAbove = Math.max(0, triggerRect.top - visibleTop - gap - margin);
  const flipUp = spaceBelow < Math.min(preferredHeight, 220) && spaceAbove > spaceBelow;

  const availableVertical = flipUp ? spaceAbove : spaceBelow;
  const maxListHeight = Math.round(
    Math.max(96, Math.min(maxListCap, availableVertical - chromeHeight)),
  );

  if (flipUp) {
    // Anchor using `bottom` relative to the layout viewport (innerHeight) so height changes stay pinned to trigger top
    const layoutVh =
      typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : vh;
    const bottom = Math.round(Math.max(margin, layoutVh - triggerRect.top + gap));
    return {
      visible: !isOutOfView,
      placement: 'above',
      left,
      bottom,
      width,
      maxListHeight,
    };
  }

  const top = Math.round(Math.max(visibleTop + margin, triggerRect.bottom + gap));
  return {
    visible: !isOutOfView,
    placement: 'below',
    left,
    top,
    width,
    maxListHeight,
  };
}

/**
 * Resolves the safest portal mount node for floating menus & tooltips.
 * Uses `document.fullscreenElement` when active so overlays remain visible inside native
 * browser fullscreen (e.g. Atlas Map fullscreen), falling back to `document.body`.
 */
export function getFloatingPortalContainer(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const fsEl = document.fullscreenElement;
  if (fsEl instanceof HTMLElement) return fsEl;
  return document.body;
}
