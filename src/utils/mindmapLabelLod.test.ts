import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLUSTER_LABEL_MIN_ZOOM,
  WHOLE_MAP_LABEL_MIN_ZOOM,
  resolveMindmapNodeLabelVisibility,
} from './mindmapLabelLod';

const BASE = {
  zoom: 1,
  isWholeMap: false,
  isClusterMode: false,
  isInCluster: false,
  inSpotlight: true,
  isOuterRing: false,
  isTop12: false,
  isHovered: false,
  isSelected: false,
  isFocused: false,
  isPathNode: false,
  hasAnchor: false,
  isNeighbor: false,
};

test('Zoomed-out cluster nodes hide names even for primary hubs, but always show on hover or zoom-in', () => {
  // Zoomed out in a cluster: primary linked hub stays hidden
  const zoomedOutHub = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: 0.45,
    isClusterMode: true,
    isInCluster: true,
    isTop12: true,
  });
  assert.equal(zoomedOutHub.eligible, false);

  // Zoomed out in a cluster with anchor neighbor: neighbor still stays hidden to prevent overlap explosion
  const zoomedOutNeighbor = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: 0.5,
    isClusterMode: true,
    isInCluster: true,
    hasAnchor: true,
    isNeighbor: true,
  });
  assert.equal(zoomedOutNeighbor.eligible, false);

  // Hovered node in zoomed-out cluster ALWAYS shows name
  const hovered = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: 0.25,
    isClusterMode: true,
    isInCluster: true,
    isHovered: true,
  });
  assert.equal(hovered.eligible, true);
  assert.equal(hovered.forceShow, true);

  // Zoomed in enough: cluster member names appear cleanly
  const zoomedIn = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: CLUSTER_LABEL_MIN_ZOOM,
    isClusterMode: true,
    isInCluster: true,
  });
  assert.equal(zoomedIn.eligible, true);
});

test('Zoomed-out whole map hides top-12 hub names until zoomed in or hovered', () => {
  const zoomedOutWholeHub = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: 0.5,
    isWholeMap: true,
    isTop12: true,
  });
  assert.equal(zoomedOutWholeHub.eligible, false);

  const zoomedOutWholeHovered = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: 0.4,
    isWholeMap: true,
    isHovered: true,
  });
  assert.equal(zoomedOutWholeHovered.eligible, true);
  assert.equal(zoomedOutWholeHovered.forceShow, true);

  const zoomedInWhole = resolveMindmapNodeLabelVisibility({
    ...BASE,
    zoom: WHOLE_MAP_LABEL_MIN_ZOOM,
    isWholeMap: true,
    isTop12: false,
  });
  assert.equal(zoomedInWhole.eligible, true);
});
