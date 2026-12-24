import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultiPickFormulas,
  extractTemplateVariables,
  renderFormulaTemplate,
} from './capturePresets';
import type { Entry, Kind, RelationType } from '../types/chronicle';

function makeKind(id: string, name: string, sigil: string, isTimeline = false): Kind {
  return {
    id,
    storyId: 's1',
    name,
    plural: `${name}s`,
    icon: 'user',
    color: '#4F46E5',
    shape: 'circle',
    sigil,
    nature: 'physical',
    isGroup: false,
    linkable: true,
    isTimeline,
    fields: [],
    statusFieldId: null,
    summaryFieldId: null,
    librarySubtitleFieldId: null,
    inactiveValues: [],
    roleOptions: [],
    captureLayout: [],
    sheetLayout: [],
    peekLayout: [],
    aiHint: '',
    sort: 0,
  };
}

function makeEntry(id: string, kindId: string, name: string): Entry {
  return {
    id,
    storyId: 's1',
    kindId,
    name,
    pinned: false,
    minor: false,
    createdAt: 1,
    deletedAt: null,
  };
}

test('extractTemplateVariables finds unique placeholders in order with sigil hints', () => {
  const tpl = 'NEW(@{{Name}})\n@{{Name}} walks ^{{Pathway}} as "{{Rank}}"';
  const vars = extractTemplateVariables(tpl, ['@', '^', '#']);
  assert.deepEqual(vars, [
    { key: 'Name', sigilHint: '@' },
    { key: 'Pathway', sigilHint: '^' },
    { key: 'Rank', sigilHint: null },
  ]);
});

test('renderFormulaTemplate brackets multi-word references after sigils and strips duplicate sigils', () => {
  const tpl = 'NEW(@{{Name}})\n@{{Name}} walks ^{{Pathway}} as "{{Rank}}"';
  const out = renderFormulaTemplate(
    tpl,
    {
      Name: 'Klein Moretti',
      Pathway: '^Seer',
      Rank: 'Seq 9: Seer',
    },
    ['@', '^', '#'],
  );
  assert.equal(out, 'NEW(@[Klein Moretti])\n@[Klein Moretti] walks ^Seer as "Seq 9: Seer"');
});

test('buildMultiPickFormulas supports present, link_to_target, and event actions', () => {
  const kChar = makeKind('k_char', 'Character', '@');
  const kLoc = makeKind('k_loc', 'Location', '%');
  const kEv = makeKind('k_ev', 'Event', '!', true);
  const kindsById = new Map<string, Kind>([
    [kChar.id, kChar],
    [kLoc.id, kLoc],
    [kEv.id, kEv],
  ]);

  const klein = makeEntry('e1', 'k_char', 'Klein');
  const dunn = makeEntry('e2', 'k_char', 'Dunn Smith');
  const tingen = makeEntry('e3', 'k_loc', 'Tingen');

  const present = buildMultiPickFormulas({
    action: 'present',
    selectedEntries: [klein, dunn],
    kindsById,
  });
  assert.equal(present.length, 1);
  assert.equal(present[0].formula, '@Klein @[Dunn Smith]');

  const rel: RelationType = {
    id: 'r_loc',
    storyId: 's1',
    code: 'located_in',
    name: 'located in',
    reverseName: 'contains',
    directed: true,
    color: '#0D9488',
    lineStyle: 'solid',
    allowedSourceKindIds: [],
    allowedTargetKindIds: ['k_loc'],
    phrases: ['located in'],
    cardinality: 'many',
    exclusiveSet: null,
    hierarchy: false,
    identity: false,
    sheetSection: true,
    sheetHeading: 'Location',
    sheetReverseHeading: 'Here',
    showOnMap: true,
    showOnCapture: true,
    captureLabel: 'Location',
    aiHint: '',
    archived: false,
  };

  const linked = buildMultiPickFormulas({
    action: 'link_to_target',
    selectedEntries: [klein, dunn],
    kindsById,
    relation: rel,
    targetEntry: tingen,
    role: 'Patrolling',
  });
  assert.equal(linked.length, 2);
  assert.equal(linked[0].formula, '@Klein located in %Tingen as "Patrolling"');
  assert.equal(linked[1].formula, '@[Dunn Smith] located in %Tingen as "Patrolling"');

  const ev = buildMultiPickFormulas({
    action: 'event',
    selectedEntries: [klein, dunn],
    kindsById,
    eventTitle: 'Nighthawk Briefing',
    eventPlaceEntry: tingen,
    eventTimeLabel: 'Evening',
    timelineKind: kEv,
  });
  assert.equal(ev.length, 1);
  assert.equal(ev[0].formula, '!"Nighthawk Briefing" @Klein @[Dunn Smith] at %Tingen when "Evening"');
});
