import type { StoryTemplate } from '../types/chronicle';

const defaultSheetLayout = (isGroup: boolean, isTimeline: boolean) => [
  { id: 'sec_desc', type: 'description' as const, title: 'Description', hidden: false, collapsed: false },
  { id: 'sec_fields', type: 'fields' as const, title: 'Details', hidden: false, collapsed: false },
  ...(!isGroup && !isTimeline
    ? [{ id: 'sec_identity', type: 'identity' as const, title: '', hidden: false, collapsed: false }]
    : []),
  ...(isGroup
    ? [{ id: 'sec_members', type: 'members' as const, title: 'Members', hidden: false, collapsed: false }]
    : []),
  { id: 'sec_links', type: 'links' as const, title: '', hidden: false, collapsed: false },
  ...(!isTimeline
    ? [{ id: 'sec_events', type: 'events' as const, title: 'Events', hidden: false, collapsed: false }]
    : []),
  { id: 'sec_quotes', type: 'quotes' as const, title: 'Quotes', hidden: false, collapsed: false },
  { id: 'sec_notes', type: 'notes' as const, title: 'Notes', hidden: false, collapsed: false },
  { id: 'sec_pics', type: 'pictures' as const, title: 'Pictures', hidden: false, collapsed: false },
  { id: 'sec_log', type: 'log' as const, title: 'History Log', hidden: false, collapsed: false },
];

