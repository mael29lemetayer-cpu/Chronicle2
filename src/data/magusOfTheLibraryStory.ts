/**
 * "Magus of the Library" (Toshokan no Daimajutsushi) Showcase & Stress-Test Story.
 * Built from wiki/fandom worldbuilding: Atlatonan Continent, Aftzaak (City of Books),
 * the Twelve Offices of the Central Library, Autonomous Regions, Peoples, 86th Class
 * Kafna Trainees, Theo Fumis's journey across Chapters 1-45, and 2 linked Atlas Maps.
 */
import type { Entry, StoryMap, StoryMapPin, StoryTemplate } from '../types/chronicle';
import { createId, normalizeName } from '../engine/normalize';
import { defaultSheetLayout } from '../templates/builtinTemplates';

export const MAGUS_OF_THE_LIBRARY_TEMPLATE: StoryTemplate = {
  id: 'tpl_magus_library',
  name: 'Magus of the Library (Atlatonan Chronicle)',
  description:
    'Multi-region fantasy world tracker with Autonomous Regions, Twelve Library Offices, Peoples/Races, Books & Artifacts, and multi-map Atlas journeys.',
  badge: 'Worldbuilding',
  builtIn: true,
  vocabulary: {
    unitSingular: 'Chapter',
    unitPlural: 'Chapters',
    unitShort: 'Ch',
    arcSingular: 'Arc',
    arcPlural: 'Arcs',
  },
  features: {
    arcs: true,
    journal: true,
    pictures: true,
    quotes: true,
    theories: true,
    inbox: true,
    map: true,
    atlas: true,
    chart: true,
  },
  kinds: [
    {
      id: 'mk_char',
      name: 'Character',
      plural: 'Characters',
      sigil: '@',
      icon: 'user',
      color: '#4F46E5',
      shape: 'circle',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'status',
          label: 'Status',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Active' },
            { value: 'Trainee' },
            { value: 'Kafna' },
            { value: 'Historical' },
            { value: 'Missing' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Current role or status.',
          archived: false,
        },
        {
          id: 'rank',
          label: 'Rank / Title',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Kafna title, trainee class, or seat.',
          archived: false,
        },
        {
          id: 'heritage',
          label: 'Heritage / People',
          type: 'entry',
          entryKindId: 'mk_race',
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Peoples or ethnic heritage.',
          archived: false,
        },
        {
          id: 'goal',
          label: 'Desired Office / Goal',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Goal or target Office.',
          archived: false,
        },
      ],
      statusFieldId: 'status',
      summaryFieldId: 'rank',
      librarySubtitleFieldId: 'rank',
      inactiveValues: ['Historical'],
      roleOptions: ['Trainee', 'Kafna', 'Steward', 'Sage', 'Mentor', 'Author'],
      captureLayout: ['status', 'desc', 'rel:mr_loc_at', 'rel:mr_member', 'rel:mr_peer', 'rel:mr_owns', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'status' },
        { type: 'field', fieldId: 'rank' },
        { type: 'field', fieldId: 'heritage' },
        { type: 'relation', relationTypeId: 'mr_member' },
        { type: 'relation', relationTypeId: 'mr_loc_at' },
      ],
      aiHint: 'Named people, Kafna librarians, trainees, and historical figures.',
      sort: 0,
    },
    {
      id: 'mk_org',
      name: 'Office / Organization',
      plural: 'Offices & Groups',
      sigil: '#',
      icon: 'building',
      color: '#0D9488',
      shape: 'square',
      nature: 'physical',
      isGroup: true,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'motto',
          label: 'Creed / Motto',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Office motto or mandate.',
          archived: false,
        },
        {
          id: 'mandate',
          label: 'Mandate',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Primary responsibility in the Central Library.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'mandate',
      librarySubtitleFieldId: 'mandate',
      inactiveValues: [],
      roleOptions: ['Steward', 'Kafna', 'Trainee', 'Apprentice', 'Assistant'],
      captureLayout: ['desc', 'rel:mr_member', 'rel:mr_loc_at', 'note'],
      sheetLayout: defaultSheetLayout(true, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'motto' },
        { type: 'field', fieldId: 'mandate' },
        { type: 'relation', relationTypeId: 'mr_member' },
      ],
      aiHint: 'The Twelve Offices of the Central Library and trainee classes.',
      sort: 1,
    },
    {
      id: 'mk_place',
      name: 'Location',
      plural: 'Locations',
      sigil: '%',
      icon: 'map-pin',
      color: '#D97706',
      shape: 'hexagon',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      isLocation: true,
      fields: [
        {
          id: 'scale',
          label: 'Region Type',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Continent' },
            { value: 'Autonomous Region' },
            { value: 'City' },
            { value: 'Village' },
            { value: 'Precinct / Building' },
            { value: 'Natural Landmark' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Geographic scale.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'scale',
      librarySubtitleFieldId: 'scale',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['desc', 'rel:mr_loc_in', 'rel:mr_borders', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'scale' },
        { type: 'relation', relationTypeId: 'mr_loc_in' },
      ],
      aiHint: 'Continents, Autonomous Regions, cities, villages, rivers, and library halls.',
      sort: 2,
    },
    {
      id: 'mk_race',
      name: 'People / Race',
      plural: 'Peoples & Races',
      sigil: '~',
      icon: 'sparkles',
      color: '#7C3AED',
      shape: 'diamond',
      nature: 'abstract',
      isGroup: true,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'traits',
          label: 'Distinctive Traits',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Physical or cultural hallmarks.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'traits',
      librarySubtitleFieldId: 'traits',
      inactiveValues: [],
      roleOptions: ['Full-blooded', 'Half-blooded', 'Clan Member'],
      captureLayout: ['desc', 'rel:mr_loc_at', 'note'],
      sheetLayout: defaultSheetLayout(true, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'traits' },
      ],
      aiHint: 'Peoples and races inhabiting Atlatonan.',
      sort: 3,
    },
    {
      id: 'mk_item',
      name: 'Book / Artifact',
      plural: 'Books & Artifacts',
      sigil: '€',
      icon: 'book-open',
      color: '#B45309',
      shape: 'square',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'category',
          label: 'Category',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Book' },
            { value: 'Law / Code' },
            { value: 'Vestment' },
            { value: 'Mana Tool' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Type of book or library artifact.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'category',
      librarySubtitleFieldId: 'category',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['desc', 'rel:mr_owns', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'category' },
      ],
      aiHint: 'Key books, Library Code, Kaachni robes, and manalight devices.',
      sort: 4,
    },
    {
      id: 'mk_event',
      name: 'Event',
      plural: 'Events',
      sigil: '!',
      icon: 'zap',
      color: '#E11D48',
      shape: 'diamond',
      nature: 'abstract',
      isGroup: false,
      linkable: true,
      isTimeline: true,
      fields: [],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: null,
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['desc', 'rel:mr_part', 'note'],
      sheetLayout: defaultSheetLayout(false, true),
      peekLayout: [
        { type: 'summary' },
        { type: 'relation', relationTypeId: 'mr_part' },
      ],
      aiHint: 'Turning points across Theo’s journey and the Central Library.',
      sort: 5,
    },
    {
      id: 'mk_lore',
      name: 'Lore / Mystery',
      plural: 'Lore & Mysteries',
      sigil: '?',
      icon: 'help-circle',
      color: '#2563EB',
      shape: 'square',
      nature: 'abstract',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: null,
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['desc', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [{ type: 'summary' }],
      aiHint: 'Secrets, historical conflicts, and mysteries of Atlatonan.',
      sort: 6,
    },
  ],
  relationTypes: [
    {
      id: 'mr_loc_in',
      code: 'located_in',
      name: 'located in',
      reverseName: 'contains',
      phrases: ['located in', 'situated in', 'inside', 'part of region'],
      directed: true,
      allowedSourceKindIds: ['mk_place'],
      allowedTargetKindIds: ['mk_place'],
      cardinality: 'one_per_source',
      exclusiveSet: null,
      hierarchy: true,
      identity: false,
      color: '#D97706',
      lineStyle: 'solid',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Located In',
      sheetReverseHeading: 'Contains Places',
      showOnCapture: true,
      captureLabel: 'Located in…',
      roleLabel: 'Region note',
      aiHint: 'Geographic containment between places and regions.',
      archived: false,
    },
    {
      id: 'mr_loc_at',
      code: 'located_at',
      name: 'located at',
      reverseName: 'present here',
      phrases: ['located at', 'at', 'travels to', 'arrives at', 'resides in', 'based in'],
      directed: true,
      allowedSourceKindIds: ['mk_char', 'mk_org', 'mk_item', 'mk_race'],
      allowedTargetKindIds: ['mk_place'],
      cardinality: 'one_per_source',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      color: '#0EA5E9',
      lineStyle: 'dotted',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Location',
      sheetReverseHeading: 'Currently Here',
      showOnCapture: true,
      captureLabel: 'At location…',
      roleLabel: 'Context',
      aiHint: 'Where a character, office, or people is situated at a chapter.',
      archived: false,
    },
    {
      id: 'mr_member',
      code: 'member_of',
      name: 'member of',
      reverseName: 'has member',
      phrases: ['member of', 'belongs to', 'serves in', 'division of', 'office of'],
      directed: true,
      allowedSourceKindIds: ['mk_char', 'mk_org'],
      allowedTargetKindIds: ['mk_org'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: true,
      identity: false,
      color: '#0D9488',
      lineStyle: 'solid',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Offices & Affiliations',
      sheetReverseHeading: 'Members & Sub-Offices',
      showOnCapture: true,
      captureLabel: 'Member of…',
      roleLabel: 'Position',
      rolePresets: ['Steward', 'Kafna', 'Trainee', 'Apprentice', 'Division'],
      aiHint: 'Membership in Offices, Central Library, or trainee cohorts.',
      archived: false,
    },
    {
      id: 'mr_borders',
      code: 'borders',
      name: 'borders',
      reverseName: 'borders',
      phrases: ['borders', 'adjacent to', 'neighbors'],
      directed: false,
      allowedSourceKindIds: ['mk_place'],
      allowedTargetKindIds: ['mk_place'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      color: '#059669',
      lineStyle: 'dashed',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Bordering Regions',
      sheetReverseHeading: 'Bordering Regions',
      showOnCapture: false,
      captureLabel: 'Borders…',
      aiHint: 'Shared geographic border between regions.',
      archived: false,
    },
    {
      id: 'mr_owns',
      code: 'owns',
      name: 'owns',
      reverseName: 'held by',
      phrases: ['owns', 'carries', 'lent', 'possesses', 'wears'],
      directed: true,
      allowedSourceKindIds: ['mk_char', 'mk_org'],
      allowedTargetKindIds: ['mk_item'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      color: '#B45309',
      lineStyle: 'solid',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Books & Artifacts',
      sheetReverseHeading: 'Bearer / Keeper',
      showOnCapture: true,
      captureLabel: 'Owns / Carries…',
      aiHint: 'Possession of books, robes, or library items.',
      archived: false,
    },
    {
      id: 'mr_part',
      code: 'participated_in',
      name: 'participated in',
      reverseName: 'participants',
      phrases: ['participated in', 'present at', 'involved in'],
      directed: true,
      allowedSourceKindIds: ['mk_char', 'mk_org'],
      allowedTargetKindIds: ['mk_event'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      color: '#E11D48',
      lineStyle: 'solid',
      showOnMap: false,
      sheetSection: true,
      sheetHeading: 'Events',
      sheetReverseHeading: 'Participants',
      showOnCapture: true,
      captureLabel: 'Participated in…',
      aiHint: 'Involvement in timeline events.',
      archived: false,
    },
    {
      id: 'mr_mentors',
      code: 'mentors',
      name: 'mentors',
      reverseName: 'inspired by',
      phrases: ['mentors', 'inspires', 'guides', 'teaches'],
      directed: true,
      allowedSourceKindIds: ['mk_char'],
      allowedTargetKindIds: ['mk_char'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      color: '#7C3AED',
      lineStyle: 'dashed',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Mentors / Guides',
      sheetReverseHeading: 'Mentored By',
      showOnCapture: true,
      captureLabel: 'Mentors…',
      aiHint: 'Mentorship or guiding influence.',
      archived: false,
    },
    {
      id: 'mr_peer',
      code: 'peer_of',
      name: 'peer of',
      reverseName: 'peer of',
      phrases: ['peer of', 'classmate of', 'ally of', 'friend of'],
      directed: false,
      allowedSourceKindIds: ['mk_char'],
      allowedTargetKindIds: ['mk_char'],
      cardinality: 'many',
      exclusiveSet: 'stance',
      hierarchy: false,
      identity: false,
      color: '#2563EB',
      lineStyle: 'solid',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Peers & Allies',
      sheetReverseHeading: 'Peers & Allies',
      showOnCapture: true,
      captureLabel: 'Peer / Ally of…',
      aiHint: 'Friendly peers and 86th Class companions.',
      archived: false,
    },
    {
      id: 'mr_rival',
      code: 'rival_of',
      name: 'rival of',
      reverseName: 'rival of',
      phrases: ['rival of', 'opposes', 'clashes with'],
      directed: false,
      allowedSourceKindIds: ['mk_char', 'mk_org'],
      allowedTargetKindIds: ['mk_char', 'mk_org'],
      cardinality: 'many',
      exclusiveSet: 'stance',
      hierarchy: false,
      identity: false,
      color: '#DC2626',
      lineStyle: 'dashed',
      showOnMap: true,
      sheetSection: true,
      sheetHeading: 'Rivals & Conflicts',
      sheetReverseHeading: 'Rivals & Conflicts',
      showOnCapture: true,
      captureLabel: 'Rival of…',
      aiHint: 'Rivalry or ideological friction.',
      archived: false,
    },
  ],
  roleMap: {
    membership: 'mr_member',
    ownership: 'mr_owns',
    location: 'mr_loc_at',
    participation: 'mr_part',
  },
  aiNotes:
    'Magus of the Library (Toshokan no Daimajutsushi) by Mitsu Izumi. Track Theo Fumis, the 86th Class Kafna trainees, the Twelve Offices of the Central Library of Aftzaak, and the Autonomous Regions of Atlatonan.',
  recapConfig: {
    continueReading: true,
    recentChapters: true,
    recentChanges: true,
    inboxCount: true,
    counters: [
      { id: 'mc1', label: 'Characters', kindId: 'mk_char' },
      { id: 'mc2', label: 'Offices', kindId: 'mk_org' },
      { id: 'mc3', label: 'Locations', kindId: 'mk_place' },
    ],
  },
  deletedAt: null,
};

export const MAGUS_OF_THE_LIBRARY_SCRIPT = `
ARC("Amun Village", 1, 4)
ARC("Journey to Aftzaak", 5, 8)
ARC("Kafna Exam", 9, 14)
ARC("Kafna Training", 15, 33)
ARC("Attack on Aftzaak", 34, 39)
ARC("History of Stories", 40, 45)

1: "The Boy with Pointed Ears and the Kafna of Protections"
%"Atlatonan Continent": "Vast continent divided into Autonomous Regions radiating around the neutral capital of Aftzaak."
%"Atlatonan Continent".scale = Continent
%"Aftzaak": "The neutral City of Books at the heart of Atlatonan, home to the Central Library."
%"Aftzaak".scale = City
%"Aftzaak" located in %"Atlatonan Continent"
%"Hyron Autonomous Region": "Western autonomous territory of the Hyron people, known for ancient forests and strict hierarchies."
%"Hyron Autonomous Region".scale = "Autonomous Region"
%"Hyron Autonomous Region" located in %"Atlatonan Continent"
%"Amun Village": "The Village of the Great Tree in Hyron; impoverished border village where Theo Fumis grew up in the slums."
%"Amun Village".scale = Village
%"Amun Village" located in %"Hyron Autonomous Region"
%"Amun Local Library": "Small regional branch library in Amun Village whose keeper barred Theo because of his Haupi blood."
%"Amun Local Library".scale = "Precinct / Building"
%"Amun Local Library" located in %"Amun Village"
%"Rakta Autonomous Region": "Northern-eastern autonomous region of the Rakta clans, famed for scholars and star-watchers."
%"Rakta Autonomous Region".scale = "Autonomous Region"
%"Rakta Autonomous Region" located in %"Atlatonan Continent"
%"Hydiah Autonomous Region": "Southern-eastern autonomous region inhabited by the tall, stalwart Hydiah people."
%"Hydiah Autonomous Region".scale = "Autonomous Region"
%"Hydiah Autonomous Region" located in %"Atlatonan Continent"
%"Creyak Autonomous Region": "Northern mountainous region of the Creyak people."
%"Creyak Autonomous Region".scale = "Autonomous Region"
%"Creyak Autonomous Region" located in %"Atlatonan Continent"
%"Cauicha Autonomous Region": "Southwestern autonomous region bordering Hyron."
%"Cauicha Autonomous Region".scale = "Autonomous Region"
%"Cauicha Autonomous Region" located in %"Atlatonan Continent"
%"Lake Tata": "Great inland lake feeding the Afta River north of Aftzaak."
%"Lake Tata".scale = "Natural Landmark"
%"Lake Tata" located in %"Atlatonan Continent"
%"Afta River": "Major trade waterway flowing from Lake Tata just north of Aftzaak."
%"Afta River".scale = "Natural Landmark"
%"Afta River" located in %"Atlatonan Continent"
%"Hyron Autonomous Region" borders %"Aftzaak"
%"Hyron Autonomous Region" borders %"Cauicha Autonomous Region"
%"Hyron Autonomous Region" borders %"Creyak Autonomous Region"
%"Rakta Autonomous Region" borders %"Aftzaak"
%"Rakta Autonomous Region" borders %"Creyak Autonomous Region"
%"Rakta Autonomous Region" borders %"Hydiah Autonomous Region"
%"Hydiah Autonomous Region" borders %"Aftzaak"

~"Haupi": "Pointed-eared elvish people who nearly suffered genocide under the Emissary of Wormwood; often discriminated against."
~"Haupi".traits = "Long pointed ears, deep affinity for mana and stories"
~"Hyron": "Inhabitants of the Hyron Autonomous Region with proud noble houses such as the Hahal'k family."
~"Hyron".traits = "Traditionalist regional clans"
~"Rakta": "People of the Rakta Autonomous Region, including the Inland Rakta clan known for large expressive eyes."
~"Rakta".traits = "Large eyes, scholarly and astronomical traditions"
~"Hydiah": "Tall, hardy people from the Hydiah Autonomous Region."
~"Hydiah".traits = "Remarkable height and endurance"
~"Kokopah": "Small winged valley sprites native to Atlatonan."
~"Kokopah".traits = "Winged valley dwellers"

#"Central Library of Aftzaak": "Supreme neutral institution preserving a copy of every written text on Atlatonan, governed by Twelve Offices."
#"Central Library of Aftzaak".motto = "To protect the world by protecting its books"
#"Central Library of Aftzaak".mandate = "Collect, preserve, and share knowledge impartially"
#"Central Library of Aftzaak" located at %"Aftzaak"
#"Protections Office": "One of the Twelve Offices; polices illegal or revisionist books, prevents book theft, and defends library assets."
#"Protections Office".motto = "Tough Bodies are the Backbone of the Library"
#"Protections Office".mandate = "Security, enforcement, and recovery of illicit texts"
#"Protections Office" member of #"Central Library of Aftzaak" as "Division"
#"Guidance Office": "Most sought-after Office among Kafna trainees, bearing the Eye of Heaven pattern on their Kaachni."
#"Guidance Office".mandate = "Directing readers, catalog guidance, and diplomatic mediation"
#"Guidance Office" member of #"Central Library of Aftzaak" as "Division"
#"Restorations Office": "Dedicated to repairing damaged, weathered, and ancient manuscripts; works closely with Kohkwa assistants."
#"Restorations Office".mandate = "Physical preservation and restoration of fragile texts"
#"Restorations Office" member of #"Central Library of Aftzaak" as "Division"
#"General Affairs Office": "Directs overarching administrative policy for the Central Library."
#"General Affairs Office" member of #"Central Library of Aftzaak" as "Division"
#"Personnel Office": "Oversees recruitment, examinations, and first-year Kafna trainees."
#"Personnel Office" member of #"Central Library of Aftzaak" as "Division"
#"Judicial Office": "Adjudicates breaches of the Library Code and political neutrality."
#"Judicial Office" member of #"Central Library of Aftzaak" as "Division"
#"Archival Office": "Maintains deep stacks and restricted historical archives."
#"Archival Office" member of #"Central Library of Aftzaak" as "Division"
#"Cataloging Office": "Classifies incoming texts from every Autonomous Region."
#"Cataloging Office" member of #"Central Library of Aftzaak" as "Division"
#"Liaisons Office": "Coordinates regional branch libraries across all Autonomous Regions."
#"Liaisons Office" member of #"Central Library of Aftzaak" as "Division"
#"Treasury Office": "Manages Central Library finances and rare acquisitions."
#"Treasury Office" member of #"Central Library of Aftzaak" as "Division"
#"Facilities Office": "Maintains the vast buildings, aqueducts, and reading halls of Aftzaak."
#"Facilities Office" member of #"Central Library of Aftzaak" as "Division"
#"Juvenile Office": "Promotes literacy and children's literature across Atlatonan."
#"Juvenile Office" member of #"Central Library of Aftzaak" as "Division"

€"Unnamed Book Lent by Sedona": "A treasured adventure tale lent to young Theo Fumis by Sedona Bleu, sparking his dream to become a Kafna."
€"Unnamed Book Lent by Sedona".category = Book
€"The Library Code": "Foundational legal charter binding all Kafna to neutrality and preservation of books."
€"The Library Code".category = "Law / Code"
€"Kaachni": "Traditional woven shawl and vestment worn by Kafna, patterned according to their Office."
€"Kaachni".category = Vestment
€"Manalight": "Mana-powered illumination device used in reading halls and travels."
€"Manalight".category = "Mana Tool"

@"Theo Fumis": "Half-Haupi boy raised in the slums of Amun Village by his older sister; fiercely devoted to books and determined to become a Kafna."
@"Theo Fumis".status = Active
@"Theo Fumis".rank = "Village Boy"
@"Theo Fumis".heritage = ~"Haupi"
@"Theo Fumis".goal = "Become a Kafna of the Central Library"
@"Theo Fumis" located at %"Amun Village"
@"Sedona Bleu": "Enigmatic Kafna, Steward of the Protections Office and 12th Seat of the Sages ('The Enforcer'); visits Amun Village and changes Theo's life."
@"Sedona Bleu".status = Kafna
@"Sedona Bleu".rank = "Steward / 12th Seat of the Sages"
@"Sedona Bleu" member of #"Protections Office" as "Steward"
@"Sedona Bleu" located at %"Amun Village"
@"Sedona Bleu" owns €"Kaachni"
@"Sedona Bleu" mentors @"Theo Fumis"
@"Theo Fumis" owns €"Unnamed Book Lent by Sedona"
!"Sedona Visits Amun Village" @"Sedona Bleu" @"Theo Fumis" at %"Amun Village"

@"Emissary of Wormwood": "Infamous historical tyrant whose purge nearly wiped out the Haupi people."
@"Emissary of Wormwood".status = Historical
?"Genocide of the Haupi": "Why was the Emissary of Wormwood's purge allowed to happen, and what texts still record the truth?"

4: "Promise Beneath the Great Tree"
@"Sedona Bleu" located at %"Aftzaak"
@"Theo Fumis" located at %"Amun Local Library"

6: "Crossing the Afta River"
@"Theo Fumis" located at %"Afta River"
!"Journey Along the Afta River" @"Theo Fumis" at %"Afta River"

9: "Arrival in Aftzaak, the City of Books"
%"Central Library Precinct": "Walled monumental district at the heart of Aftzaak housing the Library halls, Examination Hall, and Kafna Dormitories."
%"Central Library Precinct".scale = "Precinct / Building"
%"Central Library Precinct" located in %"Aftzaak"
%"Central Library Building": "Colossal domed citadel holding a copy of every known text in Atlatonan."
%"Central Library Building".scale = "Precinct / Building"
%"Central Library Building" located in %"Central Library Precinct"
%"Examination Hall": "Grand hall where candidates from every Autonomous Region sit for the grueling Kafna Entrance Exam."
%"Examination Hall".scale = "Precinct / Building"
%"Examination Hall" located in %"Central Library Precinct"
%"Kafna Dormitories": "Residential quarters inside the Library Precinct housing first-year Kafna trainees."
%"Kafna Dormitories".scale = "Precinct / Building"
%"Kafna Dormitories" located in %"Central Library Precinct"
@"Theo Fumis" located at %"Aftzaak"

10: "The 86th Kafna Entrance Exam"
#"86th Class Kafna Trainees": "Incoming class of apprentice librarians training under the Personnel Office in Aftzaak."
#"86th Class Kafna Trainees" member of #"Personnel Office" as "Division"
@"Aya Guunjoh": "Brilliant Inland Rakta girl who earns top scores in the 86th Class; adores astronomy and aims for the Guidance Office."
@"Aya Guunjoh".status = Trainee
@"Aya Guunjoh".rank = "86th Class Top Scorer"
@"Aya Guunjoh".heritage = ~"Rakta"
@"Aya Guunjoh".goal = "Guidance Office"
@"Sophie Schwimm": "Quiet 86th Class trainee who is secretly a bestselling author writing under the pen name Cudot-Vorec Illeyad."
@"Sophie Schwimm".status = Trainee
@"Sophie Schwimm".rank = "86th Class Trainee"
ALIAS(@"Sophie Schwimm", "Cudot-Vorec Illeyad", ctx: "Pen Name")
@"Sumomo Kavishmaf": "Gentle, towering Hydiah boy and the only son among nine siblings; joins the 86th Class."
@"Sumomo Kavishmaf".status = Trainee
@"Sumomo Kavishmaf".rank = "86th Class Trainee"
@"Sumomo Kavishmaf".heritage = ~"Hydiah"
@"Medina Hahal'k": "Proud Hyron girl from the prestigious Hahal'k house, recognizable by her key-shaped earrings."
@"Medina Hahal'k".status = Trainee
@"Medina Hahal'k".rank = "86th Class Trainee"
@"Medina Hahal'k".heritage = ~"Hyron"
@"Alfareed": "Sharp-witted male 86th Class trainee nicknamed Alf."
@"Alfareed".status = Trainee
@"Alfareed".rank = "86th Class Trainee"
ALIAS(@"Alfareed", "Alf")
@"Dianasys": "Dedicated 86th Class trainee peer."
@"Dianasys".status = Trainee
@"Miho": "Earnest trainee peer who crosses paths with Theo during training."
@"Miho".status = Trainee
@"Theo Fumis" located at %"Examination Hall"
@"Aya Guunjoh" located at %"Examination Hall"
@"Sophie Schwimm" located at %"Examination Hall"
@"Sumomo Kavishmaf" located at %"Examination Hall"
@"Medina Hahal'k" located at %"Examination Hall"
!"86th Kafna Entrance Exam" @"Theo Fumis" @"Aya Guunjoh" @"Sophie Schwimm" @"Sumomo Kavishmaf" @"Medina Hahal'k" at %"Examination Hall"

15: "Inducted into the 86th Class"
@"Theo Fumis".status = Trainee
@"Theo Fumis".rank = "86th Class Kafna Trainee"
@"Theo Fumis" member of #"86th Class Kafna Trainees" as "Trainee"
@"Aya Guunjoh" member of #"86th Class Kafna Trainees" as "Trainee"
@"Sophie Schwimm" member of #"86th Class Kafna Trainees" as "Trainee"
@"Sumomo Kavishmaf" member of #"86th Class Kafna Trainees" as "Trainee"
@"Medina Hahal'k" member of #"86th Class Kafna Trainees" as "Trainee"
@"Alfareed" member of #"86th Class Kafna Trainees" as "Trainee"
@"Dianasys" member of #"86th Class Kafna Trainees" as "Trainee"
@"Theo Fumis" peer of @"Aya Guunjoh"
@"Theo Fumis" peer of @"Sophie Schwimm"
@"Theo Fumis" peer of @"Sumomo Kavishmaf"
@"Theo Fumis" peer of @"Medina Hahal'k"
@"Theo Fumis" located at %"Central Library Building"
@"Sedona Bleu" located at %"Central Library Building"
@"Aya Guunjoh" located at %"Central Library Building"
@"Sophie Schwimm" located at %"Kafna Dormitories"
@"Sumomo Kavishmaf" located at %"Kafna Dormitories"
@"Medina Hahal'k" located at %"Kafna Dormitories"
!"86th Class Orientation" @"Theo Fumis" @"Aya Guunjoh" @"Sedona Bleu" at %"Central Library Building"

24: "Apprenticeship Across the Twelve Offices"
@"Theo Fumis" located at %"Kafna Dormitories"
@"Theo Fumis" owns €"The Library Code"
?"Secret of Cudot-Vorec Illeyad": "Only a handful realize Sophie Schwimm is the famous author Cudot-Vorec Illeyad."

35: "Crisis in the City of Books"
@"Theo Fumis" located at %"Central Library Building"
!"Attack on Aftzaak" @"Theo Fumis" @"Sedona Bleu" @"Aya Guunjoh" @"Sophie Schwimm" at %"Central Library Building"

42: "Voices of Every Autonomous Region"
@"Theo Fumis" located at %"Aftzaak"
`;

/**
 * Generates crisp, lightweight parchment SVG data URLs for the two Magus of the Library maps
 * (no external assets required, renders sharply at any zoom on desktop & mobile).
 */
function encodeSvgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

const ATLATONAN_WORLD_MAP_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <radialGradient id="sea" cx="50%" cy="50%" r="72%">
      <stop offset="0%" stop-color="#dbeafe"/>
      <stop offset="100%" stop-color="#bfdbfe"/>
    </radialGradient>
    <linearGradient id="land" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f7eed7"/>
      <stop offset="50%" stop-color="#efe2be"/>
      <stop offset="100%" stop-color="#e5d3a7"/>
    </linearGradient>
    <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M 60 0 L 0 0 0 60" fill="none" stroke="#94a3b8" stroke-opacity="0.16" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="800" fill="url(#sea)"/>
  <rect width="1200" height="800" fill="url(#grid)"/>
  <!-- Continent of Atlatonan Landmass -->
  <path d="M 160 220 Q 250 95 455 85 Q 675 72 870 125 Q 1045 180 1075 340 Q 1095 510 960 650 Q 810 735 585 725 Q 350 720 190 615 Q 95 505 115 355 Z"
        fill="url(#land)" stroke="#8b6f47" stroke-width="4"/>
  <!-- Mountain Range Hints (Creyak north) -->
  <g stroke="#9b7c54" stroke-width="2" fill="none" opacity="0.55">
    <path d="M 410 175 L 435 140 L 460 175 M 465 170 L 495 130 L 525 170 M 540 165 L 568 128 L 598 165 M 620 175 L 645 142 L 672 175"/>
    <path d="M 220 350 L 240 322 L 260 350 M 262 365 L 284 335 L 306 365"/>
  </g>
  <!-- Lake Tata & Afta River -->
  <ellipse cx="645" cy="245" rx="44" ry="26" fill="#93c5fd" stroke="#3b82f6" stroke-width="2"/>
  <path d="M 620 266 Q 585 315 565 360 Q 545 395 495 415 Q 405 445 310 430 Q 210 420 128 455"
        fill="none" stroke="#3b82f6" stroke-width="5" stroke-linecap="round" opacity="0.8"/>
  <!-- Central Trade Roads radiating from Aftzaak -->
  <g stroke="#a16207" stroke-width="2" stroke-dasharray="7 6" opacity="0.45" fill="none">
    <path d="M 595 405 L 300 390"/>
    <path d="M 595 405 L 820 300"/>
    <path d="M 595 405 L 810 555"/>
    <path d="M 595 405 L 570 185"/>
    <path d="M 595 405 L 325 570"/>
  </g>
  <!-- Cartographic Border & Title Cartouche -->
  <rect x="20" y="20" width="1160" height="760" rx="14" fill="none" stroke="#785a32" stroke-width="2.5" opacity="0.65"/>
  <rect x="38" y="36" width="320" height="62" rx="10" fill="#fbf6e9" fill-opacity="0.9" stroke="#8b6f47" stroke-width="1.5"/>
  <text x="56" y="63" font-family="Georgia, serif" font-size="21" font-weight="700" fill="#452c14">Continent of Atlatonan</text>
  <text x="56" y="84" font-family="Georgia, serif" font-size="12" fill="#7c5c34">Autonomous Regions &amp; Neutral Capital Aftzaak</text>
  <!-- Compass Rose -->
  <g transform="translate(1110 95)" stroke="#785a32" fill="#785a32">
    <circle cx="0" cy="0" r="28" fill="#fbf6e9" fill-opacity="0.85" stroke-width="1.5"/>
    <polygon points="0,-24 5,-4 0,-8 -5,-4" fill="#b45309"/>
    <polygon points="0,24 5,4 0,8 -5,4" fill="#785a32" opacity="0.5"/>
    <polygon points="24,0 4,5 8,0 4,-5" fill="#785a32" opacity="0.5"/>
    <polygon points="-24,0 -4,5 -8,0 -4,-5" fill="#785a32" opacity="0.5"/>
    <text x="-5" y="-30" font-family="Georgia, serif" font-size="11" font-weight="700">N</text>
  </g>
</svg>
`);

const AFTZAAK_CITY_MAP_SVG = encodeSvgDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <radialGradient id="parchment" cx="50%" cy="50%" r="68%">
      <stop offset="0%" stop-color="#fcf8ed"/>
      <stop offset="100%" stop-color="#eadbbd"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#parchment)"/>
  <!-- Afta River along northern edge -->
  <path d="M 0 125 Q 320 95 620 135 Q 920 175 1200 115 L 1200 0 L 0 0 Z" fill="#bfdbfe" opacity="0.85"/>
  <path d="M 0 125 Q 320 95 620 135 Q 920 175 1200 115" fill="none" stroke="#3b82f6" stroke-width="4"/>
  <!-- Outer Circular City Walls of Aftzaak -->
  <circle cx="600" cy="455" r="295" fill="#f5ead1" stroke="#8b6f47" stroke-width="5"/>
  <circle cx="600" cy="455" r="275" fill="none" stroke="#a68960" stroke-width="1.5" stroke-dasharray="8 6"/>
  <!-- Grand Avenues -->
  <g stroke="#d6c29f" stroke-width="14">
    <line x1="600" y1="155" x2="600" y2="755"/>
    <line x1="300" y1="455" x2="900" y2="455"/>
    <line x1="395" y1="250" x2="805" y2="660"/>
    <line x1="805" y1="250" x2="395" y2="660"/>
  </g>
  <!-- Central Library Precinct Ring -->
  <circle cx="600" cy="455" r="158" fill="#ede0c2" stroke="#b45309" stroke-width="3.5"/>
  <!-- Central Library Dome Footprint -->
  <circle cx="600" cy="435" r="64" fill="#fef3c7" stroke="#92400e" stroke-width="3"/>
  <circle cx="600" cy="435" r="38" fill="none" stroke="#b45309" stroke-width="2" stroke-dasharray="4 4"/>
  <!-- Examination Hall & Dormitories Footprints -->
  <rect x="470" y="510" width="96" height="58" rx="8" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <rect x="646" y="498" width="96" height="62" rx="8" fill="#fef3c7" stroke="#92400e" stroke-width="2.5"/>
  <!-- City Gates -->
  <g fill="#785a32" font-family="Georgia, serif" font-size="13" font-weight="600">
    <text x="562" y="182">North River Gate</text>
    <text x="566" y="742">South Gate</text>
    <text x="200" y="460">West Hyron Gate</text>
    <text x="912" y="460">East Rakta Gate</text>
  </g>
  <!-- Cartouche -->
  <rect x="24" y="24" width="1152" height="752" rx="14" fill="none" stroke="#785a32" stroke-width="2.5" opacity="0.6"/>
  <rect x="42" y="42" width="335" height="62" rx="10" fill="#fbf6e9" fill-opacity="0.92" stroke="#8b6f47" stroke-width="1.5"/>
  <text x="60" y="69" font-family="Georgia, serif" font-size="21" font-weight="700" fill="#452c14">Aftzaak — City of Books</text>
  <text x="60" y="90" font-family="Georgia, serif" font-size="12" fill="#7c5c34">Central Library Precinct, Halls &amp; Trainees’ Quarters</text>
</svg>
`);

export function buildMagusOfTheLibraryMaps(storyId: string, entries: Entry[]): StoryMap[] {
  const findId = (name: string): string | null =>
    entries.find(
      (e) =>
        e.storyId === storyId &&
        e.deletedAt === null &&
        normalizeName(e.name) === normalizeName(name),
    )?.id ?? null;

  const worldMapId = createId('map');
  const cityMapId = createId('map');
  const now = Date.now();

  const worldPins: StoryMapPin[] = [];
  const addTerritory = (
    name: string,
    x: number,
    y: number,
    polygon: Array<{ x: number; y: number }>,
    colorOverride: string,
    note?: string,
  ) => {
    const entryId = findId(name);
    if (!entryId) return;
    worldPins.push({
      id: createId('pin'),
      entryId,
      kind: 'territory',
      x,
      y,
      polygon,
      colorOverride,
      fillOpacity: 0.22,
      borderStyle: 'solid',
      note,
    });
  };
  const addWorldPoint = (
    name: string,
    x: number,
    y: number,
    opts?: { colorOverride?: string; size?: 'sm' | 'md' | 'lg'; linkedMapId?: string | null; note?: string },
  ) => {
    const entryId = findId(name);
    if (!entryId) return;
    worldPins.push({
      id: createId('pin'),
      entryId,
      kind: 'point',
      x,
      y,
      size: opts?.size ?? 'md',
      colorOverride: opts?.colorOverride,
      linkedMapId: opts?.linkedMapId ?? null,
      note: opts?.note,
    });
  };

  // Autonomous Region Territories on Continent of Atlatonan
  addTerritory(
    'Hyron Autonomous Region',
    26,
    46,
    [
      { x: 13, y: 34 },
      { x: 37, y: 27 },
      { x: 42, y: 46 },
      { x: 36, y: 61 },
      { x: 16, y: 58 },
    ],
    '#059669',
    'Western autonomous region; home to Amun Village and the Hahal’k house.',
  );
  addTerritory(
    'Creyak Autonomous Region',
    51,
    22,
    [
      { x: 37, y: 14 },
      { x: 67, y: 13 },
      { x: 69, y: 31 },
      { x: 41, y: 31 },
    ],
    '#6366F1',
    'Northern highland territory.',
  );
  addTerritory(
    'Rakta Autonomous Region',
    76,
    38,
    [
      { x: 65, y: 24 },
      { x: 87, y: 27 },
      { x: 89, y: 51 },
      { x: 66, y: 48 },
    ],
    '#7C3AED',
    'Eastern scholarly clans; homeland of Aya Guunjoh.',
  );
  addTerritory(
    'Hydiah Autonomous Region',
    71,
    67,
    [
      { x: 56, y: 55 },
      { x: 85, y: 55 },
      { x: 80, y: 80 },
      { x: 54, y: 82 },
    ],
    '#D97706',
    'Southeastern region; homeland of Sumomo Kavishmaf.',
  );
  addTerritory(
    'Cauicha Autonomous Region',
    35,
    73,
    [
      { x: 20, y: 61 },
      { x: 48, y: 60 },
      { x: 50, y: 83 },
      { x: 24, y: 78 },
    ],
    '#0284C7',
    'Southwestern coastal region.',
  );

  // Key Pins on Atlatonan World Map
  addWorldPoint('Aftzaak', 50, 51, {
    size: 'lg',
    colorOverride: '#B45309',
    linkedMapId: cityMapId,
    note: 'Neutral City of Books — tap Open Map to explore the Central Library Precinct.',
  });
  addWorldPoint('Amun Village', 23, 47, {
    size: 'md',
    colorOverride: '#16A34A',
    note: 'Village of the Great Tree where Theo Fumis grew up.',
  });
  addWorldPoint('Amun Local Library', 28, 43, {
    size: 'sm',
    colorOverride: '#0D9488',
    note: 'Small regional library branch in Amun.',
  });
  addWorldPoint('Lake Tata', 54, 31, {
    size: 'sm',
    colorOverride: '#2563EB',
    note: 'Source of the Afta River.',
  });
  addWorldPoint('Afta River', 39, 52, {
    size: 'sm',
    colorOverride: '#0EA5E9',
    note: 'Waterway Theo travels along toward Aftzaak.',
  });

  // Detail Map: Aftzaak — City of Books
  const cityPins: StoryMapPin[] = [];
  const precinctId = findId('Central Library Precinct');
  if (precinctId) {
    cityPins.push({
      id: createId('pin'),
      entryId: precinctId,
      kind: 'territory',
      x: 50,
      y: 57,
      polygon: [
        { x: 37, y: 40 },
        { x: 63, y: 40 },
        { x: 66, y: 58 },
        { x: 61, y: 75 },
        { x: 39, y: 75 },
        { x: 34, y: 58 },
      ],
      colorOverride: '#B45309',
      fillOpacity: 0.16,
      borderStyle: 'dashed',
      note: 'Inner sanctuary of the Twelve Offices.',
    });
  }
  const addCityPoint = (name: string, x: number, y: number, colorOverride: string, note: string) => {
    const entryId = findId(name);
    if (!entryId) return;
    cityPins.push({
      id: createId('pin'),
      entryId,
      kind: 'point',
      x,
      y,
      size: 'lg',
      colorOverride,
      note,
    });
  };
  addCityPoint(
    'Central Library Building',
    50,
    54,
    '#B45309',
    'Grand domed library preserving a copy of every written text on Atlatonan.',
  );
  addCityPoint(
    'Examination Hall',
    43,
    67,
    '#E11D48',
    'Site of the 86th Kafna Entrance Exam.',
  );
  addCityPoint(
    'Kafna Dormitories',
    58,
    66,
    '#0D9488',
    'Quarters for the 86th Class trainees.',
  );

  return [
    {
      id: worldMapId,
      storyId,
      name: 'Continent of Atlatonan',
      description: 'Autonomous Regions surrounding the neutral City of Books, Aftzaak.',
      imageDataUrl: ATLATONAN_WORLD_MAP_SVG,
      imageWidth: 1200,
      imageHeight: 800,
      pins: worldPins,
      sort: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: cityMapId,
      storyId,
      name: 'Aftzaak — City of Books',
      description: 'Detail map of Aftzaak and the Central Library Precinct.',
      imageDataUrl: AFTZAAK_CITY_MAP_SVG,
      imageWidth: 1200,
      imageHeight: 800,
      pins: cityPins,
      sort: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];
}
