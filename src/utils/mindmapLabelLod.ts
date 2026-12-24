/**
 * Pure Level-of-Detail (LOD) rules for Mindmap node name visibility.
 *
 * Keeps zoomed-out cluster and whole-map views visually clean (no overlapping
 * hub/cluster text clutter) while guaranteeing names always appear on hover,
 * selection, focus, Path Finder, or once zoomed in enough to read comfortably.
 */
export const WHOLE_MAP_LABEL_MIN_ZOOM = 0.72;
export const CLUSTER_LABEL_MIN_ZOOM = 0.78;

export interface MindmapNodeLabelInput {
  zoom: number;
  isWholeMap: boolean;
  isClusterMode: boolean;
  isInCluster: boolean;
  inSpotlight: boolean;
  isOuterRing: boolean;
  isTop12: boolean;
  isHovered: boolean;
  isSelected: boolean;
  isFocused: boolean;
  isPathNode: boolean;
  hasAnchor: boolean;
  isNeighbor: boolean;
}

export interface MindmapNodeLabelDecision {
  eligible: boolean;
  forceShow: boolean;
}

export function resolveMindmapNodeLabelVisibility(
  input: MindmapNodeLabelInput,
): MindmapNodeLabelDecision {
  const {
    zoom,
    isWholeMap,
    isClusterMode,
    isInCluster,
    inSpotlight,
    isOuterRing,
    isTop12,
    isHovered,
    isSelected,
    isFocused,
    isPathNode,
    hasAnchor,
    isNeighbor,
  } = input;

  // Direct user interaction ALWAYS reveals the node's name regardless of zoom level
  const isDirectFocus = isHovered || isSelected || isFocused || isPathNode;
  if (isDirectFocus) {
    return { eligible: true, forceShow: true };
  }

  // Cluster mode: hide ALL unhovered node names inside clusters while zoomed out
  // so cluster bubbles and structure stay clean (even for primary linked hubs)
  if (isClusterMode) {
    if (zoom < CLUSTER_LABEL_MIN_ZOOM) {
      // Outside-cluster isolated nodes also stay quiet when deeply zoomed out
      if (isInCluster || zoom < WHOLE_MAP_LABEL_MIN_ZOOM) {
        return { eligible: false, forceShow: false };
      }
      return { eligible: inSpotlight, forceShow: false };
    }
    if (hasAnchor && isNeighbor) {
      return { eligible: true, forceShow: true };
    }
    return { eligible: inSpotlight, forceShow: false };
  }

  // Whole map: no automatic labels (including primary linked hubs) while zoomed out
  if (isWholeMap) {
    if (zoom < WHOLE_MAP_LABEL_MIN_ZOOM) {
      return { eligible: false, forceShow: false };
    }
    if (hasAnchor && isNeighbor) {
      return { eligible: true, forceShow: true };
    }
    return { eligible: true, forceShow: isTop12 && zoom >= 0.95 };
  }

  // Focused radial / Columns modes
  if (hasAnchor && isNeighbor) {
    return { eligible: true, forceShow: true };
  }
  if (isOuterRing) {
    return { eligible: false, forceShow: false };
  }
  if (zoom < 0.45) {
    return { eligible: false, forceShow: false };
  }
  return { eligible: true, forceShow: false };
}