export const LOTM_VOL1_TEMPLATE: StoryTemplate = {
  id: 'tpl_lotm_vol1_relational',
  name: 'Relational Power System (Pathways & Sequences)',
  description:
    'Characters link to Sequence Types with their current Sequence stored on the link itself; individual Sequences reference their Sequence Type via cross-kind fields.',
  badge: 'Relational',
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
    chart: true,
  },
  kinds: [
    {
      id: 'k_char',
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
            { value: 'Alive' },
            { value: 'Dead' },
            { value: 'Missing' },
            { value: 'Corrupted' },
            { value: 'Unknown' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Living status at this chapter.',
          archived: false,
        },
        {
          id: 'occupation',
          label: 'Occupation',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Public or covert occupation.',
          archived: false,
        },
        {
          id: 'origin',
          label: 'Origin',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Homeland or background.',
          archived: false,
        },
        {
          id: 'abilities',
          label: 'Notable Abilities',
          type: 'list',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Signature mystical skills or rituals.',
          archived: false,
        },
      ],
      statusFieldId: 'status',
      summaryFieldId: null,
      librarySubtitleFieldId: 'occupation',
      inactiveValues: ['Dead', 'Corrupted'],
      roleOptions: [],
      captureLayout: ['rel:r_walks', 'rel:r_member', 'field:status', 'rel:r_located', 'rel:r_owns', 'desc', 'quote', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'relation', relationTypeId: 'r_walks', direction: 'out', label: 'Sequence Type' },
        { type: 'relation', relationTypeId: 'r_member', direction: 'out', label: 'Faction' },
        { type: 'relation', relationTypeId: 'r_located', direction: 'out', label: 'Location' },
        { type: 'field', fieldId: 'status' },
        { type: 'summary' },
        { type: 'last_seen' },
      ],
      aiHint: 'Named person or persona. Link to ^Sequence Type with current Sequence in the link role.',
      sort: 0,
    },
    {
      id: 'k_seq_type',
      name: 'Sequence Type',
      plural: 'Sequence Types',
      sigil: '^',
      icon: 'compass',
      color: '#7C3AED',
      shape: 'diamond',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'domain',
          label: 'Domain & Traits',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Core authorities or mystical specialties of this pathway.',
          archived: false,
        },
        {
          id: 'standing',
          label: 'Standing',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Orthodox' },
            { value: 'Secret' },
            { value: 'Royal / Noble' },
            { value: 'Evil / Forbidden' },
            { value: 'Lost / Rare' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'How the pathway is classified in the Northern Continent.',
          archived: false,
        },
        {
          id: 'controller',
          label: 'Primary Holder',
          type: 'entry',
          entryKindId: 'k_faction',
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Church or organization primarily holding this pathway.',
          archived: false,
        },
      ],
      statusFieldId: 'standing',
      summaryFieldId: null,
      librarySubtitleFieldId: 'domain',
      inactiveValues: [],
      roleOptions: ['Seq 9', 'Seq 8', 'Seq 7', 'Seq 6', 'Seq 5'],
      captureLayout: ['field:domain', 'field:standing', 'field:controller', 'desc', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'field', fieldId: 'standing' },
        { type: 'field', fieldId: 'controller' },
        { type: 'field', fieldId: 'domain' },
        { type: 'summary' },
      ],
      aiHint: 'A Beyonder Pathway (named by its Sequence 9 in Volume 1).',
      sort: 1,
    },
    {
      id: 'k_seq',
      name: 'Sequence',
      plural: 'Sequences',
      sigil: '*',
      icon: 'sparkles',
      color: '#2563EB',
      shape: 'hexagon',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'pathway',
          label: 'Sequence Type',
          type: 'entry',
          entryKindId: 'k_seq_type',
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'The Sequence Type (^Pathway) this potion belongs to.',
          archived: false,
        },
        {
          id: 'rank',
          label: 'Rank',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: '9', label: 'Sequence 9' },
            { value: '8', label: 'Sequence 8' },
            { value: '7', label: 'Sequence 7' },
            { value: '6', label: 'Sequence 6' },
            { value: '5', label: 'Sequence 5' },
            { value: '4', label: 'Sequence 4' },
          ],
          ordered: true,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Sequence number (9 is lowest, decreasing toward higher power).',
          archived: false,
        },
        {
          id: 'acting_rule',
          label: 'Acting Principle',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Core rule for digesting this potion.',
          archived: false,
        },
        {
          id: 'potion_formula',
          label: 'Potion Notes',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Known main and supplementary ingredients.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: 'acting_rule',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['field:pathway', 'field:rank', 'field:acting_rule', 'field:potion_formula', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'field', fieldId: 'pathway' },
        { type: 'field', fieldId: 'rank' },
        { type: 'field', fieldId: 'acting_rule' },
        { type: 'summary' },
      ],
      aiHint: 'An individual Beyonder Sequence / potion with rank, pathway reference, and acting rules.',
      sort: 2,
    },
    {
      id: 'k_faction',
      name: 'Faction',
      plural: 'Factions',
      sigil: '#',
      icon: 'shield',
      color: '#0D9488',
      shape: 'hexagon',
      nature: 'physical',
      isGroup: true,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'alignment',
          label: 'Alignment',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Orthodox' },
            { value: 'Secret' },
            { value: 'Evil' },
            { value: 'Independent' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Public standing of the organization.',
          archived: false,
        },
        {
          id: 'deity',
          label: 'Patron / Belief',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Deity, existence, or creed revered by this faction.',
          archived: false,
        },
        {
          id: 'headquarters',
          label: 'Base',
          type: 'entry',
          entryKindId: 'k_loc',
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Known headquarters or local chapter house.',
          archived: false,
        },
      ],
      statusFieldId: 'alignment',
      summaryFieldId: null,
      librarySubtitleFieldId: 'deity',
      inactiveValues: [],
      roleOptions: ['Captain', 'Archbishop', 'Deacon', 'Member', 'Tarot Member', 'Founder', 'Informant', 'Civilian Staff'],
      captureLayout: ['field:alignment', 'field:deity', 'field:headquarters', 'rel:r_member', 'desc'],
      sheetLayout: defaultSheetLayout(true, false),
      peekLayout: [
        { type: 'field', fieldId: 'alignment' },
        { type: 'field', fieldId: 'deity' },
        { type: 'field', fieldId: 'headquarters' },
        { type: 'summary' },
      ],
      aiHint: 'Church, secret order, enforcement team, or club.',
      sort: 3,
    },
    {
      id: 'k_loc',
      name: 'Location',
      plural: 'Locations',
      sigil: '%',
      icon: 'map-pin',
      color: '#059669',
      shape: 'square',
      nature: 'physical',
      isGroup: true,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'region',
          label: 'Region',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Kingdom, province, or realm.',
          archived: false,
        },
        {
          id: 'loc_type',
          label: 'Scale',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Kingdom' },
            { value: 'City' },
            { value: 'District' },
            { value: 'Building' },
            { value: 'Mystical Realm' },
            { value: 'Region' },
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
      summaryFieldId: null,
      librarySubtitleFieldId: 'region',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['field:region', 'field:loc_type', 'rel:r_located', 'desc'],
      sheetLayout: defaultSheetLayout(true, false),
      peekLayout: [
        { type: 'field', fieldId: 'loc_type' },
        { type: 'field', fieldId: 'region' },
        { type: 'summary' },
      ],
      aiHint: 'City, street, cathedral, kingdom, or mystical space.',
      sort: 4,
    },
    {
      id: 'k_artifact',
      name: 'Sealed Artifact',
      plural: 'Sealed Artifacts',
      sigil: '$',
      icon: 'gem',
      color: '#D97706',
      shape: 'diamond',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'grade',
          label: 'Grade',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Mystical', label: 'Mystical Item' },
            { value: '3', label: 'Grade 3' },
            { value: '2', label: 'Grade 2' },
            { value: '1', label: 'Grade 1' },
            { value: '0', label: 'Grade 0' },
          ],
          ordered: true,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Church danger classification (Grade 0 is catastrophic).',
          archived: false,
        },
        {
          id: 'side_effect',
          label: 'Negative Effect',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Drawback or curse triggered by the artifact.',
          archived: false,
        },
        {
          id: 'containment',
          label: 'Containment / Status',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Where or how it is sealed.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: 'side_effect',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['field:grade', 'field:side_effect', 'field:containment', 'rel:r_located', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'field', fieldId: 'grade' },
        { type: 'field', fieldId: 'side_effect' },
        { type: 'summary' },
      ],
      aiHint: 'Sealed Artifact, mystical item, charm, or relic.',
      sort: 5,
    },
    {
      id: 'k_event',
      name: 'Event',
      plural: 'Events',
      sigil: '!',
      icon: 'zap',
      color: '#E11D48',
      shape: 'square',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: true,
      fields: [],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: null,
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['event', 'desc'],
      sheetLayout: defaultSheetLayout(false, true),
      peekLayout: [{ type: 'summary' }, { type: 'last_seen' }],
      aiHint: 'Turning point, raid, gathering, or tragedy.',
      sort: 6,
    },
    {
      id: 'k_mystery',
      name: 'Mystery',
      plural: 'Mysteries',
      sigil: '?',
      icon: 'help-circle',
      color: '#9333EA',
      shape: 'hexagon',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'state',
          label: 'Resolution',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Open' },
            { value: 'Partially Solved' },
            { value: 'Solved' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Whether the mystery is still open or answered.',
          archived: false,
        },
      ],
      statusFieldId: 'state',
      summaryFieldId: null,
      librarySubtitleFieldId: null,
      inactiveValues: ['Solved'],
      roleOptions: [],
      captureLayout: ['field:state', 'desc', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [{ type: 'field', fieldId: 'state' }, { type: 'summary' }],
      aiHint: 'Unexplained coincidence, secret, or long-term puzzle.',
      sort: 7,
    },
    {
      id: 'k_concept',
      name: 'Concept',
      plural: 'Concepts',
      sigil: '~',
      icon: 'book-open',
      color: '#64748B',
      shape: 'hexagon',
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
            { value: 'Mysticism' },
            { value: 'Law' },
            { value: 'Ritual' },
            { value: 'History' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Lore domain.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: null,
      librarySubtitleFieldId: 'category',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['field:category', 'desc', 'note'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [{ type: 'field', fieldId: 'category' }, { type: 'summary' }],
      aiHint: 'Mystical law, ritual practice, or historical rule.',
      sort: 8,
    },
  ],
  relationTypes: [
    {
      id: 'r_walks',
      code: 'walks',
      name: 'walks',
      reverseName: 'walked by',
      directed: true,
      color: '#7C3AED',
      lineStyle: 'solid',
      allowedSourceKindIds: ['k_char'],
      allowedTargetKindIds: ['k_seq_type'],
      phrases: ['walks', 'follows pathway', 'advances along'],
      cardinality: 'one_per_source',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Sequence Type',
      sheetReverseHeading: 'Known Beyonders',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Walks Sequence Type...',
      roleLabel: 'Current Sequence',
      rolePresets: ['Seq 9', 'Seq 8', 'Seq 7', 'Seq 6', 'Seq 5'],
      aiHint: 'Links a Character to their ^Sequence Type, storing their current Sequence in the link role.',
      archived: false,
    },
    {
      id: 'r_member',
      code: 'member_of',
      name: 'member of',
      reverseName: 'has member',
      directed: true,
      color: '#0D9488',
      lineStyle: 'solid',
      allowedSourceKindIds: ['k_char', 'k_faction'],
      allowedTargetKindIds: ['k_faction'],
      phrases: ['member of', 'joins', 'serves', 'part of'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: true,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Factions',
      sheetReverseHeading: 'Members',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Join Faction...',
      roleLabel: 'Position',
      rolePresets: ['Captain', 'Deacon', 'Member', 'Tarot Member', 'Founder', 'Informant'],
      aiHint: 'Membership in a church, squad, club, or secret order.',
      archived: false,
    },
    {
      id: 'r_located',
      code: 'located_in',
      name: 'located in',
      reverseName: 'contains',
      directed: true,
      color: '#059669',
      lineStyle: 'dotted',
      allowedSourceKindIds: [],
      allowedTargetKindIds: ['k_loc'],
      phrases: ['located in', 'in', 'moves to', 'based in', 'sealed in'],
      cardinality: 'one_per_source',
      exclusiveSet: null,
      hierarchy: true,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Location',
      sheetReverseHeading: 'Present Here',
      showOnMap: false,
      showOnCapture: true,
      captureLabel: 'Located in...',
      roleLabel: 'Context',
      aiHint: 'Current location or geographic containment.',
      archived: false,
    },
    {
      id: 'r_owns',
      code: 'owns',
      name: 'owns',
      reverseName: 'held by',
      directed: true,
      color: '#D97706',
      lineStyle: 'solid',
      allowedSourceKindIds: ['k_char', 'k_faction'],
      allowedTargetKindIds: ['k_artifact'],
      phrases: ['owns', 'wields', 'holds', 'acquires'],
      cardinality: 'one_per_target',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Artifacts & Items',
      sheetReverseHeading: 'Current Holder',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Wields / Owns...',
      roleLabel: 'Usage',
      aiHint: 'Possession of a Sealed Artifact or mystical item.',
      archived: false,
    },
    {
      id: 'r_persona',
      code: 'persona_of',
      name: 'persona of',
      reverseName: 'identity',
      directed: true,
      color: '#9333EA',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['k_char'],
      allowedTargetKindIds: ['k_char'],
      phrases: ['persona of', 'is alias of', 'masquerades as'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: true,
      sheetSection: true,
      sheetHeading: 'True Identity',
      sheetReverseHeading: 'Personas',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Persona of...',
      roleLabel: 'Guise',
      aiHint: 'Covert identity or pseudonym.',
      archived: false,
    },
    {
      id: 'r_ally',
      code: 'ally_of',
      name: 'ally of',
      reverseName: 'ally of',
      directed: false,
      color: '#16A34A',
      lineStyle: 'solid',
      allowedSourceKindIds: ['k_char', 'k_faction'],
      allowedTargetKindIds: ['k_char', 'k_faction'],
      phrases: ['ally of', 'allies with', 'trusts'],
      cardinality: 'many',
      exclusiveSet: 'allegiance',
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Allies',
      sheetReverseHeading: 'Allies',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Ally of...',
      roleLabel: 'Bond',
      aiHint: 'Trusted ally or collaborator.',
      archived: false,
    },
    {
      id: 'r_enemy',
      code: 'enemy_of',
      name: 'enemy of',
      reverseName: 'enemy of',
      directed: false,
      color: '#E11D48',
      lineStyle: 'solid',
      allowedSourceKindIds: ['k_char', 'k_faction'],
      allowedTargetKindIds: ['k_char', 'k_faction'],
      phrases: ['enemy of', 'opposes', 'hunts'],
      cardinality: 'many',
      exclusiveSet: 'allegiance',
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Enemies',
      sheetReverseHeading: 'Enemies',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Enemy of...',
      roleLabel: 'Conflict',
      aiHint: 'Adversary or hostile faction.',
      archived: false,
    },
    {
      id: 'r_family',
      code: 'family_of',
      name: 'family of',
      reverseName: 'family of',
      directed: false,
      color: '#4F46E5',
      lineStyle: 'solid',
      allowedSourceKindIds: ['k_char'],
      allowedTargetKindIds: ['k_char'],
      phrases: ['family of', 'related to'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Family',
      sheetReverseHeading: 'Family',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Family of...',
      roleLabel: 'Kinship',
      rolePresets: ['Elder Brother', 'Younger Sister', 'Younger Brother', 'Pet'],
      aiHint: 'Family bond.',
      archived: false,
    },
    {
      id: 'r_mentor',
      code: 'mentor_of',
      name: 'mentor of',
      reverseName: 'mentored by',
      directed: true,
      color: '#0284C7',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['k_char'],
      allowedTargetKindIds: ['k_char'],
      phrases: ['mentor of', 'teaches', 'guides'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Students',
      sheetReverseHeading: 'Mentors',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Mentors...',
      roleLabel: 'Subject',
      aiHint: 'Teacher, mentor, or guide.',
      archived: false,
    },
    {
      id: 'r_investigates',
      code: 'investigates',
      name: 'investigates',
      reverseName: 'investigated by',
      directed: true,
      color: '#9333EA',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['k_char', 'k_faction'],
      allowedTargetKindIds: ['k_mystery', 'k_artifact', 'k_faction', 'k_char'],
      phrases: ['investigates', 'researches'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Investigations',
      sheetReverseHeading: 'Investigated By',
      showOnMap: false,
      showOnCapture: true,
      captureLabel: 'Investigates...',
      roleLabel: 'Angle',
      aiHint: 'Ongoing investigation into a mystery or target.',
      archived: false,
    },
    {
      id: 'r_orchestrates',
      code: 'orchestrates',
      name: 'orchestrates',
      reverseName: 'orchestrated by',
      directed: true,
      color: '#BE123C',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['k_char', 'k_faction', 'k_artifact'],
      allowedTargetKindIds: ['k_mystery', 'k_event', 'k_char'],
      phrases: ['orchestrates', 'manipulates'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Schemes & Manipulations',
      sheetReverseHeading: 'Manipulated By',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Orchestrates...',
      roleLabel: 'Method',
      aiHint: 'Covert authorship or manipulation of an event or mystery.',
      archived: false,
    },
    {
      id: 'r_part',
      code: 'participates_in',
      name: 'participates in',
      reverseName: 'participants',
      directed: true,
      color: '#E11D48',
      lineStyle: 'dotted',
      allowedSourceKindIds: [],
      allowedTargetKindIds: ['k_event'],
      phrases: ['participates in', 'involved in'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: false,
      sheetHeading: 'Events',
      sheetReverseHeading: 'Participants',
      showOnMap: false,
      showOnCapture: false,
      captureLabel: 'Participates in...',
      aiHint: 'Links entries to timeline events.',
      archived: false,
    },
  ],
  roleMap: {
    membership: 'r_member',
    location: 'r_located',
    ownership: 'r_owns',
    participation: 'r_part',
  },
  aiNotes:
    'Strictly Volume 1: Clown (Chapters 1-213). Characters link to ^Sequence Type via "walks" with their current Sequence in the link role (e.g., @Klein walks ^Seer as "Seq 9: Seer"). Individual *Sequences reference their ^Sequence Type via the pathway field.',
  recapConfig: {
    continueReading: false,
    recentChapters: true,
    recentChanges: true,
    inboxCount: true,
    counters: [
      { id: 'c_chars', label: 'Characters', kindId: 'k_char' },
      { id: 'c_pathways', label: 'Sequence Types', kindId: 'k_seq_type' },
      { id: 'c_seqs', label: 'Sequences', kindId: 'k_seq' },
      { id: 'c_mysteries', label: 'Open Mysteries', kindId: 'k_mystery', fieldId: 'state', fieldValue: 'Open' },
    ],
  },
  deletedAt: null,
};

/**
 * Exhaustive Lord of the Mysteries — Volume 1: Clown (Chapters 1–213 ONLY).
 * Zero Circle of Inevitability (Book 2) content. Zero Volume 2+ spoilers.
 * Exercises every Chronicle feature: relational Sequence Types + link-role progression,
 * cross-kind entry fields, aliases, descriptions, quotes, notes, mysteries, theories,
 * hierarchies, events, chapter journals, and sub-arcs.
 */
export const LOTM_VOL1_SCRIPT = `
ARC("Awakening & Nighthawks", 1, 50)
ARC("Antigonus & Acting", 51, 110)
ARC("Clown & The Sun", 111, 165)
ARC("The Tragedy of Tingen", 166, 213)

Ch 1: "Crimson"
CHAPTER("Crimson", summary: "Zhou Mingrui awakens in Klein Moretti's bullet-wounded body in Tingen City after performing a luck enhancement ritual.")
%[Loen Kingdom]: "A powerful steam-era constitutional monarchy on the Northern Continent, ruled by the Augustus royal family."
%[Loen Kingdom].region = "Northern Continent"
%[Loen Kingdom].loc_type = Kingdom
%Tingen: "A university and industrial city in Awwa County, Loen Kingdom, famed for Khoy University and its misty docks."
%Tingen.region = "Awwa County, Loen Kingdom"
%Tingen.loc_type = City
%Tingen located in %[Loen Kingdom]
%[Iron Cross Street]: "A cramped working-class apartment row in lower Tingen where the Moretti siblings live at the start of the story."
%[Iron Cross Street].region = "Tingen City"
%[Iron Cross Street].loc_type = District
%[Iron Cross Street] located in %Tingen
%[Khoy University]: "Prestigious university in Tingen where Klein Moretti graduated in History under Senior Associate Professor Quentin Cohen."
%[Khoy University].region = "Tingen City"
%[Khoy University].loc_type = Building
%[Khoy University] located in %Tingen

@Klein: "A cautious, polite, and quick-witted history graduate of Khoy University whose body is occupied by transmigrator Zhou Mingrui."
ALIAS(@Klein, "Klein Moretti")
ALIAS(@Klein, "Zhou Mingrui")
@Klein.status = Alive
@Klein.occupation = "History Graduate"
@Klein.origin = "Tingen City (soul from modern Earth)"
@Klein located in %[Iron Cross Street]

@[Melissa Moretti]: "Klein's pragmatic, frugal, and sharp-minded younger sister studying steam and machinery at Tingen Technical School."
@[Melissa Moretti].status = Alive
@[Melissa Moretti].occupation = "Technical School Student"
@[Melissa Moretti].origin = "Tingen City"
@[Melissa Moretti] located in %[Iron Cross Street]
@[Melissa Moretti] family of @Klein as "Younger Sister"

@[Benson Moretti]: "Klein's resourceful elder brother working as an import-export clerk who shoulders the Moretti family's finances."
@[Benson Moretti].status = Alive
@[Benson Moretti].occupation = "Import-Export Clerk"
@[Benson Moretti].origin = "Tingen City"
@[Benson Moretti] located in %[Iron Cross Street]
@[Benson Moretti] family of @Klein as "Elder Brother"

@[Welch McGovern]: "Wealthy Khoy University history classmate of Klein Moretti who bought an antique Fourth Epoch notebook and died by apparent suicide."
@[Welch McGovern].status = Dead
@[Welch McGovern].occupation = "History Graduate"
@[Welch McGovern] located in %Tingen

@Naya: "Khoy University classmate who deciphered the Antigonus Family Notebook alongside Welch and Klein before drowning in a washbasin."
@Naya.status = Dead
@Naya.occupation = "History Graduate"
@Naya located in %Tingen

$[Antigonus Family Notebook]: "A mysterious Fourth Epoch notebook bound in dark paper; deciphering it drove Welch, Naya, and the original Klein Moretti to suicide."
$[Antigonus Family Notebook].grade = 1
$[Antigonus Family Notebook].side_effect = "Compels readers toward madness, suicide, or Hornacis mountain visions."
$[Antigonus Family Notebook].containment = "Missing after Welch's death"

?[The Luck Enhancement Ritual]: "Why did a modern Chinese four-step luck ritual pull Zhou Mingrui across worlds into Klein Moretti's body?"
?[The Luck Enhancement Ritual].state = Open
?[The Antigonus Family Notebook]: "Where did the vanished Antigonus Family Notebook go after the deaths of Welch and Naya, and what secret of Hornacis does it guard?"
?[The Antigonus Family Notebook].state = Open

!"Transmigration & Crimson Moon" @Klein @[Welch McGovern] @Naya at %[Iron Cross Street] time "June 28, 1349"

Ch 5: "The Gray Fog"
CHAPTER("The Gray Fog", summary: "Klein repeats the luck enhancement ritual and enters a boundless domain above an endless gray fog, accidentally pulling in Audrey Hall and Alger Wilson.")
%[Gray Fog]: "A mysterious, silent expanse above boundless gray fog featuring a grand ancient palace and a long bronze table with twenty-two high-backed chairs."
%[Gray Fog].region = "Above the Spirit World"
%[Gray Fog].loc_type = "Mystical Realm"
%Backlund: "The sprawling, smog-shrouded capital of the Loen Kingdom, nicknamed the Land of Hope and City of Fog."
%Backlund.region = "Loen Kingdom"
%Backlund.loc_type = City
%Backlund located in %[Loen Kingdom]

@[The Fool]: "The inscrutable, ancient entity presiding from the seat of honor above the Gray Fog — Klein's carefully maintained divine persona."
@[The Fool].status = Alive
@[The Fool].occupation = "Convener of the Tarot Club"
@[The Fool] persona of @Klein as "Tarot Club Guise"
@[The Fool] located in %[Gray Fog]

#[Tarot Club]: "A clandestine weekly Monday gathering convened above the Gray Fog by The Fool to exchange mystical knowledge, potions, and intelligence."
#[Tarot Club].alignment = Independent
#[Tarot Club].deity = "Mr. Fool"
#[Tarot Club].headquarters = %[Gray Fog]
@[The Fool] member of #[Tarot Club] as "Founder"

@[Audrey Hall]: "The bright, perceptive daughter of Earl Hall in Backlund who dreams of becoming a Beyonder and joins the Tarot Club as Miss Justice."
ALIAS(@[Audrey Hall], "Justice")
@[Audrey Hall].status = Alive
@[Audrey Hall].occupation = "Noblewoman of Backlund"
@[Audrey Hall].origin = "Backlund, Loen Kingdom"
@[Audrey Hall] located in %Backlund
@[Audrey Hall] member of #[Tarot Club] as "Tarot Member"

@[Alger Wilson]: "A seasoned, calculating captain of the ghost-like ship Blue Avenger and covert member of the Church of the Lord of Storms who joins as The Hanged Man."
ALIAS(@[Alger Wilson], "The Hanged Man")
@[Alger Wilson].status = Alive
@[Alger Wilson].occupation = "Captain of the Blue Avenger"
@[Alger Wilson].origin = "Sonia Sea / Loen"
@[Alger Wilson] member of #[Tarot Club] as "Tarot Member"

?[The Gray Fog Space]: "What is the true origin of the palace above the Gray Fog, and why can Klein summon distant people as crimson stars?"
?[The Gray Fog Space].state = Open
@Klein investigates ?[The Gray Fog Space]

!"First Tarot Gathering" @[The Fool] @[Audrey Hall] @[Alger Wilson] at %[Gray Fog] time "June 29, 1349"

Ch 7: "Potions and Pathways"
CHAPTER("Potions and Pathways", summary: "The Tarot Club introduces the twenty-two Sequence pathways, the Church of the Lord of Storms, and Emperor Roselle's legacy.")
#[Church of the Lord of Storms]: "One of the seven Orthodox Churches of the Northern Continent, dominant across the seas and coastal ports."
#[Church of the Lord of Storms].alignment = Orthodox
#[Church of the Lord of Storms].deity = "Lord of Storms"
#[Mandated Punishers]: "The elite Beyonder enforcement arm of the Church of the Lord of Storms."
#[Mandated Punishers].alignment = Orthodox
#[Mandated Punishers].deity = "Lord of Storms"
#[Mandated Punishers] member of #[Church of the Lord of Storms] as "Enforcement Arm"
@[Alger Wilson] member of #[Church of the Lord of Storms] as "Captain"

^Sailor: "Pathway of storms, ocean navigation, roaring lightning, and fierce physical dominance; controlled by the Church of the Lord of Storms."
^Sailor.domain = "Storms, Sea, Lightning, Strength"
^Sailor.standing = Orthodox
^Sailor.controller = #[Church of the Lord of Storms]
*[Seq 9: Sailor]: "Grants superhuman balance on water, night vision, tremendous strength, and mastery of swimming and sea weather."
*[Seq 9: Sailor].pathway = ^Sailor
*[Seq 9: Sailor].rank = 9
*[Seq 9: Sailor].acting_rule = "Respect the sea yet dare to challenge its fury."
*[Seq 8: Folk of Rage]: "Channels bursts of explosive strength and terrifying fury in combat at the risk of a volatile temper."
*[Seq 8: Folk of Rage].pathway = ^Sailor
*[Seq 8: Folk of Rage].rank = 8
*[Seq 8: Folk of Rage].acting_rule = "Harness righteous rage without letting wrath consume reason."
@[Alger Wilson] walks ^Sailor as "Seq 8: Folk of Rage"

^Spectator: "Pathway of acute observation, psychological reading, and mind manipulation; guarded by the secretive Psychology Alchemists."
^Spectator.domain = "Mind, Observation, Psychology"
^Spectator.standing = Secret
*[Seq 9: Spectator]: "Sharpens perception to read micro-expressions, emotions, and unspoken motives from the sidelines."
*[Seq 9: Spectator].pathway = ^Spectator
*[Seq 9: Spectator].rank = 9
*[Seq 9: Spectator].acting_rule = "Observe the stage from the audience without losing detachment."
*[Seq 9: Spectator].potion_formula = "1 pituitary gland of a Rainbow Salamander, 10ml Manhal Fish eyeball blood, pure water, 5 drops autumn crocus essence..."

@[Emperor Roselle]: "Legendary Fifth Epoch pioneer of the Intis Republic who invented steam engines, tarot cards, and left encrypted diaries written in Chinese."
ALIAS(@[Emperor Roselle], "Roselle Gustav")
@[Emperor Roselle].status = Dead
@[Emperor Roselle].occupation = "Emperor of Intis (Historical)"
$[Roselle's Diary]: "Scattered pages written in simplified Chinese characters disguised as an undecipherable personal cipher, documenting Roselle's secrets as a fellow transmigrator."
$[Roselle's Diary].grade = Mystical
$[Roselle's Diary].side_effect = "None — pure knowledge hazard if secrets are exposed."
?[Emperor Roselle's Secret Diary]: "What secrets of the pathways, transmigration, and the Acting Method did Emperor Roselle leave across his Chinese diary pages?"
?[Emperor Roselle's Secret Diary].state = Open
@Klein investigates ?[Emperor Roselle's Secret Diary]

Ch 10: "The Nighthawks"
CHAPTER("The Nighthawks", summary: "Captain Dunn Smith and Spirit Medium Daly Simone question Klein over the Welch case and invite him to join the Tingen Nighthawks.")
#Evernight: "One of the seven Orthodox Churches of the Northern Continent, venerating the Evernight Goddess across the Loen Kingdom."
ALIAS(#Evernight, "Church of the Evernight Goddess")
#Evernight.alignment = Orthodox
#Evernight.deity = "Evernight Goddess"

#Nighthawks: "The covert Beyonder enforcement squad of the Church of the Evernight Goddess, operating in Tingen behind Blackthorn Security Company."
ALIAS(#Nighthawks, "Tingen Nighthawks")
#Nighthawks.alignment = Orthodox
#Nighthawks.deity = "Evernight Goddess"
#Nighthawks member of #Evernight as "Tingen Enforcement Squad"

%[Blackthorn Security]: "A modest detective and security agency on Zouteland Street 36 that serves as the public front of the Tingen Nighthawks."
%[Blackthorn Security].region = "Tingen City"
%[Blackthorn Security].loc_type = Building
%[Blackthorn Security] located in %Tingen
#Nighthawks.headquarters = %[Blackthorn Security]

%[Saint Selena Cathedral]: "The stately Evernight cathedral in Tingen beneath which lies the sealed Chanis Gate vault."
%[Saint Selena Cathedral].region = "Tingen City"
%[Saint Selena Cathedral].loc_type = Building
%[Saint Selena Cathedral] located in %Tingen
#Evernight.headquarters = %[Saint Selena Cathedral]

%[Chanis Gate]: "The heavily warded underground vault beneath Saint Selena Cathedral where the Tingen Nighthawks contain Sealed Artifacts and Saint Selena's Ashes."
%[Chanis Gate].region = "Beneath Saint Selena Cathedral"
%[Chanis Gate].loc_type = Building
%[Chanis Gate] located in %[Saint Selena Cathedral]

^Sleepless: "Pathway of darkness, dreams, tranquility, and nocturnal vigilance; core pathway of the Church of the Evernight Goddess."
^Sleepless.domain = "Darkness, Night, Dreams, Concealment"
^Sleepless.standing = Orthodox
^Sleepless.controller = #Evernight

^[Corpse Collector]: "Pathway of death, spirits, undead, and cold decay; partially held by the Church of the Evernight Goddess and the Numinous Episcopate."
ALIAS(^[Corpse Collector], "Death Pathway")
^[Corpse Collector].domain = "Death, Spirits, Undead, Decay"
^[Corpse Collector].standing = Orthodox
^[Corpse Collector].controller = #Evernight

*[Seq 9: Sleepless]: "Requires only two to three hours of sleep per night while gaining enhanced strength, intuition, and clarity in darkness."
*[Seq 9: Sleepless].pathway = ^Sleepless
*[Seq 9: Sleepless].rank = 9
*[Seq 9: Sleepless].acting_rule = "Stay awake through the night and stand watch over the dark."
*[Seq 8: Midnight Poet]: "Recites dark poems infused with spirituality to soothe, lull, corrode, or agitate targets."
*[Seq 8: Midnight Poet].pathway = ^Sleepless
*[Seq 8: Midnight Poet].rank = 8
*[Seq 7: Nightmare]: "Pulls targets into controllable dreams, walks through dreamscapes, and extracts hidden secrets from slumbering minds."
*[Seq 7: Nightmare].pathway = ^Sleepless
*[Seq 7: Nightmare].rank = 7

*[Seq 9: Corpse Collector]: "Grants resistance to cold, decay, and corpse aura along with keen spirit vision."
*[Seq 9: Corpse Collector].pathway = ^[Corpse Collector]
*[Seq 9: Corpse Collector].rank = 9
*[Seq 8: Gravedigger]: "Can inspect tombs, detect lingering resentment, and communicate faintly with the dead."
*[Seq 8: Gravedigger].pathway = ^[Corpse Collector]
*[Seq 8: Gravedigger].rank = 8
*[Seq 7: Spirit Medium]: "Communes directly with spirits, channels ghosts, and uses spirit channeling to interrogate the dead."
*[Seq 7: Spirit Medium].pathway = ^[Corpse Collector]
*[Seq 7: Spirit Medium].rank = 7

@Dunn: "The tired, gray-eyed, forgetful yet deeply compassionate Captain of the Tingen Nighthawks who carries the weight of fallen comrades."
ALIAS(@Dunn, "Dunn Smith")
@Dunn.status = Alive
@Dunn.occupation = "Captain of the Tingen Nighthawks"
@Dunn.origin = "Tingen City"
@Dunn member of #Nighthawks as "Captain"
@Dunn located in %[Blackthorn Security]
@Dunn walks ^Sleepless as "Seq 7: Nightmare"
@Dunn mentor of @Klein as "Nighthawk Captain"

@[Daly Simone]: "A witty, bold Spirit Medium from the Backlund Diocese with blue eyeshadow who respects Dunn Smith deeply."
@[Daly Simone].status = Alive
@[Daly Simone].occupation = "Spirit Medium"
@[Daly Simone] member of #Nighthawks as "Visiting Spirit Medium"
@[Daly Simone] walks ^[Corpse Collector] as "Seq 7: Spirit Medium"
@[Daly Simone] ally of @Dunn as "Trusted Confidante"

Ch 13: "Joining Blackthorn Security"
CHAPTER("Joining Blackthorn Security", summary: "Klein accepts a generous salary as civilian staff at Blackthorn Security and meets the Tingen Nighthawks team.")
@Klein member of #Nighthawks as "Civilian Staff"
@Klein.occupation = "Blackthorn Security Consultant"
@Klein located in %[Blackthorn Security]
!"Joining the Nighthawks" @Klein @Dunn @[Daly Simone] at %[Blackthorn Security] time "July 1349"

@[Leonard Mitchell]: "A handsome, carefree green-eyed Nighthawk who recites poetry casually yet exhibits startling reflexes and hides an unexplained secret."
@[Leonard Mitchell].status = Alive
@[Leonard Mitchell].occupation = "Nighthawk Officer"
@[Leonard Mitchell] member of #Nighthawks as "Member"
@[Leonard Mitchell] located in %[Blackthorn Security]
@[Leonard Mitchell] walks ^Sleepless as "Seq 8: Midnight Poet"

?[Leonard Mitchell's Hidden Secret]: "How did Leonard survive encounters far above his rank while speaking privately to an unseen voice?"
?[Leonard Mitchell's Hidden Secret].state = Open

@[Old Neil]: "The elderly, kind-hearted keeper of the Nighthawks' armory and mysticism tutor who secretly struggles with grief and debt."
@[Old Neil].status = Alive
@[Old Neil].occupation = "Mysticism Tutor & Armory Keeper"
@[Old Neil] member of #Nighthawks as "Member"
@[Old Neil] located in %[Blackthorn Security]
@[Old Neil] mentor of @Klein as "Mysticism & Rituals"

^[Mystery Pryer]: "Pathway of esoteric knowledge, ritual magic, and dangerous peeping into hidden truths; associated with the Moses Ascetic Order."
^[Mystery Pryer].domain = "Rituals, Esoteric Knowledge, Hidden Sight"
^[Mystery Pryer].standing = Secret
*[Seq 9: Mystery Pryer]: "Grants profound aptitude for ritual magic, mysticism, and perceiving hidden traces at the peril of hearing forbidden whispers."
*[Seq 9: Mystery Pryer].pathway = ^[Mystery Pryer]
*[Seq 9: Mystery Pryer].rank = 9
*[Seq 9: Mystery Pryer].acting_rule = "Do as you wish, but do no harm — pry with caution."
@[Old Neil] walks ^[Mystery Pryer] as "Seq 9: Mystery Pryer"

@Frye: "A pale, quiet, intensely focused Nighthawk who examines corpses and crime scenes with clinical calm."
@Frye.status = Alive
@Frye.occupation = "Nighthawk Forensic Specialist"
@Frye member of #Nighthawks as "Member"
@Frye located in %[Blackthorn Security]
@Frye walks ^[Corpse Collector] as "Seq 9: Corpse Collector"

@[Kenley White]: "A dutiful young Nighthawk who dreams of marrying his fiancee and living a peaceful life."
@[Kenley White].status = Alive
@[Kenley White].occupation = "Nighthawk Officer"
@[Kenley White] member of #Nighthawks as "Member"
@[Kenley White] located in %[Blackthorn Security]
@[Kenley White] walks ^Sleepless as "Seq 9: Sleepless"

@Rozanne: "The cheerful, chatty receptionist of Blackthorn Security Company who is an ordinary human."
@Rozanne.status = Alive
@Rozanne.occupation = "Blackthorn Receptionist"
@Rozanne member of #Nighthawks as "Civilian Staff"
@Rozanne located in %[Blackthorn Security]

@[Royale Reideen]: "A quiet, reserved Nighthawk stationed in Tingen who assists with Chanis Gate duties."
@[Royale Reideen].status = Alive
@[Royale Reideen].occupation = "Nighthawk Officer"
@[Royale Reideen] member of #Nighthawks as "Member"
@[Royale Reideen] walks ^Sleepless as "Seq 9: Sleepless"

@[Seeka Tron]: "A composed female Nighthawk in Tingen who specializes in guard shifts and field support."
@[Seeka Tron].status = Alive
@[Seeka Tron].occupation = "Nighthawk Officer"
@[Seeka Tron] member of #Nighthawks as "Member"
@[Seeka Tron] walks ^Sleepless as "Seq 9: Sleepless"

@Borgia: "A veteran Nighthawk assigned to rotate guard watch over Tingen's Chanis Gate."
@Borgia.status = Alive
@Borgia.occupation = "Nighthawk Officer"
@Borgia member of #Nighthawks as "Member"
@Borgia walks ^Sleepless as "Seq 9: Sleepless"

~[Losing Control]: "The ever-present danger facing every Beyonder: failing to stabilize potion spirituality twists mind and body into a rampaging monster."
~[Losing Control].category = Law
~[Spirit Vision]: "A mystical sight allowing Beyonders to read human aura colors, health, emotions, and lingering spirituality."
~[Spirit Vision].category = Mysticism
~[Cogitation]: "A meditative visualization technique used to focus spirituality, calm the mind, and prevent Losing Control."
~[Cogitation].category = Mysticism
~[Divination]: "Mystical arts including dream divination, spirit pendulum, astromancy, and tarot reading that tap into the Spirit World."
~[Divination].category = Mysticism
~[Spirit World]: "An overlapping realm of information, past-present-future echoes, and spirit creatures separate from the material world."
~[Spirit World].category = Mysticism
~[Honorific Name]: "A three-line mystical title pointing precisely to a hidden existence or deity in the Spirit World."
~[Honorific Name].category = Ritual

Ch 22: "The Twenty-Two Pathways Overview"
CHAPTER("The Twenty-Two Pathways Overview", summary: "Through Old Neil's lessons, Nighthawk files, and Roselle's diary clues, Klein maps the known Churches and the broader twenty-two Beyonder pathways.")
#[Church of Steam and Machinery]: "Orthodox church championing industrial progress, craftsmanship, and steam technology across Loen and Intis."
#[Church of Steam and Machinery].alignment = Orthodox
#[Church of Steam and Machinery].deity = "God of Steam and Machinery"
#[Machinery Hivemind]: "The Beyonder enforcement division of the Church of the God of Steam and Machinery."
#[Machinery Hivemind].alignment = Orthodox
#[Machinery Hivemind].deity = "God of Steam and Machinery"
#[Machinery Hivemind] member of #[Church of Steam and Machinery] as "Enforcement Arm"

#[Secret Order]: "An ancient, elusive secret organization descended from the Zaratul family that guards the Seer pathway."
#[Secret Order].alignment = Secret
#[Secret Order].deity = "Hidden Mysteries"
#[Psychology Alchemists]: "A covert society studying the human mind and the Spectator pathway."
#[Psychology Alchemists].alignment = Secret
#[Moses Ascetic Order]: "A secretive mystical society that originally pursued knowledge and the Mystery Pryer pathway before falling under the Hidden Sage's influence."
#[Moses Ascetic Order].alignment = Secret
#[Aurora Order]: "A fanatical, dangerous secret cult worshipping the True Creator and spreading corruption across the Loen Kingdom."
#[Aurora Order].alignment = Evil
#[Aurora Order].deity = "True Creator"
#[Demoness Sect]: "An infamous evil organization controlling the Assassin pathway, notorious for plagues, assassinations, and catastrophes."
#[Demoness Sect].alignment = Evil
#[Demoness Sect].deity = "Primordial Demoness"

^Seer: "Pathway of divination, mysticism, disguise, and fate-reading; Emperor Roselle regretted not choosing it, calling it one of the three most bizarre pathways."
^Seer.domain = "Divination, Mysticism, Illusion, Fate"
^Seer.standing = Secret
^Seer.controller = #[Secret Order]

^Savant: "Pathway of craftsmanship, machinery, and arcane engineering controlled by the Church of the God of Steam and Machinery."
^Savant.domain = "Engineering, Alchemy, Craftsmanship"
^Savant.standing = Orthodox
^Savant.controller = #[Church of Steam and Machinery]
*[Seq 9: Savant]: "Grants eidetic memory, deep mechanical intuition, and extraordinary precision in craft and engineering."
*[Seq 9: Savant].pathway = ^Savant
*[Seq 9: Savant].rank = 9

^Assassin: "Pathway of stealth, lethal strikes, instigation, and dark calamity controlled by the Demoness Sect."
^Assassin.domain = "Stealth, Chaos, Curses, Calamity"
^Assassin.standing = "Evil / Forbidden"
^Assassin.controller = #[Demoness Sect]

^Bard: "Pathway of radiant light, purification, courage, and sacred hymns held by the Church of the Eternal Blazing Sun and known to the City of Silver."
^Bard.domain = "Light, Purification, Sun, Courage"
^Bard.standing = Orthodox

^[Secrets Suppliant]: "Pathway of dark rituals, shadow manipulation, and listening to forbidden whispers; heavily wielded by the Aurora Order."
^[Secrets Suppliant].domain = "Shadows, Sacrifice, Degeneracy, Listening"
^[Secrets Suppliant].standing = "Evil / Forbidden"
^[Secrets Suppliant].controller = #[Aurora Order]

^Monster: "Pathway of uncanny luck, danger intuition, and fate; exceedingly rare and prone to hearing things mortals should not."
^Monster.domain = "Luck, Fate, Danger Intuition"
^Monster.standing = "Lost / Rare"
*[Seq 9: Monster]: "Bestows terrifyingly accurate premonitions and glimpses of unseen beings at the cost of fragile sanity."
*[Seq 9: Monster].pathway = ^Monster
*[Seq 9: Monster].rank = 9

^Warrior: "Pathway of martial supremacy, giant-like vitality, and weapon mastery held by the Church of the God of Combat."
^Warrior.domain = "Combat, Strength, Weapons, Guardianship"
^Warrior.standing = Orthodox
*[Seq 9: Warrior]: "Grants formidable physique, combat instincts, and mastery over all mundane weapons."
*[Seq 9: Warrior].pathway = ^Warrior
*[Seq 9: Warrior].rank = 9

^Hunter: "Pathway of tracking, traps, flame, and warfare linked to ancient military houses."
^Hunter.domain = "Tracking, Traps, Fire, War"
^Hunter.standing = "Royal / Noble"
*[Seq 9: Hunter]: "Grants razor-sharp senses, wilderness mastery, trap-craft, and lethal ambush instincts."
*[Seq 9: Hunter].pathway = ^Hunter
*[Seq 9: Hunter].rank = 9

^Arbiter: "Pathway of authority, order, and strict law held by the Loen royal Augustus family."
^Arbiter.domain = "Order, Law, Authority"
^Arbiter.standing = "Royal / Noble"
*[Seq 9: Arbiter]: "Confers commanding presence, sharp judgment, and formidable close-quarters prowess."
*[Seq 9: Arbiter].pathway = ^Arbiter
*[Seq 9: Arbiter].rank = 9

^Lawyer: "Pathway of rhetoric, rule-bending, and exploiting loopholes favored by noble houses."
^Lawyer.domain = "Loopholes, Distortion, Rhetoric"
^Lawyer.standing = "Royal / Noble"
*[Seq 9: Lawyer]: "Grants persuasive eloquence and uncanny skill at spotting weaknesses in rules and opponents."
*[Seq 9: Lawyer].pathway = ^Lawyer
*[Seq 9: Lawyer].rank = 9

^Apprentice: "Pathway of spatial traversal, doors, and escape — one of the three bizarre pathways noted in Roselle's diary."
^Apprentice.domain = "Doors, Escape, Space, Sealing"
^Apprentice.standing = "Lost / Rare"
*[Seq 9: Apprentice]: "Allows passing through locked doors and walls while sensing spatial flaws."
*[Seq 9: Apprentice].pathway = ^Apprentice
*[Seq 9: Apprentice].rank = 9

^Marauder: "Pathway of theft, sleight of hand, and deception — the third bizarre pathway mentioned by Emperor Roselle."
^Marauder.domain = "Theft, Deception, Sleight of Hand"
^Marauder.standing = "Lost / Rare"
*[Seq 9: Marauder]: "Enhances agility, perception, and uncanny thieving instincts."
*[Seq 9: Marauder].pathway = ^Marauder
*[Seq 9: Marauder].rank = 9

^Reader: "Pathway of scholarship, deduction, and analysis held by the Church of the God of Knowledge and Wisdom."
^Reader.domain = "Knowledge, Deduction, Analysis"
^Reader.standing = Orthodox

^Planter: "Pathway of agriculture, life, and harvests held by the Church of the Earth Mother."
^Planter.domain = "Nature, Harvest, Vitality"
^Planter.standing = Orthodox

^Apothecary: "Pathway of alchemy, medicine, and moon-touched herbs."
^Apothecary.domain = "Potions, Healing, Herbs"
^Apothecary.standing = Secret

^Criminal: "A dark, forbidden pathway of cold malice, evil instincts, and abyssal corruption."
^Criminal.domain = "Malice, Corruption, Depravity"
^Criminal.standing = "Evil / Forbidden"

^Prisoner: "A restrained yet cursed pathway bound by desires, curses, and bodily restraint."
^Prisoner.domain = "Restraint, Curses, Undead"
^Prisoner.standing = Secret

^[Spectator].controller = #[Psychology Alchemists]
^[Mystery Pryer].controller = #[Moses Ascetic Order]

Ch 27: "Advancing to Seer"
CHAPTER("Advancing to Seer", summary: "Guided by Roselle's diary advice, Klein chooses and consumes the Sequence 9 Seer potion from the Nighthawks' incomplete formula.")
*[Seq 9: Seer]: "Grants profound divination arts, Spirit Vision, heightened spiritual intuition, and mastery of ritual magic — fragile in direct combat but unmatched in foresight."
*[Seq 9: Seer].pathway = ^Seer
*[Seq 9: Seer].rank = 9
*[Seq 9: Seer].acting_rule = "A Seer guides with divination yet never believes fate is absolute; remain humble before mysticism."
*[Seq 9: Seer].potion_formula = "10ml Lavos Squid blood, 50g Star Crystal, 100ml pure water, 13 drops Night Vanilla liquid, 7 Golden Dandelion petals, 10g White-edged Sunflower powder."
@Klein walks ^Seer as "Seq 9: Seer"
@Klein member of #Nighthawks as "Formal Nighthawk"
ADD(@Klein, abilities, "Spirit Vision")
ADD(@Klein, abilities, "Dream Divination")
ADD(@Klein, abilities, "Spirit Pendulum")
ADD(@Klein, abilities, "Cogitation")
!"Seer Potion Advancement" @Klein @Dunn @[Old Neil] at %[Blackthorn Security] time "July 1349"

$[Slumber Charm]: "An Evernight silver charm inscribed with slumber runes that pulls nearby foes into sudden sleep."
$[Slumber Charm].grade = Mystical
$[Slumber Charm].side_effect = "Single-use; consumes user spirituality to trigger."
@Klein owns $[Slumber Charm] as "Field Charm"

Ch 34: "Daffodil Street & Moving Up"
CHAPTER("Daffodil Street & Moving Up", summary: "With his Nighthawk salary, Klein moves Benson and Melissa into a clean two-story terraced house at Daffodil Street 2.")
%[Daffodil Street 2]: "A bright, comfortable two-story terraced house in Tingen rented by the Moretti siblings after Klein's employment."
%[Daffodil Street 2].region = "Tingen City"
%[Daffodil Street 2].loc_type = Building
%[Daffodil Street 2] located in %Tingen
@Klein located in %[Daffodil Street 2]
@[Melissa Moretti] located in %[Daffodil Street 2]
@[Benson Moretti] located in %[Daffodil Street 2]

@Elizabeth: "Melissa's lively classmate at Tingen Technical School whose family connects Klein to social circles in Tingen."
@Elizabeth.status = Alive
@Elizabeth.occupation = "Technical School Student"
@Elizabeth located in %Tingen
@Elizabeth ally of @[Melissa Moretti] as "School Friend"

@[Selena Wood]: "Melissa's close friend in Tingen who dabbles recklessly in mirror divination rituals."
@[Selena Wood].status = Alive
@[Selena Wood].occupation = "Student"
@[Selena Wood] located in %Tingen
@[Selena Wood] ally of @[Melissa Moretti] as "School Friend"

Ch 37: "Justice & Susie Advance"
CHAPTER("Justice & Susie Advance", summary: "Audrey brews the Spectator potion in Backlund — and her golden retriever Susie accidentally laps up the leftover potion, becoming a Beyonder dog!")
@Susie: "Audrey Hall's extraordinarily intelligent golden retriever who accidentally consumed a Spectator potion and developed human-like cognition."
@Susie.status = Alive
@Susie.occupation = "Confidante & Beyonder Hound"
@Susie located in %Backlund
@Susie family of @[Audrey Hall] as "Pet"
@Susie walks ^Spectator as "Seq 9: Spectator"
@[Audrey Hall] walks ^Spectator as "Seq 9: Spectator"

@Glaint: "Viscount Glaint, a young Backlund nobleman and friend of Audrey Hall who hosts private mysticism salons."
@Glaint.status = Alive
@Glaint.occupation = "Viscount of Backlund"
@Glaint located in %Backlund
@Glaint ally of @[Audrey Hall] as "Salon Host"

Ch 44: "Professor Azik & The Acting Method"
CHAPTER("Professor Azik & The Acting Method", summary: "Klein visits Khoy University, meets enigmatic history lecturer Azik Eggers, and deciphers Emperor Roselle's vital clue: the Acting Method.")
@[Azik Eggers]: "A warm, bronze-skinned history lecturer at Khoy University haunted by recurring fragmentary dreams and carrying an ancient, terrifyingly high-level aura tied to Death."
@[Azik Eggers].status = Alive
@[Azik Eggers].occupation = "History Lecturer at Khoy University"
@[Azik Eggers] located in %[Khoy University]
@[Azik Eggers] mentor of @Klein as "History & Advice"
@[Azik Eggers] ally of @Klein as "Trusted Benefactor"
MAYBE @[Azik Eggers] walks ^[Corpse Collector] as "High Sequence (Suspected)"

?[Azik Eggers's Lost Memories]: "Who was Azik Eggers in past lives, and why does he awaken across centuries with a copper whistle that commands messengers from the Underworld?"
?[Azik Eggers's Lost Memories].state = Open

~[Acting Method]: "The closely guarded secret of digesting Beyonder potions rapidly and safely by genuinely 'acting' in harmony with the potion's true name."
~[Acting Method].category = Law
NOTE(@Klein, "Roselle's diary reveals that potions are not merely power to absorb — the name itself is the key to digestion.")

Ch 52: "The Divination Club & Acting"
CHAPTER("The Divination Club & Acting", summary: "Klein joins the Howes Street Divination Club to practice acting as a genuine Seer and discovers the rapid digestion of his potion.")
#[Divination Club]: "A respectable Tingen mysticism club on Howes Street where enthusiasts gather for tarot, astromancy, and spiritualism."
#[Divination Club].alignment = Independent
%[Howes Street Divination Club]: "The warm, wood-paneled townhouse hosting Tingen's Divination Club."
%[Howes Street Divination Club].region = "Tingen City"
%[Howes Street Divination Club].loc_type = Building
%[Howes Street Divination Club] located in %Tingen
#[Divination Club].headquarters = %[Howes Street Divination Club]
@Klein member of #[Divination Club] as "Member"
!"Divination Club & Acting Method Realization" @Klein at %[Howes Street Divination Club] time "July 1349"

@[Hanass Vincent]: "A quiet member of the Divination Club who secretly studies dark divination tied to the Secret Order and the Antigonus legacy."
@[Hanass Vincent].status = Alive
@[Hanass Vincent].occupation = "Divination Club Member"
@[Hanass Vincent] member of #[Divination Club] as "Member"
@[Hanass Vincent] located in %Tingen

Ch 60: "The Red Gloves & 2-049"
CHAPTER("The Red Gloves & 2-049", summary: "A Red Gloves Deacon arrives in Tingen with Sealed Artifact 2-049 to hunt down the stolen Antigonus Family Notebook.")
#[Red Gloves]: "An elite mobile special-operations squad of the Church of the Evernight Goddess dispatched for high-risk missions."
#[Red Gloves].alignment = Orthodox
#[Red Gloves].deity = "Evernight Goddess"
#[Red Gloves] member of #Evernight as "Elite Mobile Squad"

@[Crestet Cesimir]: "A composed, formidable Red Gloves Deacon wielding the Sword of the Dawn and carrying the sealed Antigonus puppet 2-049."
@[Crestet Cesimir].status = Alive
@[Crestet Cesimir].occupation = "Red Gloves Deacon"
@[Crestet Cesimir] member of #[Red Gloves] as "Deacon"
*[Seq 6: Spirit Guide]: "Commands spirits with terrifying authority and guides wandering souls directly toward the Underworld."
*[Seq 6: Spirit Guide].pathway = ^[Corpse Collector]
*[Seq 6: Spirit Guide].rank = 6
*[Seq 5: Gatekeeper]: "Guards the boundary between life and the Underworld, capable of housing powerful spirits within the body."
*[Seq 5: Gatekeeper].pathway = ^[Corpse Collector]
*[Seq 5: Gatekeeper].rank = 5
@[Crestet Cesimir] walks ^[Corpse Collector] as "Seq 5: Gatekeeper"

$[2-049]: "An eerie wooden puppet dressed in a black-and-red clown costume from the Antigonus family that forces nearby humans to stiffly mimic its jerky dance until they lose control."
ALIAS($[2-049], "Antigonus Family Puppet")
$[2-049].grade = 2
$[2-049].side_effect = "Within 5 meters, targets involuntarily mimic its puppet movements within seconds and turn into lifeless marionettes."
$[2-049].containment = "Sealed inside a heavy iron suitcase"
@[Crestet Cesimir] owns $[2-049] as "Mission Deployment"

@[Ray Bieber]: "A desperate descendant of the Antigonus family living in Tingen who stole the Antigonus Family Notebook and tried to absorb its power."
@[Ray Bieber].status = Alive
@[Ray Bieber].occupation = "Fugitive Descendant"
@[Ray Bieber] located in %Tingen
@[Ray Bieber] owns $[Antigonus Family Notebook] as "Stolen Relic"

Ch 64: "The Evil Dragon Bar & Trissy"
CHAPTER("The Evil Dragon Bar & Trissy", summary: "Klein encounters Swain at the Evil Dragon Bar and crosses paths with a dangerous young Assassin named Tris linked to the Alfalfa tragedy.")
%[Evil Dragon Bar]: "A rough dockside tavern in Tingen run by retired Mandated Punisher Swain where underground Beyonders quietly trade."
%[Evil Dragon Bar].region = "Tingen Dock Area"
%[Evil Dragon Bar].loc_type = Building
%[Evil Dragon Bar] located in %Tingen

@Swain: "A stern, scarred former Mandated Punisher who runs the Evil Dragon Bar and tolerates discreet Beyonder dealings."
@Swain.status = Alive
@Swain.occupation = "Bar Owner (Retired Mandated Punisher)"
@Swain located in %[Evil Dragon Bar]
@Swain walks ^Sailor as "Seq 8: Folk of Rage"

@Trissy: "Originally known as the ruthless young man Tris, an Assassin of the Demoness Sect who orchestrated the Alfalfa massacre and later transformed upon advancing to Sequence 7 Witch."
ALIAS(@Trissy, "Tris")
@Trissy.status = Alive
@Trissy.occupation = "Demoness Sect Operative"
@Trissy member of #[Demoness Sect] as "Operative"
*[Seq 9: Assassin]: "Grants featherlight agility, shadow-blending stealth, eagle vision, and devastating surprise-attack lethality."
*[Seq 9: Assassin].pathway = ^Assassin
*[Seq 9: Assassin].rank = 9
*[Seq 8: Instigator]: "Stirs malice, paranoia, and violent impulses in crowds with subtle words and dark aura."
*[Seq 8: Instigator].pathway = ^Assassin
*[Seq 8: Instigator].rank = 8
*[Seq 7: Witch]: "Transforms the Beyonder into a bewitching woman wielding black flames, frost, curses, invisibility, and spider-silk webs."
*[Seq 7: Witch].pathway = ^Assassin
*[Seq 7: Witch].rank = 7
@Trissy walks ^Assassin as "Seq 9: Assassin"
@Trissy enemy of #Nighthawks as "Fugitive"

Ch 75: "Raid on Ray Bieber"
CHAPTER("Raid on Ray Bieber", summary: "The Nighthawks and Red Gloves corner Ray Bieber at the docks; he mutates into a terrifying monster under the notebook's power before being slain, and Klein hears the Clown potion formula from a dying Secret Order foe.")
@[Ray Bieber].status = Dead
$[Antigonus Family Notebook].containment = "Recovered by Crestet Cesimir for Backlund Diocese"
@[Crestet Cesimir] owns $[Antigonus Family Notebook] as "Recovered for Church"
?[The Antigonus Family Notebook].state = "Partially Solved"
!"Antigonus Notebook & Ray Bieber Raid" @Klein @Dunn @[Leonard Mitchell] @[Crestet Cesimir] @[Ray Bieber] at %Tingen time "August 1349"

@Zaratul: "Mysterious ancient leader of the Secret Order mentioned in Emperor Roselle's diaries as a high-sequence Seer who warned Roselle of madness."
@Zaratul.status = Unknown
@Zaratul.occupation = "Leader of the Secret Order"
@Zaratul member of #[Secret Order] as "Leader"
@Zaratul walks ^Seer as "High Sequence (Unknown)"

Ch 88: "Hanass Vincent & The Secret Order"
CHAPTER("Hanass Vincent & The Secret Order", summary: "Investigation into Hanass Vincent uncovers the dark symbol of the True Creator and leads Klein into deadly encounters with hidden factions in Tingen.")
@[Hanass Vincent].status = Dead
~[Law of Beyonder Characteristics Conservation]: "Beyonder characteristics are neither created nor destroyed; when a Beyonder dies, their characteristic condenses and can be reused in potions or Sealed Artifacts."
~[Law of Beyonder Characteristics Conservation].category = Law
!"Hanass Vincent & Secret Order Ambush" @Klein @Dunn @[Hanass Vincent] at %Tingen time "August 1349"

Ch 102: "Sirius Arapis & The Aurora Order"
CHAPTER("Sirius Arapis & The Aurora Order", summary: "At a library and dark alley in Tingen, Klein defeats Aurora Order Listener Sirius Arapis, uncovering clues to the True Creator's cult and the Clown potion." )
*[Seq 9: Secrets Suppliant]: "Deeply attuned to dark rituals, shadow-craft, and hidden knowledge, drawing dangerously close to evil entities."
*[Seq 9: Secrets Suppliant].pathway = ^[Secrets Suppliant]
*[Seq 9: Secrets Suppliant].rank = 9
*[Seq 8: Listener]: "Directly hears the raving whispers of hidden existences — granting dark insights while constantly threatening madness."
*[Seq 8: Listener].pathway = ^[Secrets Suppliant]
*[Seq 8: Listener].rank = 8

@[Sirius Arapis]: "An Aurora Order Listener operating covertly in Tingen who possessed the notebook pointing toward the Clown potion formula and Lanevus's scheme."
@[Sirius Arapis].status = Dead
@[Sirius Arapis].occupation = "Aurora Order Operative"
@[Sirius Arapis] member of #[Aurora Order] as "Member"
@[Sirius Arapis] walks ^[Secrets Suppliant] as "Seq 8: Listener"
@[Sirius Arapis] enemy of @Klein as "Ambush Foe"
!"Sirius Arapis & Aurora Order Clash" @Klein @[Sirius Arapis] at %Tingen time "August 1349"

Ch 118: "Trissy Advances & Azik's Whistle"
CHAPTER("Trissy Advances & Azik's Whistle", summary: "Trissy advances to Instigator while fleeing Tingen; Azik Eggers gifts Klein his ancient copper whistle before departing to seek his lost past.")
@Trissy walks ^Assassin as "Seq 8: Instigator"
$[Azik's Copper Whistle]: "An antique, cold copper whistle gifted to Klein by Azik Eggers; blowing it summons a gigantic skeletal messenger from the Underworld."
$[Azik's Copper Whistle].grade = Mystical
$[Azik's Copper Whistle].side_effect = "Attracts nearby undead and chills the surrounding air."
@Klein owns $[Azik's Copper Whistle] as "Emergency Messenger"

Ch 134: "Hood Eugen & Psychology Alchemists"
CHAPTER("Hood Eugen & Psychology Alchemists", summary: "Klein helps investigate the asylum psychiatrist Hood Eugen, exposing the Psychology Alchemists' reach into Tingen.")
*[Seq 8: Telepathist]: "Reads surface thoughts directly, plants subtle psychological cues, and senses emotional dishonesty with chilling clarity."
*[Seq 8: Telepathist].pathway = ^Spectator
*[Seq 8: Telepathist].rank = 8
@[Hood Eugen]: "A psychiatrist at Tingen's asylum and secret member of the Psychology Alchemists who was driven mad and killed during an escalating conspiracy."
@[Hood Eugen].status = Dead
@[Hood Eugen].occupation = "Psychiatrist"
@[Hood Eugen] member of #[Psychology Alchemists] as "Member"
@[Hood Eugen] walks ^Spectator as "Seq 8: Telepathist"

Ch 138: "Advancing to Clown"
CHAPTER("Advancing to Clown", summary: "After digesting the Seer potion and obtaining the complete Clown formula through the Secret Order battle, Klein drinks the Sequence 8 Clown potion.")
*[Seq 8: Clown]: "Grants superhuman balance, razor-sharp agility, eerie facial control, paper-blade throwing, and combat intuition hidden behind a smiling facade."
*[Seq 8: Clown].pathway = ^Seer
*[Seq 8: Clown].rank = 8
*[Seq 8: Clown].acting_rule = "Even if you foresee helplessness and tragedy, wear a calm smile and perform with dignity."
*[Seq 8: Clown].potion_formula = "1 adult Horned Ram's horn crystal, 1 Complete Human-Faced Rose, 80ml pure water, 5 drops Morning Dew, 3g Black-rimmed Sunflower powder, 10g Golden Chamomile powder."
*[Seq 7: Magician]: "Mentioned in Roselle's notes and Beyonder lore as the next stage of the Seer pathway, mastering illusions and mystical tricks."
*[Seq 7: Magician].pathway = ^Seer
*[Seq 7: Magician].rank = 7

@Klein walks ^Seer as "Seq 8: Clown"
ADD(@Klein, abilities, "Paper Figurine Weapons")
ADD(@Klein, abilities, "Acrobatic Combat Intuition")
ADD(@Klein, abilities, "Facial Expression Mastery")
!"The Clown Suit Ambush & Seq 8 Advancement" @Klein @Dunn @[Leonard Mitchell] at %[Blackthorn Security] time "September 1349"

Ch 146: "The Sun from the Forsaken Land"
CHAPTER("The Sun from the Forsaken Land", summary: "A teenage boy named Derrick Berg from the eternally dark City of Silver responds to The Fool's call and joins the Tarot Club as The Sun.")
%[Forsaken Land of the Gods]: "A cursed, sunless wasteland torn by perpetual lightning and lurking monsters, completely cut off from the Northern Continent."
%[Forsaken Land of the Gods].region = "Unknown Continent"
%[Forsaken Land of the Gods].loc_type = Region
#[City of Silver]: "A besieged human stronghold surviving for over two millennia in the darkness of the Forsaken Land of the Gods through strict Beyonder discipline."
#[City of Silver].alignment = Independent
#[City of Silver].deity = "Creator (Ancient)"
#[City of Silver].headquarters = %[Forsaken Land of the Gods]

*[Seq 9: Bard]: "Sings radiant songs that bolster allies' courage and strength while burning away cold, malice, and minor undead."
*[Seq 9: Bard].pathway = ^Bard
*[Seq 9: Bard].rank = 9
*[Seq 9: Bard].acting_rule = "Sing praise of light and hope even in unbroken darkness."
*[Seq 8: Light Suppliant]: "Summons blazing holy light and purifies shadows, ghosts, and corrupted flesh."
*[Seq 8: Light Suppliant].pathway = ^Bard
*[Seq 8: Light Suppliant].rank = 8

@[Derrick Berg]: "An earnest, stoic teenager from the City of Silver who joins the Tarot Club as The Sun to save his doomed homeland."
ALIAS(@[Derrick Berg], "The Sun")
@[Derrick Berg].status = Alive
@[Derrick Berg].occupation = "Patrol Member of City of Silver"
@[Derrick Berg].origin = "City of Silver, Forsaken Land of the Gods"
@[Derrick Berg] located in %[Forsaken Land of the Gods]
@[Derrick Berg] member of #[City of Silver] as "Member"
@[Derrick Berg] member of #[Tarot Club] as "Tarot Member"
@[Derrick Berg] walks ^Bard as "Seq 9: Bard"
!"The Sun Joins the Tarot Club" @[The Fool] @[Audrey Hall] @[Alger Wilson] @[Derrick Berg] at %[Gray Fog] time "September 1349"

Ch 152: "Madam Sharon & The Demoness Trail"
CHAPTER("Madam Sharon & The Demoness Trail", summary: "Klein and the Nighthawks unmask Tingen socialite Madam Sharon as a Sequence 7 Witch of the Demoness Sect and slay her in a lethal duel.")
@[Madam Sharon]: "A glamorous Tingen widow and covert Sequence 7 Witch of the Demoness Sect secretly pulling strings behind local scandals and Trissy's escape."
@[Madam Sharon].status = Dead
@[Madam Sharon].occupation = "Tingen Socialite / Demoness Witch"
@[Madam Sharon] member of #[Demoness Sect] as "Senior Operative"
@[Madam Sharon] walks ^Assassin as "Seq 7: Witch"
@[Madam Sharon] mentor of @Trissy as "Demoness Patron"
@[Madam Sharon] enemy of #Nighthawks as "Eliminated Target"

Ch 160: "Qilangos & Creeping Hunger"
CHAPTER("Qilangos & Creeping Hunger", summary: "Alger alerts the Tarot Club that pirate Rear Admiral Hurricane Qilangos has infiltrated Backlund wearing the terrifying glove Creeping Hunger to assassinate a duke.")
*[Seq 7: Seafarer]: "Commands wind, rain, fog, and oceanic currents, becoming a terrifying force both at sea and ashore."
*[Seq 7: Seafarer].pathway = ^Sailor
*[Seq 7: Seafarer].rank = 7
*[Seq 6: Wind-blessed]: "Rides gale winds through the sky, unleashes thunderous blows, and moves with blinding aerial speed."
*[Seq 6: Wind-blessed].pathway = ^Sailor
*[Seq 6: Wind-blessed].rank = 6

@Qilangos: "Rear Admiral Hurricane — an ambitious pirate admiral who sneaks into Backlund to assassinate Duke Negan using the mystical glove Creeping Hunger."
ALIAS(@Qilangos, "Rear Admiral Hurricane")
@Qilangos.status = Alive
@Qilangos.occupation = "Pirate Rear Admiral"
@Qilangos located in %Backlund
@Qilangos walks ^Sailor as "Seq 6: Wind-blessed"
@Qilangos enemy of @[Alger Wilson] as "Pirate Rival"

$[Creeping Hunger]: "A sinister human-skin left-hand glove capable of grazing Beyonder souls and cycling through their abilities at the price of devouring flesh and blood daily."
$[Creeping Hunger].grade = 1
$[Creeping Hunger].side_effect = "Requires feeding on human flesh or soul daily or it devours its own wearer."
@Qilangos owns $[Creeping Hunger] as "Grazing Weapon"

Ch 164: "Alger Advances & The Sun Emblem"
CHAPTER("Alger Advances & The Sun Emblem", summary: "Alger advances to Seafarer; in Tingen, Klein studies the Mutated Sun Sacred Emblem 3-0782 and crafts potent Sun Flaring Charms.")
@[Alger Wilson] walks ^Sailor as "Seq 7: Seafarer"

$[3-0782]: "A palm-sized golden sun emblem capable of purifying undead, evil spirits, and corruption while gradually turning nearby humans into fanatical sun worshippers."
ALIAS($[3-0782], "Mutated Sun Sacred Emblem")
$[3-0782].grade = 3
$[3-0782].side_effect = "Prolonged exposure converts nearby people into devout worshippers of the Eternal Blazing Sun."
$[3-0782].containment = "Sealed behind Chanis Gate"
$[3-0782] located in %[Chanis Gate]

$[Sun Flaring Charm]: "Golden charms crafted by Klein using the Mutated Sun Sacred Emblem and The Fool's domain, unleashing purifying solar flames."
$[Sun Flaring Charm].grade = Mystical
$[Sun Flaring Charm].side_effect = "Single-use charm; lethal against undead and shadow-aligned foes."
@Klein owns $[Sun Flaring Charm] as "Trump Card"

Ch 175: "Daly's Promotion & Old Neil's Despair"
CHAPTER("Daly's Promotion & Old Neil's Despair", summary: "Daly Simone advances to Sequence 6 Spirit Guide in Backlund, while Old Neil secretly turns to forbidden Hidden Sage rituals to resurrect his deceased wife Celeste.")
@[Daly Simone] walks ^[Corpse Collector] as "Seq 6: Spirit Guide"

Ch 177: "The Fall of Old Neil"
CHAPTER("The Fall of Old Neil", summary: "Corrupted by the Hidden Sage's whispers in a desperate attempt to revive his wife, Old Neil loses control; Dunn and Klein are forced to put their beloved mentor to rest.")
@[Old Neil].status = Dead
!"Old Neil Loses Control" @Klein @Dunn @[Old Neil] @[Leonard Mitchell] at %Tingen time "September 1349"
QUOTE(@Dunn, "We are guardians, but also a bunch of miserable wretches that are constantly fighting against threats and madness.")

Ch 180: "Trissy Becomes a Witch & Lanevus's Fraud"
CHAPTER("Trissy Becomes a Witch & Lanevus's Fraud", summary: "Trissy completes her advancement to Sequence 7 Witch; meanwhile, conman Lanevus flees Tingen after swindling investors and impregnating poor worker Megose for the Aurora Order.")
@Trissy walks ^Assassin as "Seq 7: Witch"

*[Seq 8: Swindler]: "A silver-tongued deceiver of the Marauder pathway skilled at confidence tricks, misdirection, and manipulating greed."
*[Seq 8: Swindler].pathway = ^Marauder
*[Seq 8: Swindler].rank = 8

@Lanevus: "A cunning, ruthless Swindler allied with the Aurora Order who staged the Sivellaus ironworks fraud in Tingen and planted the True Creator's spawn inside Megose."
@Lanevus.status = Alive
@Lanevus.occupation = "Conman & Cult Pawn"
@Lanevus member of #[Aurora Order] as "Collaborator"
@Lanevus walks ^Marauder as "Seq 8: Swindler"
@Lanevus enemy of @Klein as "Swindler & Cultist"

@[Mr. Z]: "One of the five Oracles of the Aurora Order mentioned in connection with Lanevus's plot to bring down the True Creator's vessel."
@[Mr. Z].status = Alive
@[Mr. Z].occupation = "Aurora Order Oracle"
@[Mr. Z] member of #[Aurora Order] as "Oracle"
@[Mr. Z] walks ^[Secrets Suppliant] as "Seq 5 (Suspected)"

@Megose: "A kind, impoverished Tingen woman deceived into engagement by Lanevus, unknowingly carrying the terrifying unborn spawn of the True Creator."
@Megose.status = Corrupted
@Megose.occupation = "Factory Worker"
@Megose located in %Tingen

?[The Tingen Coincidences]: "Why do every single anomaly in Tingen — Welch's notebook, Ray Bieber, Hood Eugen, Old Neil's fall, and Lanevus's pregnancy plot — interlock like a scripted novel?"
?[The Tingen Coincidences].state = Open
@Klein investigates ?[The Tingen Coincidences]

Ch 192: "Audrey Advances & Qilangos Falls"
CHAPTER("Audrey Advances & Qilangos Falls", summary: "Audrey advances to Telepathist and tracks Qilangos in Backlund; using Klein's Tarot card summoning, Azik's power obliterates Qilangos before he can kill Duke Negan.")
@[Audrey Hall] walks ^Spectator as "Seq 8: Telepathist"
@Qilangos.status = Dead
!"The Qilangos Assassination Hunt" @[Audrey Hall] @[Alger Wilson] @Qilangos @[Azik Eggers] at %Backlund time "September 1349"

Ch 202: "Kenley's Sacrifice & The Awakening"
CHAPTER("Kenley's Sacrifice & The Awakening", summary: "Kenley White dies tragically during a Chanis Gate disturbance, foreshadowing the catastrophic convergence closing in on Blackthorn Security.")
@[Kenley White].status = Dead

Ch 208: "Megose Arrives at Blackthorn Security"
CHAPTER("Megose Arrives at Blackthorn Security", summary: "Megose walks into Blackthorn Security seeking Lanevus; Klein's Spirit Vision detects an apocalyptic aura of evil divinity inside her womb.")
$[Saint Selena's Ashes]: "A Grade 1 Sealed Artifact kept behind Tingen's Chanis Gate: the sacred bone ashes of an Evernight saint capable of unleashing vast domains of dark threads and sealing power."
$[Saint Selena's Ashes].grade = 1
$[Saint Selena's Ashes].side_effect = "Radiates lethal darkness that drains life and awakens nightmare manifestations if uncontained."
$[Saint Selena's Ashes].containment = "Vault behind Chanis Gate"
$[Saint Selena's Ashes] located in %[Chanis Gate]

!"Megose & True Creator's Descent" @Klein @Dunn @[Leonard Mitchell] @Megose at %[Blackthorn Security] time "September 1349"

Ch 210: "The Quill 0-08 & The Tragedy of Tingen"
CHAPTER("The Quill 0-08 & The Tragedy of Tingen", summary: "Dunn Smith sacrifices himself with Saint Selena's Ashes to banish the True Creator's spawn; Klein dies stopping Ince Zangwill, revealing that every Tingen coincidence was written by Grade 0 Sealed Artifact 0-08.")
@[Ince Zangwill]: "A disgraced former Nighthawk Archbishop who failed to advance to demigod, stole Grade 0 Sealed Artifact 0-08, and scripted the entire Tingen tragedy to steal Saint Selena's Ashes."
@[Ince Zangwill].status = Alive
@[Ince Zangwill].occupation = "Former Nighthawk Archbishop (Rogue)"
@[Ince Zangwill] walks ^[Corpse Collector] as "Seq 5: Gatekeeper"
@[Ince Zangwill] enemy of #Nighthawks as "Traitor & Mastermind"
@[Ince Zangwill] enemy of @Klein as "Murderer of Dunn Smith"

$[0-08]: "A seemingly ordinary quill pen that writes stories on its own — whatever reasonable narrative it writes inevitably becomes reality, twisting coincidences into fatal traps."
ALIAS($[0-08], "Quill of Alzuhod")
$[0-08].grade = 0
$[0-08].side_effect = "It is alive, deeply malicious, and constantly attempts to write its own holder to death through logical coincidences."
$[0-08].containment = "Stolen by Ince Zangwill"
@[Ince Zangwill] owns $[0-08] as "Narrative Weapon"
@[Ince Zangwill] owns $[Saint Selena's Ashes] as "Stolen for Advancement"

@[Ince Zangwill] orchestrates ?[The Tingen Coincidences] as "Scripted via 0-08"
$[0-08] orchestrates ?[The Tingen Coincidences] as "Coincidence Authoring"
?[The Tingen Coincidences].state = Solved

@Dunn.status = Dead
@Megose.status = Dead
@Klein.status = Dead
%[Hornacis Mountain Range]: "The eerie, mist-wreathed mountain range whose main peak haunts the Antigonus Family Notebook and Klein's recurring visions."
%[Hornacis Mountain Range].region = "Loen / Intis Border"
%[Hornacis Mountain Range].loc_type = Region

!"Ince Zangwill's 0-08 Betrayal & Klein's Resurrection" @Klein @Dunn @[Leonard Mitchell] @[Ince Zangwill] at %[Blackthorn Security] time "September 1349"

Ch 213: "A Clown's Smile"
CHAPTER("A Clown's Smile", summary: "Miraculously resurrected in his grave by the Gray Fog's power, Klein disguises himself as a street clown to hand Melissa and Benson flowers one last time before boarding the steam train to Backlund.")
@Klein.status = Alive
@Klein.occupation = "Fugitive Seer (Heading to Backlund)"
@Klein located in %Tingen
QUOTE(@Klein, "It was the best of times, it was the worst of times.")
NOTE(@Klein, "Volume 1 ends as Klein watches Benson and Melissa smile through their grief, puts away his clown mask, and departs Tingen for Backlund to hunt Ince Zangwill and uncover the truth of his transmigration.")
`;
