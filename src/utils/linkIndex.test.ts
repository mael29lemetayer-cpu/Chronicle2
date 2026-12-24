import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveLinkView, LinkInterval } from '../types/chronicle';
import { buildActiveLinkIndex, getLinksForEntryAndRelation } from './linkIndex';

function makeLink(fromId: string, toId: string, relationTypeId: string): ActiveLinkView {
  const interval: LinkInterval = {
    id: `${fromId}_${toId}_${relationTypeId}`,
    opId: 'op1',
    statementId: 's1',
    fromId,
    toId,
    relationTypeId,
    start: 1,
    startSeq: 1,
    end: null,
    endSeq: null,
    endOpId: null,
    certaintyTimeline: [{ chapter: 1, seq: 1, certainty: 'confirmed' }],
  };
  return {
    interval,
    fromId,
    toId,
    relationTypeId,
    certainty: 'confirmed',
  };
}

test('buildActiveLinkIndex indexes outgoing, incoming, and undirected links in O(1)', () => {
  const links = [
    makeLink('klein', 'nighthawks', 'r_member'),
    makeLink('dunn', 'nighthawks', 'r_member'),
    makeLink('klein', 'tingen', 'r_loc'),
  ];

  const idx = buildActiveLinkIndex(links);
  assert.equal(idx.activeRelationIds.has('r_member'), true);
  assert.equal(idx.activeRelationIds.has('r_loc'), true);
  assert.equal(idx.byFrom.get('klein')?.length, 2);
  assert.equal(idx.byTo.get('nighthawks')?.length, 2);

  assert.equal(getLinksForEntryAndRelation(idx, 'klein', 'r_member', 'out').length, 1);
  assert.equal(getLinksForEntryAndRelation(idx, 'nighthawks', 'r_member', 'in').length, 2);
  assert.equal(getLinksForEntryAndRelation(idx, 'nighthawks', 'r_member', 'out').length, 0);
  assert.equal(getLinksForEntryAndRelation(idx, 'nighthawks', 'r_member', 'both').length, 2);
});
