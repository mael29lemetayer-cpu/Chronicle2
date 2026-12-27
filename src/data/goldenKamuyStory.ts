/**
 * "Golden Kamuy" (ゴールデンカムイ) — Complete 314-Chapter Showcase Story.
 * Exercises every Chronicle capability:
 * - 8 Kinds (Character, Faction, Location, Skin & Artifact, Ainu Lore & Cuisine,
 *   Peoples & Wildlife, Mystery & Theory, Major Event) with ordered ladders,
 *   entry references, list fields, custom capture/sheet/peek layouts
 * - 14 Typed Relations (membership, location hierarchy, live Atlas journeys,
 *   identity merge `@Noppera-bou is @Wilk`, alliances, rivalries, skins, lore)
 * - 12 Story Arcs across Chapters 1–314 with chapter journals, quotes, aliases,
 *   suspected (`maybe`) theories that evolve over time, and character deaths
 * - 3 Linked Atlas Maps (Hokkaido & Karafuto, Abashiri Prison, Goryokaku Star Fort)
 *   with territories, hatch/dot fills, sub-map drilldowns, and live journeys
 * - Portraits (high-res generated Meiji-era editorial portraits + custom SVG emblems
 *   + chapter-stamped portrait evolution), Folio Boards, Capture Presets,
 *   Saved Console Queries, and Triage Inbox Notes.
 */
import type {
  CapturePreset,
  Entry,
  FolioBoard,
  FolioFolder,
  Kind,
  LogOp,
  MediaItem,
  NoteItem,
  RelationType,
  SavedConsoleQuery,
  StoryMap,
  StoryMapPin,
  StoryTemplate,
} from '../types/chronicle';
import { createId, extractNoteMentions, normalizeName } from '../engine/normalize';
import { defaultSheetLayout } from '../templates/builtinTemplates';
import { DEFAULT_SCHEMA_QUERY } from '../utils/folioEngine';

export const GOLDEN_KAMUY_SEED_ORIGIN = 'Golden Kamuy (Hokkaido Gold Hunt)';

export const GK_ASSETS = {
  mapHokkaido: '/src/assets/images/gk_map_hokkaido_1798200593362.jpg',
  mapAbashiri: '/src/assets/images/gk_map_abashiri_1798200594244.jpg',
  portraitSugimoto: '/src/assets/images/gk_portrait_sugimoto_1798200596393.jpg',
  portraitAsirpa: '/src/assets/images/gk_portrait_asirpa_1798200596976.jpg',
  portraitTsurumi: '/src/assets/images/gk_portrait_tsurumi_1798200595655.jpg',
  portraitHijikata: '/src/assets/images/gk_portrait_hijikata_1798200598221.jpg',
} as const;

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Generates an editorial Meiji woodblock-style monogram portrait card (3:4)
 * for secondary cast members so every major character in Golden Kamuy has crisp art.
 */
function buildEditorialPortraitSvg(params: {
  monogram: string;
  epithet: string;
  bgTop: string;
  bgBottom: string;
  accent: string;
  motif: 'rifle' | 'key' | 'paw' | 'blade' | 'compass' | 'star' | 'fox' | 'anchor';
}): string {
  const { monogram, epithet, bgTop, bgBottom, accent, motif } = params;
  const motifPath =
    motif === 'rifle'
      ? '<path d="M84 196 L216 118 M192 132 L212 146 M108 182 L120 202" stroke-width="5" stroke-linecap="round"/>'
      : motif === 'key'
        ? '<circle cx="122" cy="156" r="22" stroke-width="4.5" fill="none"/><path d="M144 156 L212 156 M190 156 L190 174 M206 156 L206 170" stroke-width="4.5" stroke-linecap="round"/>'
        : motif === 'paw'
          ? '<circle cx="150" cy="170" r="20" opacity="0.28"/><circle cx="122" cy="138" r="10"/><circle cx="142" cy="126" r="10"/><circle cx="164" cy="128" r="10"/><circle cx="182" cy="144" r="9"/>'
          : motif === 'blade'
            ? '<path d="M102 204 Q152 148 206 106" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M112 182 L130 198" stroke-width="4.5" stroke-linecap="round"/>'
            : motif === 'compass'
              ? '<circle cx="150" cy="156" r="34" stroke-width="2.5" fill="none"/><polygon points="150,114 159,156 150,198 141,156" opacity="0.85"/><polygon points="108,156 150,147 192,156 150,165" opacity="0.45"/>'
              : motif === 'fox'
                ? '<polygon points="116,130 138,152 162,152 184,130 178,176 150,198 122,176" stroke-width="3.5" fill="none" stroke-linejoin="round"/>'
                : motif === 'anchor'
                  ? '<circle cx="150" cy="124" r="9" stroke-width="3.5" fill="none"/><path d="M150 133 L150 194 M128 148 L172 148 M116 172 Q150 206 184 172" stroke-width="4" fill="none" stroke-linecap="round"/>'
                  : '<polygon points="150,116 160,146 192,146 166,164 176,194 150,176 124,194 134,164 108,146 140,146" stroke-width="3" fill="none" stroke-linejoin="round"/>';

  return svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgTop}"/>
      <stop offset="100%" stop-color="${bgBottom}"/>
    </linearGradient>
    <pattern id="ainu" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M0 20 L20 0 L40 20 L20 40 Z" fill="none" stroke="${accent}" stroke-opacity="0.14" stroke-width="1.2"/>
    </pattern>
  </defs>
  <rect width="300" height="400" fill="url(#bg)"/>
  <rect width="300" height="400" fill="url(#ainu)"/>
  <rect x="14" y="14" width="272" height="372" rx="10" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="2"/>
  <rect x="22" y="22" width="256" height="356" rx="6" fill="none" stroke="${accent}" stroke-opacity="0.25" stroke-width="1"/>
  <circle cx="150" cy="156" r="68" fill="#0F172A" fill-opacity="0.28" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5"/>
  <g stroke="${accent}" fill="${accent}" opacity="0.88">${motifPath}</g>
  <text x="150" y="286" text-anchor="middle" font-family="Georgia, serif" font-size="52" font-weight="700" fill="#F8FAFC" letter-spacing="4">${monogram}</text>
  <line x1="76" y1="306" x2="224" y2="306" stroke="${accent}" stroke-opacity="0.6" stroke-width="1.5"/>
  <text x="150" y="334" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="#E2E8F0" letter-spacing="2.2" opacity="0.9">${epithet.toUpperCase()}</text>
</svg>`);
}

/**
 * Custom antique Meiji-era cartographic SVG of Hakodate & the pentagonal Goryokaku Star Fort.
 */
const GORYOKAKU_STAR_FORT_SVG = svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="parch" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#F5EAD6"/>
      <stop offset="55%" stop-color="#EBDAC0"/>
      <stop offset="100%" stop-color="#DFC8A6"/>
    </linearGradient>
    <linearGradient id="bay" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#C9D8DC"/>
      <stop offset="100%" stop-color="#ADC4CC"/>
    </linearGradient>
    <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M60 0 L0 0 0 60" fill="none" stroke="#6B563E" stroke-opacity="0.12" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="800" fill="url(#parch)"/>
  <rect width="1200" height="800" fill="url(#grid)"/>
  <!-- Hakodate Bay (southwest coastline) -->
  <path d="M0 440 Q140 465 245 535 Q360 615 410 725 L435 800 L0 800 Z" fill="url(#bay)" stroke="#5A4834" stroke-width="2.5"/>
  <path d="M0 475 Q125 498 220 560 Q320 630 368 730 L390 800" fill="none" stroke="#5A4834" stroke-opacity="0.35" stroke-width="1.2" stroke-dasharray="6 5"/>
  <!-- Hakodate Harbor Pier -->
  <path d="M185 520 L140 578 M208 534 L166 592 M162 550 L188 566" stroke="#4B3B2A" stroke-width="3" stroke-linecap="round"/>
  <!-- Meiji Steam Rail Line sweeping south to north-east -->
  <path d="M120 790 Q310 680 460 615 Q680 545 890 520 Q1050 495 1190 420" fill="none" stroke="#4A3728" stroke-width="5" stroke-dasharray="12 6"/>
  <path d="M120 790 Q310 680 460 615 Q680 545 890 520 Q1050 495 1190 420" fill="none" stroke="#8C3B2B" stroke-width="1.6"/>
  <!-- Outer Roads -->
  <path d="M260 545 L560 445 L710 385 L1040 245" fill="none" stroke="#7A6348" stroke-width="2" stroke-dasharray="4 4"/>
  <!-- Iconic 5-Pointed Goryokaku Star Fort Outer Moat -->
  <g transform="translate(650,335)">
    <polygon points="0,-225 58,-80 214,-70 94,30 132,182 0,98 -132,182 -94,30 -214,-70 -58,-80" fill="#BFD1D5" stroke="#4D3D2B" stroke-width="3.5" stroke-linejoin="round"/>
    <!-- Inner Earthen Bastion Ramparts -->
    <polygon points="0,-186 46,-64 176,-56 76,24 108,148 0,78 -108,148 -76,24 -176,-56 -46,-64" fill="#E6D3B3" stroke="#5C442E" stroke-width="3" stroke-linejoin="round"/>
    <!-- Inner Courtyard Walkways -->
    <polygon points="0,-142 34,-48 134,-42 58,18 82,112 0,58 -82,112 -58,18 -134,-42 -34,-48" fill="#EFE0C6" stroke="#8B7052" stroke-width="1.4" stroke-dasharray="4 3"/>
    <!-- Central Magistrate Hall (Bugyosho) -->
    <rect x="-42" y="-30" width="84" height="58" rx="3" fill="#B57A4A" fill-opacity="0.45" stroke="#4D3624" stroke-width="2.2"/>
    <rect x="-14" y="-44" width="28" height="16" fill="#9E6235" fill-opacity="0.55" stroke="#4D3624" stroke-width="1.8"/>
    <!-- Half-Moon Outwork (Hangetsuho) at South-West Bridge -->
    <polygon points="-145,155 -88,125 -95,186" fill="#E4CFAF" stroke="#5C442E" stroke-width="2.5"/>
    <line x1="-112" y1="150" x2="-74" y2="112" stroke="#4D3624" stroke-width="5"/>
  </g>
  <!-- Ornamental Archival Frame & Compass Rose -->
  <rect x="20" y="20" width="1160" height="760" fill="none" stroke="#5E4A35" stroke-width="2.5"/>
  <rect x="28" y="28" width="1144" height="744" fill="none" stroke="#5E4A35" stroke-opacity="0.45" stroke-width="1"/>
  <g transform="translate(1065,120)" stroke="#4F3D2B" fill="#4F3D2B">
    <circle cx="0" cy="0" r="42" fill="#F5EAD6" fill-opacity="0.7" stroke-width="1.5"/>
    <polygon points="0,-36 8,0 0,36 -8,0" fill="#7C2D12" fill-opacity="0.85"/>
    <polygon points="-36,0 0,-8 36,0 0,8" fill="#4F3D2B" fill-opacity="0.55"/>
    <text x="0" y="-46" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-weight="700">N</text>
  </g>
</svg>`);

export const GOLDEN_KAMUY_TEMPLATE: StoryTemplate = {
  id: 'tpl_golden_kamuy',
  name: GOLDEN_KAMUY_SEED_ORIGIN,
  description:
    'Complete 314-chapter Hokkaido & Karafuto historical adventure tracker with 24 Tattooed Skins, Factions, Ainu Lore & Cuisine, Peoples & Wildlife, Mysteries, and 3 linked Atlas maps.',
  badge: 'Historical Manga',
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
      id: 'gk_char',
      name: 'Character',
      plural: 'Characters',
      sigil: '@',
      icon: 'User',
      color: '#B45309',
      shape: 'circle',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      portraitShape: 'tall',
      fields: [
        {
          id: 'status',
          label: 'Status',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Alive' },
            { value: 'Deceased' },
            { value: 'Imprisoned' },
            { value: 'Missing' },
            { value: 'Historical' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Living status as of current chapter.',
          archived: false,
        },
        {
          id: 'role',
          label: 'Epithet / Role',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Nickname, military rank, or occupation.',
          archived: false,
        },
        {
          id: 'skin_status',
          label: 'Tattooed Skin',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'None' },
            { value: 'Tattooed (Alive)' },
            { value: 'Skin Claimed' },
            { value: 'Forged Decoy' },
            { value: 'Decoded' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Whether this person bears one of the 24 tattooed skins.',
          archived: false,
        },
        {
          id: 'combat_tier',
          label: 'Combat Prowess',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Civilian' },
            { value: 'Scout' },
            { value: 'Veteran' },
            { value: 'Elite' },
            { value: 'Legend' },
          ],
          ordered: true,
          direction: 'highest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Ordered combat & survival prowess tier.',
          archived: false,
        },
        {
          id: 'heritage',
          label: 'Heritage / People',
          type: 'entry',
          entryKindId: 'gk_people',
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Cultural heritage or people.',
          archived: false,
        },
        {
          id: 'weapon',
          label: 'Signature Weapon',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Primary rifle, blade, bow, or specialty.',
          archived: false,
        },
        {
          id: 'skills',
          label: 'Survival & Skills',
          type: 'list',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: false,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'List of notable talents, hunting skills, or traits.',
          archived: false,
        },
      ],
      statusFieldId: 'status',
      summaryFieldId: 'role',
      librarySubtitleFieldId: 'role',
      inactiveValues: ['Deceased', 'Historical'],
      roleOptions: ['Leader', 'Hunter', 'Sniper', 'Tracker', 'Convict', 'Officer', 'Guide', 'Defector'],
      captureLayout: [
        'status',
        'skin_status',
        'rel:gkr_loc',
        'rel:gkr_member',
        'rel:gkr_ally',
        'rel:gkr_enemy',
        'rel:gkr_carries',
        'portrait',
        'quote',
        'desc',
      ],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'status' },
        { type: 'field', fieldId: 'role' },
        { type: 'field', fieldId: 'skin_status' },
        { type: 'field', fieldId: 'heritage' },
        { type: 'relation', relationTypeId: 'gkr_member' },
        { type: 'relation', relationTypeId: 'gkr_loc' },
      ],
      aiHint: 'Named soldiers, Ainu hunters, Abashiri convicts, partisans, and historical figures.',
      sort: 0,
    },
    {
      id: 'gk_faction',
      name: 'Faction',
      plural: 'Factions',
      sigil: '#',
      icon: 'Flag',
      color: '#1E3A8A',
      shape: 'hexagon',
      nature: 'physical',
      isGroup: true,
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
            { value: 'Splintered' },
            { value: 'Defeated' },
            { value: 'Disbanded' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Operational standing of the faction.',
          archived: false,
        },
        {
          id: 'objective',
          label: 'Objective for the Gold',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'What this faction plans to do with the Ainu gold.',
          archived: false,
        },
        {
          id: 'hq',
          label: 'Base of Operations',
          type: 'entry',
          entryKindId: 'gk_loc',
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Primary stronghold or city.',
          archived: false,
        },
      ],
      statusFieldId: 'status',
      summaryFieldId: 'objective',
      librarySubtitleFieldId: 'objective',
      inactiveValues: ['Defeated', 'Disbanded'],
      roleOptions: ['Commander', 'Leader', 'Officer', 'Lieutenant', 'Tactician', 'Vanguard', 'Sniper', 'Tracker', 'Scout', 'Guide', 'Financier', 'Prisoner'],
      defaultRoleHierarchy: [
        { id: 'gk_tier_1', label: 'Command', roles: ['Commander', 'Leader'] },
        { id: 'gk_tier_2', label: 'Officers', roles: ['Officer', 'Lieutenant', 'Tactician'] },
        { id: 'gk_tier_3', label: 'Field Specialists', roles: ['Vanguard', 'Sniper', 'Tracker', 'Scout'] },
        { id: 'gk_tier_4', label: 'Support & Associates', roles: ['Guide', 'Financier', 'Member', 'Prisoner'] },
      ],
      captureLayout: ['status', 'objective', 'hq', 'desc', 'rel:gkr_ally', 'rel:gkr_enemy'],
      sheetLayout: defaultSheetLayout(true, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'status' },
        { type: 'field', fieldId: 'objective' },
        { type: 'field', fieldId: 'hq' },
      ],
      aiHint: 'Competing coalitions hunting the Ainu gold.',
      sort: 1,
    },
    {
      id: 'gk_loc',
      name: 'Location',
      plural: 'Locations',
      sigil: '%',
      icon: 'MapPin',
      color: '#15803D',
      shape: 'square',
      nature: 'physical',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      isLocation: true,
      fields: [
        {
          id: 'region',
          label: 'Region',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Hokkaido (West)' },
            { value: 'Hokkaido (Central)' },
            { value: 'Hokkaido (East)' },
            { value: 'Oshima Peninsula' },
            { value: 'Karafuto (Sakhalin)' },
            { value: 'Mainland / Overseas' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Geographic theater.',
          archived: false,
        },
        {
          id: 'terrain',
          label: 'Terrain / Climate',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Port, prison, kotan, snowfield, or star fortress.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'terrain',
      librarySubtitleFieldId: 'region',
      inactiveValues: [],
      roleOptions: ['Camp', 'Battlefield', 'Hideout', 'Kotan', 'Fortress'],
      captureLayout: ['region', 'terrain', 'rel:gkr_part_of', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'region' },
        { type: 'field', fieldId: 'terrain' },
        { type: 'relation', relationTypeId: 'gkr_part_of' },
      ],
      aiHint: 'Cities, Ainu kotans, prisons, islands, and landmarks across Hokkaido & Karafuto.',
      sort: 2,
    },
    {
      id: 'gk_item',
      name: 'Skin & Artifact',
      plural: 'Skins & Artifacts',
      sigil: '€',
      icon: 'Scroll',
      color: '#9F1239',
      shape: 'diamond',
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
            { value: 'Tattooed Skin' },
            { value: 'Weapon' },
            { value: 'Ainu Relic' },
            { value: 'Cipher / Document' },
            { value: 'Treasure' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Artifact type.',
          archived: false,
        },
        {
          id: 'status',
          label: 'Status',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Unclaimed' },
            { value: 'Held' },
            { value: 'Forged' },
            { value: 'Decoded' },
            { value: 'Destroyed / Lost' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Current custody or cipher status.',
          archived: false,
        },
        {
          id: 'detail',
          label: 'Inscription / Note',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Key identifying mark or history.',
          archived: false,
        },
      ],
      statusFieldId: 'status',
      summaryFieldId: 'detail',
      librarySubtitleFieldId: 'category',
      inactiveValues: ['Destroyed / Lost'],
      roleOptions: ['Authentic', 'Forgery', 'Key Piece'],
      captureLayout: ['category', 'status', 'detail', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'category' },
        { type: 'field', fieldId: 'status' },
        { type: 'field', fieldId: 'detail' },
      ],
      aiHint: 'Tattooed convict skins, rifles, blades, photographs, and the Ainu gold.',
      sort: 3,
    },
    {
      id: 'gk_lore',
      name: 'Ainu Lore & Cuisine',
      plural: 'Ainu Lore & Cuisine',
      sigil: '§',
      icon: 'Flame',
      color: '#0D9488',
      shape: 'rounded',
      nature: 'abstract',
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
            { value: 'Cuisine (Hinna)' },
            { value: 'Kamuy & Belief' },
            { value: 'Craft & Attire' },
            { value: 'Hunting & Survival' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Cultural domain.',
          archived: false,
        },
        {
          id: 'ainu_term',
          label: 'Meaning / Translation',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Ainu word meaning or culinary note.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'ainu_term',
      librarySubtitleFieldId: 'category',
      inactiveValues: [],
      roleOptions: ['Cook', 'Teacher', 'Eater'],
      captureLayout: ['category', 'ainu_term', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'category' },
        { type: 'field', fieldId: 'ainu_term' },
      ],
      aiHint: 'Ainu dishes (chitatap, ohaw), kamuy spirits, hunting lore, and crafts.',
      sort: 4,
    },
    {
      id: 'gk_people',
      name: 'People & Wildlife',
      plural: 'Peoples & Wildlife',
      sigil: '&',
      icon: 'Compass',
      color: '#4F46E5',
      shape: 'hexagon',
      nature: 'abstract',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'classification',
          label: 'Classification',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Indigenous People' },
            { value: 'Settler / Nation' },
            { value: 'Apex Wildlife' },
            { value: 'Companion Animal' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: false,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Group or species type.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'classification',
      librarySubtitleFieldId: 'classification',
      inactiveValues: [],
      roleOptions: [],
      captureLayout: ['classification', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [{ type: 'summary' }, { type: 'field', fieldId: 'classification' }],
      aiHint: 'Peoples of Hokkaido & Karafuto plus iconic northern wildlife.',
      sort: 5,
    },
    {
      id: 'gk_mystery',
      name: 'Mystery & Theory',
      plural: 'Mysteries & Theories',
      sigil: '?',
      icon: 'HelpCircle',
      color: '#7C3AED',
      shape: 'diamond',
      nature: 'abstract',
      isGroup: false,
      linkable: true,
      isTimeline: false,
      fields: [
        {
          id: 'status',
          label: 'State',
          type: 'choice',
          entryKindId: null,
          choices: [
            { value: 'Open' },
            { value: 'Partially Solved' },
            { value: 'Solved' },
            { value: 'Red Herring' },
          ],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: true,
          aiHint: 'Current resolution state.',
          archived: false,
        },
        {
          id: 'answer',
          label: 'Revealed Truth',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Spoiler-gated answer once revealed.',
          archived: false,
        },
      ],
      statusFieldId: 'status',
      summaryFieldId: 'answer',
      librarySubtitleFieldId: 'status',
      inactiveValues: ['Solved', 'Red Herring'],
      roleOptions: ['Investigator', 'Suspect', 'Witness'],
      captureLayout: ['status', 'answer', 'desc'],
      sheetLayout: defaultSheetLayout(false, false),
      peekLayout: [
        { type: 'summary' },
        { type: 'field', fieldId: 'status' },
        { type: 'field', fieldId: 'answer' },
      ],
      aiHint: 'Central conspiracies, cipher keys, and hidden identities.',
      sort: 6,
    },
    {
      id: 'gk_event',
      name: 'Major Event',
      plural: 'Major Events',
      sigil: '!',
      icon: 'Zap',
      color: '#DC2626',
      shape: 'square',
      nature: 'abstract',
      isGroup: false,
      linkable: true,
      isTimeline: true,
      fields: [
        {
          id: 'outcome',
          label: 'Outcome',
          type: 'text',
          entryKindId: null,
          choices: [],
          ordered: false,
          direction: 'lowest_first',
          tracked: true,
          showOnPeek: true,
          showOnCapture: true,
          groupBy: false,
          aiHint: 'Strategic result of the event.',
          archived: false,
        },
      ],
      statusFieldId: null,
      summaryFieldId: 'outcome',
      librarySubtitleFieldId: 'outcome',
      inactiveValues: [],
      roleOptions: ['Belligerent', 'Survivor', 'Mastermind'],
      captureLayout: ['outcome', 'desc'],
      sheetLayout: defaultSheetLayout(false, true),
      peekLayout: [{ type: 'summary' }, { type: 'field', fieldId: 'outcome' }],
      aiHint: 'Major battles, raids, jailbreaks, and turning points.',
      sort: 7,
    },
  ],
  relationTypes: [
    {
      id: 'gkr_member',
      code: 'member_of',
      name: 'Member of',
      reverseName: 'Has member',
      phrases: ['member of', 'joined', 'serves in'],
      directed: true,
      color: '#1E3A8A',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_faction'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: true,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Factions',
      sheetReverseHeading: 'Members',
      showOnMap: true,
      showOnCapture: true,
      groupInLibrary: true,
      captureLabel: 'Join faction...',
      roleLabel: 'Role',
      rolePresets: ['Leader', 'Vanguard', 'Sniper', 'Tracker', 'Guide', 'Convict', 'Officer'],
      aiHint: 'Faction membership or military unit assignment.',
      archived: false,
    },
    {
      id: 'gkr_loc',
      code: 'located_in',
      name: 'Located in',
      reverseName: 'Contains',
      phrases: ['located in', 'at', 'travels to', 'stationed at'],
      directed: true,
      color: '#15803D',
      lineStyle: 'dotted',
      allowedSourceKindIds: ['gk_char', 'gk_faction', 'gk_item', 'gk_event'],
      allowedTargetKindIds: ['gk_loc'],
      cardinality: 'one_per_source',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Location',
      sheetReverseHeading: 'Present Here',
      showOnMap: true,
      showOnCapture: true,
      groupInLibrary: true,
      captureLabel: 'Move to...',
      roleLabel: 'Context',
      rolePresets: ['Camp', 'Prisoner', 'Garrison', 'Battle', 'Hideout'],
      aiHint: 'Current or chapter-stamped geographic location (powers Atlas journeys).',
      archived: false,
    },
    {
      id: 'gkr_part_of',
      code: 'part_of',
      name: 'Part of',
      reverseName: 'Encompasses',
      phrases: ['part of', 'inside', 'region of'],
      directed: true,
      color: '#0D9488',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['gk_loc'],
      allowedTargetKindIds: ['gk_loc'],
      cardinality: 'one_per_source',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Within',
      sheetReverseHeading: 'Sub-Locations',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Part of region...',
      roleLabel: 'Type',
      rolePresets: ['District', 'Prison', 'Port', 'Fortress'],
      aiHint: 'Spatial hierarchy between landmarks and regions.',
      archived: false,
    },
    {
      id: 'gkr_ally',
      code: 'allied_with',
      name: 'Allied with',
      reverseName: 'Allied with',
      phrases: ['ally of', 'allied with', 'partner of'],
      directed: false,
      color: '#059669',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_char', 'gk_faction'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Allies',
      sheetReverseHeading: 'Allies',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Ally with...',
      roleLabel: 'Pact',
      rolePresets: ['Partner', 'Temporary Truce', 'Comrade', 'Bodyguard'],
      aiHint: 'Partnership, travel companions, or temporary coalition.',
      archived: false,
    },
    {
      id: 'gkr_enemy',
      code: 'rival_of',
      name: 'Rival / Enemy of',
      reverseName: 'Rival / Enemy of',
      phrases: ['enemy of', 'rival of', 'opposed to'],
      directed: false,
      color: '#DC2626',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_char', 'gk_faction'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Rivals & Enemies',
      sheetReverseHeading: 'Rivals & Enemies',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Rival / Enemy...',
      roleLabel: 'Conflict',
      rolePresets: ['Duelist', 'Gold Rival', 'Blood Feud', 'Hunter'],
      aiHint: 'Hostility, duel rivalry, or opposing faction.',
      archived: false,
    },
    {
      id: 'gkr_hunts',
      code: 'hunts',
      name: 'Hunts / Pursues',
      reverseName: 'Hunted by',
      phrases: ['hunts', 'pursues', 'tracks'],
      directed: true,
      color: '#EA580C',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_char', 'gk_item', 'gk_people'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Hunting / Pursuing',
      sheetReverseHeading: 'Hunted By',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Hunts...',
      roleLabel: 'Motive',
      rolePresets: ['For Skin', 'Bounty', 'Revenge', 'Rescue'],
      aiHint: 'Active pursuit of a convict, rival, or artifact.',
      archived: false,
    },
    {
      id: 'gkr_carries',
      code: 'carries',
      name: 'Possesses / Carries',
      reverseName: 'Held by',
      phrases: ['carries', 'possesses', 'holds', 'wields'],
      directed: true,
      color: '#9F1239',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_item'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Skins & Gear',
      sheetReverseHeading: 'Held By',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Carries...',
      roleLabel: 'Custody',
      rolePresets: ['Wields', 'Claims Skin', 'Hides', 'Guards'],
      aiHint: 'Ownership or custody of a tattooed skin, weapon, or relic.',
      archived: false,
    },
    {
      id: 'gkr_knows',
      code: 'knows',
      name: 'Knows / Investigates',
      reverseName: 'Known to',
      phrases: ['knows', 'investigates', 'holds key to'],
      directed: true,
      color: '#7C3AED',
      lineStyle: 'dotted',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_mystery'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Mysteries',
      sheetReverseHeading: 'Known To',
      showOnMap: false,
      showOnCapture: true,
      captureLabel: 'Knows mystery...',
      roleLabel: 'Insight',
      rolePresets: ['Key Holder', 'Suspects', 'Uncovered', 'Architect'],
      aiHint: 'Connection between a character and a central mystery.',
      archived: false,
    },
    {
      id: 'gkr_identity',
      code: 'identity_of',
      name: 'Is / Secret Identity of',
      reverseName: 'Alias of',
      phrases: ['is', 'secretly', 'same person as'],
      directed: false,
      color: '#6D28D9',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char'],
      allowedTargetKindIds: ['gk_char'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: true,
      sheetSection: true,
      sheetHeading: 'Identities',
      sheetReverseHeading: 'Identities',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Same person as...',
      roleLabel: 'Mask',
      rolePresets: ['Disguise', 'True Name', 'Prison Alias'],
      aiHint: 'Identity link connecting masked aliases to true identities.',
      archived: false,
    },
    {
      id: 'gkr_family',
      code: 'family_of',
      name: 'Family / Kin of',
      reverseName: 'Family / Kin of',
      phrases: ['family of', 'father of', 'daughter of', 'brother of', 'grandmother of', 'kin of'],
      directed: false,
      color: '#D97706',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char'],
      allowedTargetKindIds: ['gk_char'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Family & Kin',
      sheetReverseHeading: 'Family & Kin',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Family of...',
      roleLabel: 'Kinship',
      rolePresets: ['Father / Daughter', 'Half-Brother', 'Grandmother', 'Married', 'Comrade-in-Arms'],
      aiHint: 'Bloodline, marriage, or adoptive family bond.',
      archived: false,
    },
    {
      id: 'gkr_killed',
      code: 'defeated',
      name: 'Defeated / Killed',
      reverseName: 'Defeated by',
      phrases: ['killed', 'defeated', 'shot', 'wounded'],
      directed: true,
      color: '#7F1D1D',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char', 'gk_people'],
      allowedTargetKindIds: ['gk_char', 'gk_people'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Defeated / Wounded',
      sheetReverseHeading: 'Defeated By',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Defeated...',
      roleLabel: 'Method',
      rolePresets: ['Bayonet', 'Sniper Shot', 'Katana', 'Arrow', 'Bear Mauling', 'Duel'],
      aiHint: 'Decisive defeat, wounding, or fatal confrontation.',
      archived: false,
    },
    {
      id: 'gkr_lore',
      code: 'taught_lore',
      name: 'Taught / Shared',
      reverseName: 'Practiced by',
      phrases: ['taught', 'shared', 'cooks', 'reveres'],
      directed: true,
      color: '#0D9488',
      lineStyle: 'dotted',
      allowedSourceKindIds: ['gk_char'],
      allowedTargetKindIds: ['gk_lore'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Ainu Lore & Cuisine',
      sheetReverseHeading: 'Practiced By',
      showOnMap: false,
      showOnCapture: true,
      captureLabel: 'Shared lore...',
      roleLabel: 'Practice',
      rolePresets: ['Teacher', 'Enthusiast', 'Cook', 'Keeper'],
      aiHint: 'Links characters to Ainu dishes, kamuy beliefs, and survival crafts.',
      archived: false,
    },
    {
      id: 'gkr_betrayed',
      code: 'betrayed',
      name: 'Betrayed / Defected from',
      reverseName: 'Betrayed by',
      phrases: ['betrayed', 'defected from', 'double-crossed'],
      directed: true,
      color: '#BE123C',
      lineStyle: 'dashed',
      allowedSourceKindIds: ['gk_char'],
      allowedTargetKindIds: ['gk_char', 'gk_faction'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Betrayals',
      sheetReverseHeading: 'Betrayed By',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Betrayed...',
      roleLabel: 'Treason',
      rolePresets: ['Defection', 'Ambush', 'Double Agent', 'Assassination'],
      aiHint: 'Sudden betrayal or faction defection.',
      archived: false,
    },
    {
      id: 'gkr_companion',
      code: 'companion_of',
      name: 'Bonded Companion',
      reverseName: 'Bonded to',
      phrases: ['bonded with', 'companion of'],
      directed: false,
      color: '#0284C7',
      lineStyle: 'solid',
      allowedSourceKindIds: ['gk_char'],
      allowedTargetKindIds: ['gk_people', 'gk_char'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: true,
      sheetHeading: 'Companions',
      sheetReverseHeading: 'Bonded To',
      showOnMap: true,
      showOnCapture: true,
      captureLabel: 'Companion...',
      roleLabel: 'Bond',
      rolePresets: ['Wolf Guardian', 'Sled Dog', 'Mentor'],
      aiHint: 'Deep animal or spiritual companionship.',
      archived: false,
    },
    {
      id: 'gkr_participates',
      code: 'participated_in',
      name: 'Participated in',
      reverseName: 'Participant',
      phrases: ['participated in', 'fought in'],
      directed: true,
      color: '#DC2626',
      lineStyle: 'dotted',
      allowedSourceKindIds: ['gk_char', 'gk_faction'],
      allowedTargetKindIds: ['gk_event'],
      cardinality: 'many',
      exclusiveSet: null,
      hierarchy: false,
      identity: false,
      sheetSection: false,
      sheetHeading: 'Events',
      sheetReverseHeading: 'Participants',
      showOnMap: false,
      showOnCapture: false,
      captureLabel: 'In event...',
      aiHint: 'Links characters and factions to Major Events.',
      archived: false,
    },
  ],
  roleMap: {
    membership: 'gkr_member',
    ownership: 'gkr_carries',
    location: 'gkr_loc',
    participation: 'gkr_participates',
  },
  aiNotes:
    'Meiji-era Hokkaido & Karafuto historical adventure. Track tattooed skins, faction defections, chapter-stamped character journeys, Ainu lore, and spoiler-safe identity reveals.',
  recapConfig: {
    continueReading: true,
    recentChapters: true,
    recentChanges: true,
    inboxCount: true,
    counters: [
      { id: 'gk_cnt_chars', label: 'Characters', kindId: 'gk_char' },
      { id: 'gk_cnt_skins', label: 'Skins & Artifacts', kindId: 'gk_item' },
      { id: 'gk_cnt_locs', label: 'Locations', kindId: 'gk_loc' },
    ],
  },
  deletedAt: null,
};

export const GOLDEN_KAMUY_SCRIPT = `
ARC("Introduction & Otaru", 1, 27)
ARC("Sapporo & Edogai Forgeries", 28, 60)
ARC("Barato & Hijikata Alliance", 61, 95)
ARC("Yubari & Inkarmat", 96, 115)
ARC("Abashiri Prison Raid", 116, 139)
ARC("Karafuto Expedition", 140, 176)
ARC("Circus & Stenka", 177, 195)
ARC("Alexandrovskaya Prison & Sofia", 196, 220)
ARC("Return to Hokkaido & Sapporo Killer", 221, 263)
ARC("Sapporo Beer Factory Showdown", 264, 286)
ARC("Hakodate & Goryokaku Siege", 287, 304)
ARC("Steam Locomotive Finale & Epilogue", 305, 314)

1: "Immortal Sugimoto & The Rumor of Ainu Gold"
&Ainu: "Indigenous people of Hokkaido (Ainu Mosir) and Karafuto with deep ecological and spiritual traditions"
&Ainu.classification = "Indigenous People"
&Wajin: "Mainland Japanese soldiers, settlers, and Meiji officials expanding into Hokkaido"
&Wajin.classification = "Settler / Nation"
&Uilta: "Reindeer-herding indigenous people of Karafuto (Sakhalin)"
&Uilta.classification = "Indigenous People"
&Nivkh: "Coastal fishing and sled-dog people of northern Karafuto"
&Nivkh.classification = "Indigenous People"
&Russian: "Russian border guards, exiles, and partisans across the Tatar Strait"
&Russian.classification = "Settler / Nation"
&[Hokkaido Brown Bear]: "Apex predator of the northern forests, revered as Kim-un-kamuy or feared as a man-eating Wen-kamuy"
&[Hokkaido Brown Bear].classification = "Apex Wildlife"
&Retar: "Last surviving Ezo Wolf (Horkew-kamuy) of Hokkaido, fiercely loyal guardian of Asirpa"
&Retar.classification = "Companion Animal"
&Ryu: "Fearless Sakhalin sled dog who becomes Tanigaki's and later Sugimoto's loyal hunting partner"
&Ryu.classification = "Companion Animal"

%Hokkaido: "Northern frontier island of Meiji Japan (Ainu Mosir), vast snowfields and dense bear-haunted forests"
%Hokkaido.region = "Hokkaido (Central)"
%Hokkaido.terrain = "Island frontier & subarctic forests"
%Karafuto: "Frozen island of Sakhalin north of Soya Strait, split between Japan and Russia after 1905"
%Karafuto.region = "Karafuto (Sakhalin)"
%Karafuto.terrain = "Subarctic tundra & border coast"
%Otaru: "Bustling western port city of Hokkaido where the hunt for the tattooed skins ignites"
%Otaru.region = "Hokkaido (West)"
%Otaru.terrain = "Snowy harbor city & herring docks"
%Otaru part of %Hokkaido
%[Asirpa's Kotan]: "Traditional Ainu village near Otaru where Huci raises Asirpa"
%[Asirpa's Kotan].region = "Hokkaido (West)"
%[Asirpa's Kotan].terrain = "Forest river kotan"
%[Asirpa's Kotan] part of %Hokkaido
%Sapporo: "Rapidly modernizing prefectural capital of Hokkaido, site of the Sapporo World Hotel and Beer Factory"
%Sapporo.region = "Hokkaido (West)"
%Sapporo.terrain = "Grid-planned frontier capital"
%Sapporo part of %Hokkaido
%Asahikawa: "Inland military city housing the headquarters of the Imperial Japanese Army's 7th Division"
%Asahikawa.region = "Hokkaido (Central)"
%Asahikawa.terrain = "Garrison fortress town"
%Asahikawa part of %Hokkaido
%Barato: "River delta town north of Sapporo dominated by Hijikata's hideout and gambling halls"
%Barato.region = "Hokkaido (West)"
%Barato.terrain = "Estuary marsh & frontier town"
%Barato part of %Hokkaido
%Yubari: "Coal-mining mountain town in central Hokkaido where Edogai's workshop and mine tunnels lie"
%Yubari.region = "Hokkaido (Central)"
%Yubari.terrain = "Coal mines & steep wooded valleys"
%Yubari part of %Hokkaido
%Abashiri: "Northeastern coastal town on the Sea of Okhotsk guarding the infamous maximum-security prison"
%Abashiri.region = "Hokkaido (East)"
%Abashiri.terrain = "Drift-ice coast & prison town"
%Abashiri part of %Hokkaido
%[Abashiri Prison]: "Five-wing radial timber maximum-security penitentiary where Noppera-bou tattooed 24 convicts"
%[Abashiri Prison].region = "Hokkaido (East)"
%[Abashiri Prison].terrain = "Five-wing radial timber fortress"
%[Abashiri Prison] part of %Abashiri
%[Central Guard Rotunda]: "Octagonal hub overseeing all five radial cellblock wings of Abashiri Prison"
%[Central Guard Rotunda].region = "Hokkaido (East)"
%[Central Guard Rotunda].terrain = "Panopticon watchtower hall"
%[Central Guard Rotunda] part of %[Abashiri Prison]
%[East Solitary Wing]: "High-security block holding Noppera-bou in isolation"
%[East Solitary Wing].region = "Hokkaido (East)"
%[East Solitary Wing].terrain = "Timber solitary cells"
%[East Solitary Wing] part of %[Abashiri Prison]
%[Lake Abashiri Pier]: "Frozen lakeside jetty used for prison supply barges and the nocturnal infiltration"
%[Lake Abashiri Pier].region = "Hokkaido (East)"
%[Lake Abashiri Pier].terrain = "Frozen lakefront dock"
%[Lake Abashiri Pier] part of %[Abashiri Prison]
%Akan: "Volcanic highland lakes and sulfur springs of eastern Hokkaido"
%Akan.region = "Hokkaido (East)"
%Akan.terrain = "Caldera lakes & hot springs"
%Akan part of %Hokkaido
%Kushiro: "Foggy Pacific port city and marshland hub in eastern Hokkaido"
%Kushiro.region = "Hokkaido (East)"
%Kushiro.terrain = "Coastal marsh & fishing port"
%Kushiro part of %Hokkaido
%Wakkanai: "Northernmost cape of Hokkaido facing the Soya Strait toward Karafuto"
%Wakkanai.region = "Hokkaido (Central)"
%Wakkanai.terrain = "Windswept northern strait"
%Wakkanai part of %Hokkaido
%Odomari: "Southern port gateway of Japanese-administered Karafuto"
%Odomari.region = "Karafuto (Sakhalin)"
%Odomari.terrain = "Ice-choked harbor"
%Odomari part of %Karafuto
%Toyohara: "Administrative hub of Karafuto where stenka bare-knuckle bouts and the traveling circus gather"
%Toyohara.region = "Karafuto (Sakhalin)"
%Toyohara.terrain = "Frontier railway town"
%Toyohara part of %Karafuto
%[Alexandrovskaya Prison]: "Grim Russian imperial katorga prison in northern Karafuto holding Sofia Goldenhand"
%[Alexandrovskaya Prison].region = "Karafuto (Sakhalin)"
%[Alexandrovskaya Prison].terrain = "Coastal Russian fortress prison"
%[Alexandrovskaya Prison] part of %Karafuto
%Hakodate: "Historic southern port city on Oshima Peninsula and final battleground of the Boshin War and Gold Hunt"
%Hakodate.region = "Oshima Peninsula"
%Hakodate.terrain = "Mountain peninsula port city"
%Hakodate part of %Hokkaido
%[Goryokaku Star Fort]: "Western-style pentagonal bastion fortress built by the Tokugawa shogunate and Hijikata's former last stand"
%[Goryokaku Star Fort].region = "Oshima Peninsula"
%[Goryokaku Star Fort].terrain = "Five-pointed moated star fortress"
%[Goryokaku Star Fort] part of %Hakodate
%[Central Magistrate Hall]: "Historic timber Bugyosho inside the heart of Goryokaku"
%[Central Magistrate Hall].region = "Oshima Peninsula"
%[Central Magistrate Hall].terrain = "Fortress command hall"
%[Central Magistrate Hall] part of %[Goryokaku Star Fort]
%[Hakodate Harbor]: "Southern maritime anchorage and departure point for the final armored steam train"
%[Hakodate Harbor].region = "Oshima Peninsula"
%[Hakodate Harbor].terrain = "Deep-water port & rail yard"
%[Hakodate Harbor] part of %Hakodate

#[Sugimoto Party]: "Unlikely fellowship of veteran soldier, Ainu huntress, and escape artist seeking the Ainu gold without shedding innocent blood"
#[Sugimoto Party].status = Active
#[Sugimoto Party].objective = "Secure the Ainu gold to protect Ainu lands and fund Umeko's eye surgery"
#[7th Division]: "Hardened Imperial Japanese Army garrison in Asahikawa led in secret by First Lieutenant Tsurumi"
#[7th Division].status = Active
#[7th Division].objective = "Seize the Ainu gold to finance a military coup and northern Hokkaido industrial empire"
#[7th Division].hq = %Asahikawa
#[Hijikata Faction]: "Coalition of legendary Shinsengumi veterans and escaped Abashiri convicts led by Hijikata Toshizou"
#[Hijikata Faction].status = Active
#[Hijikata Faction].objective = "Revive the Republic of Ezo as an independent northern haven"
#[Hijikata Faction].hq = %Barato
#[Abashiri Convicts]: "24 dangerous outlaws tattooed with fragments of the treasure map before breaking out of Abashiri Prison"
#[Abashiri Convicts].status = Splintered
#[Abashiri Convicts].objective = "Survive pursuit or claim the gold for themselves"
#[Abashiri Convicts].hq = %[Abashiri Prison]
#[Partisan Cell]: "Far-Eastern revolutionary cell of Wilk, Kiroranke, and Sofia fighting Imperial Russian tyranny"
#[Partisan Cell].status = Active
#[Partisan Cell].objective = "Use the hidden Ainu gold to ignite minority uprisings across the Far East"
#[Central Government]: "Tokyo military high command and Home Ministry wary of Tsurumi's rogue 7th Division"
#[Central Government].status = Active
#[Central Government].objective = "Recover the gold quietly and contain Tsurumi's mutiny"

€[Ainu Gold Hoard]: "Twenty kan (nearly 75–80 tons) of river-panned Hokkaido gold hidden by the Ainu to resist Wajin takeover"
€[Ainu Gold Hoard].category = Treasure
€[Ainu Gold Hoard].status = Unclaimed
€[Ainu Gold Hoard].detail = "Estimated worth 800 million yen in 1907 — enough to sway an empire"
€[Type 30 Arisaka Rifle]: "Sugimoto's battle-worn infantry bolt-action rifle fitted with a long hooked bayonet"
€[Type 30 Arisaka Rifle].category = Weapon
€[Type 30 Arisaka Rifle].status = Held
€[Type 30 Arisaka Rifle].detail = "Carried through 203 Hill at Port Arthur"
€[Asirpa's Makiri]: "Intricately carved Ainu utility knife with bone-sheathed scabbard gifted by her father Wilk"
€[Asirpa's Makiri].category = "Ainu Relic"
€[Asirpa's Makiri].status = Held
€[Asirpa's Makiri].detail = "Used for carving chitatap and survival — bears subtle family markings"
€[Izuminokami Kanesada]: "Hijikata Toshizou's famed katana reclaimed after decades in prison"
€[Izuminokami Kanesada].category = Weapon
€[Izuminokami Kanesada].status = Unclaimed
€[Izuminokami Kanesada].detail = "Paired with a custom Winchester M1892 lever-action rifle"
€[24 Tattooed Skins]: "Cryptographic map tattooed across the bodies of 24 escaped Abashiri prisoners by Noppera-bou"
€[24 Tattooed Skins].category = "Tattooed Skin"
€[24 Tattooed Skins].status = Unclaimed
€[24 Tattooed Skins].detail = "Complete decryption requires both the assembled skins and Asirpa's hidden key"
€[Gotou's Tattooed Skin]: "First tattooed skin discovered by Sugimoto after a drunken gold-panner is mauled by a bear"
€[Gotou's Tattooed Skin].category = "Tattooed Skin"
€[Gotou's Tattooed Skin].status = Held
€[Gotou's Tattooed Skin].detail = "Ignites Sugimoto's quest in Chapter 1"

§Chitatap: "Raw meat or fish finely minced on a wooden board while chanting 'chitatap, chitatap!' to soften the bones"
§Chitatap.category = "Cuisine (Hinna)"
§Chitatap.ainu_term = "'What we chop' — staple Ainu forest delicacy"
§Ohaw: "Steaming Ainu broth simmered with seasonal fish, venison, mountain vegetables, and rendered animal fat"
§Ohaw.category = "Cuisine (Hinna)"
§Ohaw.ainu_term = "Nourishing traditional Ainu soup"
§Hinna: "Expression of deep gratitude spoken to the kamuy before and during a delicious meal"
§Hinna.category = "Cuisine (Hinna)"
§Hinna.ainu_term = "'Thank you / It is delicious!'"
§[Kamuy Belief]: "Ainu worldview where animals, fire, rivers, and tools are visiting deities wearing earthly disguises"
§[Kamuy Belief].category = "Kamuy & Belief"
§[Kamuy Belief].ainu_term = "Respectful send-off rituals (iyomante) honor visiting spirits"
§[Surku Arrow Poison]: "Fast-acting aconite root poison applied to Ainu hunting arrows to fell brown bears"
§[Surku Arrow Poison].category = "Hunting & Survival"
§[Surku Arrow Poison].ainu_term = "Prepared from triturated monkshood (torikabuto)"
§Matanpushi: "Embroidered woven headband worn by Ainu hunters to keep hair back and ward off misfortune"
§Matanpushi.category = "Craft & Attire"
§Matanpushi.ainu_term = "Signature geometric Ainu embroidery"

?[Location of the Ainu Gold]: "Where did Noppera-bou hide the immense hoard of Ainu gold, and how do the 24 tattooed skins unlock it?"
?[Location of the Ainu Gold].status = Open
?[Identity of Noppera-bou]: "Who is the faceless convict locked in Abashiri Prison who slaughtered the Ainu gold miners and tattooed 24 inmates?"
?[Identity of Noppera-bou].status = Open
?[Decryption Key to the Skins]: "Even with all 24 skins assembled, what hidden cipher key reveals the true location?"
?[Decryption Key to the Skins].status = Open
?[Tsurumi's True Objective]: "Is Tsurumi seeking military conquest for Japan, or driven by a deeply personal tragedy?"
?[Tsurumi's True Objective].status = Open

@[Sugimoto Saichi]: "Scarred Russo-Japanese War veteran from the 1st Division who survived the meat grinder of 203 Hill; panning for gold in Hokkaido to pay for his late friend's widow Umeko's eye surgery"
@[Sugimoto Saichi].status = Alive
@[Sugimoto Saichi].role = "Immortal Sugimoto"
@[Sugimoto Saichi].skin_status = None
@[Sugimoto Saichi].combat_tier = Legend
@[Sugimoto Saichi].heritage = &Wajin
@[Sugimoto Saichi].weapon = "Type 30 Arisaka Rifle & Bayonet"
@[Sugimoto Saichi].skills += "Bayonet CQC"
@[Sugimoto Saichi].skills += "Berserk Pain Tolerance"
@[Sugimoto Saichi].skills += "Trench Survival"
ALIAS(@[Sugimoto Saichi], "Immortal Sugimoto", ctx: "203 Hill / Russo-Japanese War")
@[Sugimoto Saichi] +#[Sugimoto Party] as "Vanguard"
@[Sugimoto Saichi] located in %Otaru
@[Sugimoto Saichi] carries €[Type 30 Arisaka Rifle]
@[Sugimoto Saichi] carries €[Gotou's Tattooed Skin]
@[Sugimoto Saichi] investigates ?[Location of the Ainu Gold]
QUOTE(@[Sugimoto Saichi], "I am Immortal Sugimoto!")

@Asirpa: "Sharp-witted young Ainu huntress of the Otaru kotan with encyclopedic mastery of northern wildlife, tracking, and cooking; seeking the truth behind her father's murder"
@Asirpa.status = Alive
@Asirpa.role = "Ainu Huntress of the New Era"
@Asirpa.skin_status = None
@Asirpa.combat_tier = Elite
@Asirpa.heritage = &Ainu
@Asirpa.weapon = "Ainu Ku Bow & Surku Poison Arrows"
@Asirpa.skills += "Wilderness Tracking"
@Asirpa.skills += "Ainu Cuisine (Chitatap & Ohaw)"
@Asirpa.skills += "Botanical Poisoncraft"
@Asirpa +#[Sugimoto Party] as "Guide"
@Asirpa located in %[Asirpa's Kotan]
@Asirpa carries €[Asirpa's Makiri]
@Asirpa bonded with &Retar as "Wolf Guardian"
@Asirpa ally of @[Sugimoto Saichi] as "Partner"
@Asirpa taught §Chitatap as "Teacher"
@Asirpa taught §Ohaw as "Cook"
@Asirpa taught §Hinna as "Teacher"
@Asirpa taught §[Kamuy Belief] as "Keeper"
@Asirpa taught §[Surku Arrow Poison] as "Teacher"
@Asirpa investigates ?[Identity of Noppera-bou]
QUOTE(@Asirpa, "Hinna, hinna! Say chitatap while you chop it!")

@Huci: "Asirpa's warm, deeply respected Ainu grandmother who preserves the kotan's traditions and entrusts Asirpa to Sugimoto"
@Huci.status = Alive
@Huci.role = "Kotan Elder"
@Huci.heritage = &Ainu
@Huci.combat_tier = Civilian
@Huci located in %[Asirpa's Kotan]
@Huci family of @Asirpa as "Grandmother"

@Umeko: "Childhood sweetheart of Sugimoto and widow of his fallen war comrade Toraji, steadily losing her eyesight"
@Umeko.status = Alive
@Umeko.role = "Sugimoto's Promise"
@Umeko.heritage = &Wajin
@Umeko.combat_tier = Civilian
@Umeko ally of @[Sugimoto Saichi] as "Promise"

@[Noppera-bou]: "Mysterious faceless prisoner locked in Abashiri Prison who allegedly massacred the Ainu gold miners and tattooed the map onto 24 inmates"
@[Noppera-bou].status = Imprisoned
@[Noppera-bou].role = "The Faceless Prisoner"
@[Noppera-bou].skin_status = None
@[Noppera-bou].combat_tier = Elite
@[Noppera-bou] located in %[Abashiri Prison]
@[Noppera-bou] knows ?[Location of the Ainu Gold] as "Architect"
maybe @[Noppera-bou] family of @Asirpa

!"Sugimoto & Asirpa Form Their Pact" @[Sugimoto Saichi] @Asirpa at %Otaru
!"Sugimoto & Asirpa Form Their Pact".outcome = "Sugimoto learns of the 24 tattooed convict skins and joins forces with Asirpa after surviving a brown bear attack"

8: "The Escape King & The 7th Division Close In"
@[Shiraishi Yoshitake]: "Cheerful, rubber-jointed master jailbreaker bearing one of the 24 tattooed skins; joins Sugimoto and Asirpa for a cut of the treasure"
@[Shiraishi Yoshitake].status = Alive
@[Shiraishi Yoshitake].role = "The Escape King"
@[Shiraishi Yoshitake].skin_status = "Tattooed (Alive)"
@[Shiraishi Yoshitake].combat_tier = Scout
@[Shiraishi Yoshitake].heritage = &Wajin
@[Shiraishi Yoshitake].skills += "Joint Dislocation"
@[Shiraishi Yoshitake].skills += "Lockpicking & Disguise"
ALIAS(@[Shiraishi Yoshitake], "Escape King", ctx: "Abashiri & Hokkaido Prisons")
@[Shiraishi Yoshitake] +#[Abashiri Convicts] as "Convict"
@[Shiraishi Yoshitake] +#[Sugimoto Party] as "Scout"
@[Shiraishi Yoshitake] located in %Otaru
@[Shiraishi Yoshitake] ally of @[Sugimoto Saichi] as "Partner"
@[Shiraishi Yoshitake] ally of @Asirpa as "Partner"
QUOTE(@[Shiraishi Yoshitake], "I'm the Escape King—no iron bar on earth can hold me!")

@[Tsurumi Tokushirou]: "Brilliant, terrifyingly charismatic intelligence officer of the 7th Division wearing a ceramic forehead plate over a Port Arthur shrapnel wound; master manipulator of loyal soldiers"
@[Tsurumi Tokushirou].status = Alive
@[Tsurumi Tokushirou].role = "First Lieutenant · 7th Division Mastermind"
@[Tsurumi Tokushirou].skin_status = None
@[Tsurumi Tokushirou].combat_tier = Legend
@[Tsurumi Tokushirou].heritage = &Wajin
@[Tsurumi Tokushirou].weapon = "Nambu Pistol & Cavalry Saber"
@[Tsurumi Tokushirou].skills += "Psychological Manipulation"
@[Tsurumi Tokushirou].skills += "Intelligence tradecraft"
@[Tsurumi Tokushirou] +#[7th Division] as "Leader"
@[Tsurumi Tokushirou] located in %Otaru
@[Tsurumi Tokushirou] enemy of @[Sugimoto Saichi] as "Gold Rival"
@[Tsurumi Tokushirou] hunts €[24 Tattooed Skins] as "For Skin"
@[Tsurumi Tokushirou] knows ?[Tsurumi's True Objective] as "Architect"
QUOTE(@[Tsurumi Tokushirou], "Give me your devotion, and we shall forge a new northern empire.")

@[Ogata Hyakunosuke]: "Cold, detached sharpshooter of the 7th Division with an uncanny instinct for sniping and a deep obsession with moral guilt and patricide"
@[Ogata Hyakunosuke].status = Alive
@[Ogata Hyakunosuke].role = "Superior Private · Wildcat Sniper"
@[Ogata Hyakunosuke].skin_status = None
@[Ogata Hyakunosuke].combat_tier = Legend
@[Ogata Hyakunosuke].heritage = &Wajin
@[Ogata Hyakunosuke].weapon = "Type 30 Arisaka Rifle (Iron Sights)"
@[Ogata Hyakunosuke].skills += "300m Iron-Sight Sniping"
@[Ogata Hyakunosuke].skills += "Cold-Blooded Improvisation"
ALIAS(@[Ogata Hyakunosuke], "Wildcat", ctx: "Ainu / Sugimoto nickname")
@[Ogata Hyakunosuke] +#[7th Division] as "Sniper"
@[Ogata Hyakunosuke] located in %Otaru
@[Ogata Hyakunosuke] enemy of @[Sugimoto Saichi] as "Duelist"

@[Tanigaki Genjirou]: "Honest Akita Matagi bear hunter serving in the 7th Division whose conscience draws him toward Ainu life and Inkarmat"
@[Tanigaki Genjirou].status = Alive
@[Tanigaki Genjirou].role = "Matagi Bear Hunter"
@[Tanigaki Genjirou].skin_status = None
@[Tanigaki Genjirou].combat_tier = Elite
@[Tanigaki Genjirou].heritage = &Wajin
@[Tanigaki Genjirou].weapon = "Murata Hunting Rifle"
@[Tanigaki Genjirou].skills += "Matagi Mountain Hunting"
@[Tanigaki Genjirou].skills += "Track & Snare Craft"
ALIAS(@[Tanigaki Genjirou], "Tanigaki Nispa", ctx: "Ainu Kotan")
@[Tanigaki Genjirou] +#[7th Division] as "Scout"
@[Tanigaki Genjirou] located in %Otaru

@[Nikaidou Kouhei]: "Manic, vengeful 7th Division soldier obsessed with avenging his twin brother Youhei against Sugimoto"
@[Nikaidou Kouhei].status = Alive
@[Nikaidou Kouhei].role = "7th Division Shock Trooper"
@[Nikaidou Kouhei].combat_tier = Veteran
@[Nikaidou Kouhei].heritage = &Wajin
@[Nikaidou Kouhei] +#[7th Division] as "Vanguard"
@[Nikaidou Kouhei] located in %Otaru
@[Nikaidou Kouhei] enemy of @[Sugimoto Saichi] as "Blood Feud"

@[Tsukishima Hajime]: "Stoic, fiercely pragmatic Sergeant of the 7th Division who serves as Tsurumi's right hand and Russian interpreter"
@[Tsukishima Hajime].status = Alive
@[Tsukishima Hajime].role = "Sergeant · Tsurumi's Right Hand"
@[Tsukishima Hajime].combat_tier = Elite
@[Tsukishima Hajime].heritage = &Wajin
@[Tsukishima Hajime].weapon = "Type 30 Rifle & Bare Knuckles"
@[Tsukishima Hajime].skills += "Russian Fluency"
@[Tsukishima Hajime].skills += "Tactical Restraint"
@[Tsukishima Hajime] +#[7th Division] as "Officer"
@[Tsukishima Hajime] located in %Asahikawa
@[Tsukishima Hajime] ally of @[Tsurumi Tokushirou] as "Bodyguard"

15: "Hijikata Toshizou Walks Again"
@[Hijikata Toshizou]: "Legendary former Vice-Commander of the Shinsengumi who secretly survived the Battle of Hakodate and escaped Abashiri Prison to reclaim Ezo"
@[Hijikata Toshizou].status = Alive
@[Hijikata Toshizou].role = "Demon Vice-Commander of the Shinsengumi"
@[Hijikata Toshizou].skin_status = "Tattooed (Alive)"
@[Hijikata Toshizou].combat_tier = Legend
@[Hijikata Toshizou].heritage = &Wajin
@[Hijikata Toshizou].weapon = "Izuminokami Kanesada & Winchester M1892"
@[Hijikata Toshizou].skills += "Tennen Rishin-ryu Swordsmanship"
@[Hijikata Toshizou].skills += "Grand Strategy"
ALIAS(@[Hijikata Toshizou], "Demon Vice-Commander", ctx: "Shinsengumi")
@[Hijikata Toshizou] +#[Hijikata Faction] as "Leader"
@[Hijikata Toshizou] +#[Abashiri Convicts] as "Convict"
@[Hijikata Toshizou] located in %Otaru
@[Hijikata Toshizou] carries €[Izuminokami Kanesada] as "Wields"
€[Izuminokami Kanesada].status = Held
@[Hijikata Toshizou] enemy of @[Tsurumi Tokushirou] as "Gold Rival"
QUOTE(@[Hijikata Toshizou], "A true samurai waits decades for one final dawn.")

@[Nagakura Shinpachi]: "Aged yet razor-sharp former 2nd Unit Captain of the Shinsengumi who reunites with Hijikata in Hokkaido"
@[Nagakura Shinpachi].status = Alive
@[Nagakura Shinpachi].role = "Shinsengumi Swordmaster"
@[Nagakura Shinpachi].combat_tier = Legend
@[Nagakura Shinpachi].heritage = &Wajin
@[Nagakura Shinpachi] +#[Hijikata Faction] as "Vanguard"
@[Nagakura Shinpachi] located in %Otaru
@[Nagakura Shinpachi] ally of @[Hijikata Toshizou] as "Comrade"

@[Ushiyama Tatsuuma]: "Towering, indomitable judo grandmaster nicknamed 'Ushiyama the Undefeated', carrying a tattooed skin and a stubborn sense of honor"
@[Ushiyama Tatsuuma].status = Alive
@[Ushiyama Tatsuuma].role = "Ushiyama the Undefeated"
@[Ushiyama Tatsuuma].skin_status = "Tattooed (Alive)"
@[Ushiyama Tatsuuma].combat_tier = Legend
@[Ushiyama Tatsuuma].heritage = &Wajin
@[Ushiyama Tatsuuma].weapon = "Unarmed Judo & Brute Strength"
@[Ushiyama Tatsuuma].skills += "Master Judo Throws"
@[Ushiyama Tatsuuma] +#[Hijikata Faction] as "Vanguard"
@[Ushiyama Tatsuuma] +#[Abashiri Convicts] as "Convict"
@[Ushiyama Tatsuuma] located in %Sapporo
@[Ushiyama Tatsuuma] ally of @[Hijikata Toshizou] as "Bodyguard"

22: "Nihei Tetsuzou, Henmi, and Kiroranke's Arrival"
@[Nihei Tetsuzou]: "Obsessive old-school bear hunter convict seeking the legendary last Ezo wolf Retar"
@[Nihei Tetsuzou].status = Deceased
@[Nihei Tetsuzou].role = "Bokkii Bear Hunter"
@[Nihei Tetsuzou].skin_status = "Skin Claimed"
@[Nihei Tetsuzou].combat_tier = Veteran
@[Nihei Tetsuzou] +#[Abashiri Convicts] as "Convict"
@[Nihei Tetsuzou] located in %Otaru
@[Nihei Tetsuzou] hunts &Retar as "Hunter"
@[Tanigaki Genjirou] bonded with &Ryu as "Sled Dog"

@Kiroranke: "Stoic, worldly Ainu-Tatar former soldier and old comrade of Asirpa's father who knows the frontier from Hokkaido to Siberia"
@Kiroranke.status = Alive
@Kiroranke.role = "Far-Eastern Partisan & Sapper"
@Kiroranke.skin_status = None
@Kiroranke.combat_tier = Elite
@Kiroranke.heritage = &Ainu
@Kiroranke.weapon = "Explosives & Cavalry Carbine"
@Kiroranke.skills += "Demolitions & Bombcraft"
@Kiroranke.skills += "Russian & Ainu Fluency"
@Kiroranke.skills += "Horsemanship"
@Kiroranke +#[Sugimoto Party] as "Tracker"
@Kiroranke +#[Partisan Cell] as "Leader"
@Kiroranke located in %[Asirpa's Kotan]
@Kiroranke ally of @Asirpa as "Partner"
@Kiroranke knows ?[Identity of Noppera-bou] as "Suspects"
maybe @Kiroranke betrayed @[Noppera-bou]

34: "Sapporo World Hotel & Edogai's Forged Skins"
@[Sugimoto Saichi] located in %Sapporo
@Asirpa located in %Sapporo
@[Shiraishi Yoshitake] located in %Sapporo
@Kiroranke located in %Sapporo
@[Tsurumi Tokushirou] located in %Asahikawa
@[Kano Ienaga]: "Obsessive surgeon-convict running the rigged Sapporo World Hotel, hunting bodies to preserve eternal youth"
@[Kano Ienaga].status = Alive
@[Kano Ienaga].role = "Sapporo Hotel Surgeon"
@[Kano Ienaga].skin_status = "Tattooed (Alive)"
@[Kano Ienaga].combat_tier = Scout
@[Kano Ienaga] +#[Abashiri Convicts] as "Convict"
@[Kano Ienaga] located in %Sapporo

@[Edogai Yasaku]: "Eccentric Yubari taxidermist recruited by Tsurumi to craft six nearly indistinguishable fake tattooed skins to sow chaos"
@[Edogai Yasaku].status = Deceased
@[Edogai Yasaku].role = "Master Taxidermist"
@[Edogai Yasaku].combat_tier = Civilian
@[Edogai Yasaku] located in %Yubari
@[Edogai Yasaku] ally of @[Tsurumi Tokushirou] as "Partner"
€[Edogai Forged Skins]: "Six masterfully stitched counterfeit skins planted by Tsurumi to poison rival factions' maps"
€[Edogai Forged Skins].category = "Tattooed Skin"
€[Edogai Forged Skins].status = Forged
€[Edogai Forged Skins].detail = "Indistinguishable without Tsurumi's secret seam-stitch marker"
@[Tsurumi Tokushirou] carries €[Edogai Forged Skins] as "Hides"

52: "Ogata's Defection & Tanigaki's Turning Point"
@[Ogata Hyakunosuke] betrayed #[7th Division] as "Defection"
@[Ogata Hyakunosuke] -#[7th Division]
@[Ogata Hyakunosuke] +#[Hijikata Faction] as "Sniper"
@[Ogata Hyakunosuke] located in %Sapporo
@[Tanigaki Genjirou] -#[7th Division]
@[Tanigaki Genjirou] +#[Sugimoto Party] as "Tracker"
@[Tanigaki Genjirou] located in %[Asirpa's Kotan]
@[Tanigaki Genjirou] ally of @Asirpa as "Bodyguard"

@Inkarmat: "Mysterious Ainu fortune-teller with uncanny intuition and a hidden connection to Tsurumi's intelligence web"
@Inkarmat.status = Alive
@Inkarmat.role = "Ainu Fortune-Teller"
@Inkarmat.combat_tier = Scout
@Inkarmat.heritage = &Ainu
@Inkarmat located in %Barato
@Inkarmat ally of @[Tanigaki Genjirou] as "Partner"
@Inkarmat knows ?[Identity of Noppera-bou] as "Witness"

@Cikapasi: "Energetic orphaned Ainu boy who idolizes Tanigaki and joins the journey north"
@Cikapasi.status = Alive
@Cikapasi.role = "Young Kotan Scout"
@Cikapasi.heritage = &Ainu
@Cikapasi.combat_tier = Civilian
@Cikapasi located in %[Asirpa's Kotan]
@Cikapasi ally of @[Tanigaki Genjirou] as "Partner"

68: "Barato Shootout & The Unlikely Truce"
@[Sugimoto Saichi] located in %Barato
@Asirpa located in %Barato
@[Shiraishi Yoshitake] located in %Barato
@[Hijikata Toshizou] located in %Barato
@[Ogata Hyakunosuke] located in %Barato
@[Sugimoto Saichi] ally of @[Hijikata Toshizou] as "Temporary Truce"
@[Ogata Hyakunosuke] -#[Hijikata Faction]
@[Ogata Hyakunosuke] +#[Sugimoto Party] as "Sniper"
!"Barato Alliance Against the 7th Division" @[Sugimoto Saichi] @[Hijikata Toshizou] @Asirpa at %Barato
!"Barato Alliance Against the 7th Division".outcome = "Sugimoto and Hijikata strike a wary alliance to reach Abashiri Prison before Tsurumi"

85: "Koito Otonoshin & The Journey East"
@[Koito Otonoshin]: "Flamboyant, fiercely loyal Satsuma-born Second Lieutenant of the 7th Division who idolizes Tsurumi and grows into a true leader"
@[Koito Otonoshin].status = Alive
@[Koito Otonoshin].role = "Second Lieutenant · Jigen-ryu Duelist"
@[Koito Otonoshin].combat_tier = Elite
@[Koito Otonoshin].heritage = &Wajin
@[Koito Otonoshin].weapon = "Jigen-ryu Saber"
@[Koito Otonoshin].skills += "Acrobatic Swordsmanship"
@[Koito Otonoshin].skills += "Satsuma War Cry"
@[Koito Otonoshin] +#[7th Division] as "Officer"
@[Koito Otonoshin] located in %Asahikawa
@[Koito Otonoshin] ally of @[Tsukishima Hajime] as "Comrade"
@[Koito Otonoshin] ally of @[Tsurumi Tokushirou] as "Bodyguard"

@[Usami Tokishige]: "Fanatically devoted 7th Division Superior Private willing to commit any atrocity for Tsurumi's approval"
@[Usami Tokishige].status = Alive
@[Usami Tokishige].role = "7th Division Enforcer"
@[Usami Tokishige].combat_tier = Elite
@[Usami Tokishige].heritage = &Wajin
@[Usami Tokishige] +#[7th Division] as "Vanguard"
@[Usami Tokishige] located in %Asahikawa

@[Sugimoto Saichi] located in %Yubari
@Asirpa located in %Yubari
@[Tanigaki Genjirou] located in %Akan
@[Sugimoto Saichi] located in %Kushiro
@Asirpa located in %Kushiro

108: "Kadokura & The Road to Abashiri"
@[Kadokura Toshiyuki]: "Unluckiest yet miraculously lucky chief prison guard at Abashiri who quietly aids Hijikata's breakout plan"
@[Kadokura Toshiyuki].status = Alive
@[Kadokura Toshiyuki].role = "Chief Prison Guard · Lucky Survivor"
@[Kadokura Toshiyuki].skin_status = "Tattooed (Alive)"
@[Kadokura Toshiyuki].combat_tier = Scout
@[Kadokura Toshiyuki].heritage = &Wajin
@[Kadokura Toshiyuki] located in %[Abashiri Prison]
@[Kadokura Toshiyuki] +#[Hijikata Faction] as "Scout"

125: "The Raid on Abashiri Prison — Truth of Noppera-bou"
@[Sugimoto Saichi] located in %[Abashiri Prison]
@Asirpa located in %[Abashiri Prison]
@[Shiraishi Yoshitake] located in %[Abashiri Prison]
@Kiroranke located in %[Abashiri Prison]
@[Ogata Hyakunosuke] located in %[Abashiri Prison]
@[Hijikata Toshizou] located in %[Abashiri Prison]
@[Tsurumi Tokushirou] located in %[Abashiri Prison]
@[Tsukishima Hajime] located in %[Abashiri Prison]
@[Koito Otonoshin] located in %[Abashiri Prison]

@Wilk: "Asirpa's Polish-Ainu father, former Far-Eastern partisan and architect of the 24 tattooed skins; imprisoned under the mask of Noppera-bou"
@Wilk.status = Alive
@Wilk.role = "Asirpa's Father · Former Partisan"
@Wilk.combat_tier = Legend
@Wilk.heritage = &Ainu
@[Noppera-bou] is @Wilk
@Wilk family of @Asirpa as "Father / Daughter"
@Wilk +#[Partisan Cell] as "Leader"
@Wilk located in %[East Solitary Wing]
?[Identity of Noppera-bou].status = Solved
?[Identity of Noppera-bou].answer = "Noppera-bou is Wilk, Asirpa's father, who survived the gold massacre and hid the key inside her childhood memory"

138: "Betrayal in the Cellblock — Death of Wilk"
@[Ogata Hyakunosuke] shot @Wilk as "Sniper Shot"
@Wilk.status = Deceased
@[Noppera-bou].status = Deceased
@[Ogata Hyakunosuke] betrayed @[Sugimoto Saichi] as "Assassination"
@Kiroranke betrayed @[Sugimoto Saichi] as "Ambush"
@Kiroranke betrayed @Wilk as "Assassination"
@[Sugimoto Saichi] +#[Sugimoto Party] as "Vanguard"
@[Ogata Hyakunosuke] -#[Sugimoto Party]
@Kiroranke -#[Sugimoto Party]
!"The Abashiri Prison Raid" @[Sugimoto Saichi] @Asirpa @[Tsurumi Tokushirou] @[Hijikata Toshizou] @[Ogata Hyakunosuke] @Kiroranke @Wilk at %[Abashiri Prison]
!"The Abashiri Prison Raid".outcome = "Tsurumi's battleship shells the prison; Ogata assassinates Wilk and wounds Sugimoto; Kiroranke flees north to Karafuto with Asirpa and Shiraishi"

144: "Crossing the Soya Strait to Karafuto"
@[Sugimoto Saichi] located in %Wakkanai
@[Tanigaki Genjirou] located in %Wakkanai
@[Koito Otonoshin] located in %Wakkanai
@[Tsukishima Hajime] located in %Wakkanai
@[Sugimoto Saichi] ally of @[Tsukishima Hajime] as "Temporary Truce"
@[Sugimoto Saichi] ally of @[Koito Otonoshin] as "Temporary Truce"

@Asirpa located in %Odomari
@[Shiraishi Yoshitake] located in %Odomari
@Kiroranke located in %Odomari
@[Ogata Hyakunosuke] located in %Odomari

@Enonoka: "Kind-hearted Karafuto Ainu girl who lends her sled dogs and guides Sugimoto's rescue team across the tundra"
@Enonoka.status = Alive
@Enonoka.role = "Karafuto Sled Guide"
@Enonoka.heritage = &Ainu
@Enonoka.combat_tier = Civilian
@Enonoka located in %Odomari
@Enonoka ally of @[Sugimoto Saichi] as "Guide"

165: "Toyohara, Stenka, and the Russian Sniper Vasily"
@[Sugimoto Saichi] located in %Toyohara
@[Tanigaki Genjirou] located in %Toyohara
@[Koito Otonoshin] located in %Toyohara
@[Tsukishima Hajime] located in %Toyohara
@Asirpa located in %Toyohara
@Kiroranke located in %Toyohara
@[Ogata Hyakunosuke] located in %Toyohara

@Vasily: "Silent, prodigiously gifted Russian Imperial border sniper whose jaw is shattered by Ogata, driving him to pursue Ogata across the snowfields for a rematch"
@Vasily.status = Alive
@Vasily.role = "Russian Border Sniper"
@Vasily.combat_tier = Legend
@Vasily.heritage = &Russian
@Vasily.weapon = "Mosin-Nagant Rifle"
@Vasily.skills += "Winter Camouflage"
@Vasily.skills += "Counter-Sniping"
@Vasily.skills += "Sketching"
@Vasily located in %Toyohara
@Vasily enemy of @[Ogata Hyakunosuke] as "Duelist"
@Vasily hunts @[Ogata Hyakunosuke] as "Revenge"

€[Wilk's Photograph]: "Faded portrait of Wilk, Kiroranke, and Sofia from their revolutionary youth in Russia"
€[Wilk's Photograph].category = "Cipher / Document"
€[Wilk's Photograph].status = Held
€[Wilk's Photograph].detail = "Proves the bond between Wilk, Kiroranke, and Sofia"
@Asirpa carries €[Wilk's Photograph] as "Guards"

196: "Alexandrovskaya Prison & Sofia Goldenhand"
@[Sofia Goldenhand]: "Formidable, towering Russian revolutionary leader and former comrade of Wilk and Kiroranke, imprisoned in Alexandrovskaya for assassinating Tsar Alexander II"
@[Sofia Goldenhand].status = Imprisoned
@[Sofia Goldenhand].role = "Revolutionary Commander"
@[Sofia Goldenhand].combat_tier = Elite
@[Sofia Goldenhand].heritage = &Russian
@[Sofia Goldenhand] +#[Partisan Cell] as "Leader"
@[Sofia Goldenhand] located in %[Alexandrovskaya Prison]
@[Sofia Goldenhand] ally of @Kiroranke as "Comrade"
@[Sofia Goldenhand] ally of @Wilk as "Comrade"

@Asirpa located in %[Alexandrovskaya Prison]
@Kiroranke located in %[Alexandrovskaya Prison]
@[Ogata Hyakunosuke] located in %[Alexandrovskaya Prison]
@[Shiraishi Yoshitake] located in %[Alexandrovskaya Prison]
@[Sugimoto Saichi] located in %[Alexandrovskaya Prison]
@[Tanigaki Genjirou] located in %[Alexandrovskaya Prison]
@[Tsukishima Hajime] located in %[Alexandrovskaya Prison]
@[Koito Otonoshin] located in %[Alexandrovskaya Prison]

212: "Reunion on the Drift Ice & Fall of Kiroranke"
@[Sofia Goldenhand].status = Alive
@[Tsukishima Hajime] defeated @Kiroranke as "Duel"
@Kiroranke.status = Deceased
@Asirpa wounded @[Ogata Hyakunosuke] as "Arrow"
@[Ogata Hyakunosuke] enemy of @Asirpa as "Hunter"
!"Alexandrovskaya Breakout & Ice Floe Reunion" @[Sugimoto Saichi] @Asirpa @[Shiraishi Yoshitake] @Kiroranke @[Ogata Hyakunosuke] @[Sofia Goldenhand] at %[Alexandrovskaya Prison]
!"Alexandrovskaya Breakout & Ice Floe Reunion".outcome = "Kiroranke dies after freeing Sofia; Asirpa accidentally shoots Ogata's eye before reuniting with Sugimoto and Shiraishi"
QUOTE(@Asirpa, "I remember now—the key to the gold was never just the map, it was my Ainu name!")

225: "Return to Hokkaido — Boutarou the Pirate & Central Spies"
@[Sugimoto Saichi] located in %Sapporo
@Asirpa located in %Sapporo
@[Shiraishi Yoshitake] located in %Sapporo
@[Tanigaki Genjirou] located in %[Asirpa's Kotan]
@Inkarmat located in %[Asirpa's Kotan]
@[Tanigaki Genjirou] family of @Inkarmat as "Married"

@[Boutarou the Pirate]: "Charismatic amphibious outlaw who dreams of using the Ainu gold to buy a southern island kingdom of his own"
@[Boutarou the Pirate].status = Alive
@[Boutarou the Pirate].role = "Drowned-Breath Outlaw"
@[Boutarou the Pirate].skin_status = "Tattooed (Alive)"
@[Boutarou the Pirate].combat_tier = Elite
@[Boutarou the Pirate].heritage = &Wajin
@[Boutarou the Pirate].skills += "Underwater Breath-Holding"
@[Boutarou the Pirate] +#[Abashiri Convicts] as "Convict"
@[Boutarou the Pirate] located in %Sapporo
@[Boutarou the Pirate] ally of @[Shiraishi Yoshitake] as "Temporary Truce"

@[Kikuta Mokutarou]: "Seasoned 7th Division Special Duty Sergeant secretly reporting to Central Tokyo high command while carrying a fatherly fondness for Sugimoto"
@[Kikuta Mokutarou].status = Alive
@[Kikuta Mokutarou].role = "7th Division Sergeant · Central Agent"
@[Kikuta Mokutarou].combat_tier = Elite
@[Kikuta Mokutarou].heritage = &Wajin
@[Kikuta Mokutarou] +#[7th Division] as "Officer"
@[Kikuta Mokutarou] +#[Central Government] as "Scout"
@[Kikuta Mokutarou] located in %Sapporo

@[Ariko Rikimatsu]: "Conflict-torn Ainu soldier in the 7th Division acting as double agent between Tsurumi and Hijikata"
@[Ariko Rikimatsu].status = Alive
@[Ariko Rikimatsu].role = "Ainu Double Agent"
@[Ariko Rikimatsu].combat_tier = Veteran
@[Ariko Rikimatsu].heritage = &Ainu
@[Ariko Rikimatsu] +#[7th Division] as "Scout"
@[Ariko Rikimatsu] +#[Hijikata Faction] as "Scout"
@[Ariko Rikimatsu] located in %Sapporo

264: "Sapporo Beer Factory Showdown"
@[Tsurumi Tokushirou] located in %Sapporo
@[Hijikata Toshizou] located in %Sapporo
@[Ushiyama Tatsuuma] located in %Sapporo
@[Tsukishima Hajime] located in %Sapporo
@[Koito Otonoshin] located in %Sapporo
@[Usami Tokishige] located in %Sapporo
@[Kano Ienaga].status = Deceased
@[Usami Tokishige].status = Deceased
@[Boutarou the Pirate].status = Deceased
@[Boutarou the Pirate].skin_status = "Skin Claimed"
!"Battle of Sapporo Beer Factory" @[Sugimoto Saichi] @Asirpa @[Tsurumi Tokushirou] @[Hijikata Toshizou] @[Ushiyama Tatsuuma] @[Koito Otonoshin] @[Boutarou the Pirate] at %Sapporo
!"Battle of Sapporo Beer Factory".outcome = "Three-way nighttime clash amid burning breweries; Tsurumi abducts Asirpa while Hijikata captures the remaining skins"

280: "The Decryption Key & Tsurumi's Confession"
?[Decryption Key to the Skins].status = Solved
?[Decryption Key to the Skins].answer = "Folded along the stitched lines using Asirpa's true Ainu name and Wilk's riddle, the 24 skins reveal the land deed hidden inside Goryokaku's well"
?[Tsurumi's True Objective].status = Solved
?[Tsurumi's True Objective].answer = "Beneath his imperial ambitions lies grief for his wife Fina and daughter Olga—killed in Russia in an ambush tied to Wilk"
€[24 Tattooed Skins].status = Decoded
?[Location of the Ainu Gold].status = Solved
?[Location of the Ainu Gold].answer = "Buried in the deep central well of Goryokaku Star Fort in Hakodate — along with the Meiji land deed to Hokkaido"

288: "Siege of Goryokaku Star Fort"
@[Sugimoto Saichi] located in %[Goryokaku Star Fort]
@Asirpa located in %[Goryokaku Star Fort]
@[Shiraishi Yoshitake] located in %[Goryokaku Star Fort]
@[Hijikata Toshizou] located in %[Goryokaku Star Fort]
@[Ushiyama Tatsuuma] located in %[Goryokaku Star Fort]
@[Nagakura Shinpachi] located in %[Goryokaku Star Fort]
@[Tsurumi Tokushirou] located in %[Goryokaku Star Fort]
@[Tsukishima Hajime] located in %[Goryokaku Star Fort]
@[Koito Otonoshin] located in %[Goryokaku Star Fort]
@[Ogata Hyakunosuke] located in %[Goryokaku Star Fort]
@[Ogata Hyakunosuke] +#[Hijikata Faction] as "Sniper"
@Vasily located in %[Goryokaku Star Fort]
@[Sofia Goldenhand] located in %[Goryokaku Star Fort]

@[Kikuta Mokutarou].status = Deceased
@[Sofia Goldenhand].status = Deceased
@[Nikaidou Kouhei].status = Deceased
@[Hijikata Toshizou].status = Deceased
!"Siege of Goryokaku Star Fort" @[Sugimoto Saichi] @Asirpa @[Hijikata Toshizou] @[Tsurumi Tokushirou] @[Ogata Hyakunosuke] @Vasily at %[Goryokaku Star Fort]
!"Siege of Goryokaku Star Fort".outcome = "All factions collide inside the pentagonal star fort; Hijikata falls in a final blazing duel, and the gold is seized aboard an armored steam train"
QUOTE(@[Hijikata Toshizou], "This is where the Shinsengumi ends—with no regrets.")

305: "The Runaway Steam Locomotive & Final Reckoning"
@[Sugimoto Saichi] located in %[Hakodate Harbor]
@Asirpa located in %[Hakodate Harbor]
@[Shiraishi Yoshitake] located in %[Hakodate Harbor]
@[Tsurumi Tokushirou] located in %[Hakodate Harbor]
@[Ogata Hyakunosuke] located in %[Hakodate Harbor]
@[Ushiyama Tatsuuma] located in %[Hakodate Harbor]
@[Koito Otonoshin] located in %[Hakodate Harbor]
@[Tsukishima Hajime] located in %[Hakodate Harbor]

@[Ushiyama Tatsuuma].status = Deceased
@[Ogata Hyakunosuke] -#[Hijikata Faction]
@[Ogata Hyakunosuke].status = Deceased
@[Tsurumi Tokushirou].status = Missing
#[7th Division].status = Defeated
#[Hijikata Faction].status = Disbanded
#[Abashiri Convicts].status = Disbanded
€[Ainu Gold Hoard].status = Held
!"Runaway Steam Train Finale" @[Sugimoto Saichi] @Asirpa @[Tsurumi Tokushirou] @[Ogata Hyakunosuke] @[Ushiyama Tatsuuma] at %[Hakodate Harbor]
!"Runaway Steam Train Finale".outcome = "Sugimoto defeats Tsurumi atop the derailing locomotive; Ushiyama sacrifices himself shielding Asirpa; Ogata dies confronting his own guilt"

314: "Epilogue — A New Era for Ainu Mosir"
@[Sugimoto Saichi] located in %[Asirpa's Kotan]
@Asirpa located in %[Asirpa's Kotan]
@[Tanigaki Genjirou] located in %[Asirpa's Kotan]
@Inkarmat located in %[Asirpa's Kotan]
@[Koito Otonoshin] located in %Asahikawa
@[Tsukishima Hajime] located in %Asahikawa
@[Shiraishi Yoshitake].role = "King of a Southern Island"
@[Koito Otonoshin].role = "Commander of the 7th Division"
@Umeko.role = "Restored Sight · Living in Peace"
QUOTE(@[Sugimoto Saichi], "Let's go home, Asirpa.")
`;

export function buildGoldenKamuyMaps(storyId: string, entries: Entry[]): StoryMap[] {
  const now = Date.now();
  const findId = (name: string) =>
    entries.find(
      (e) =>
        e.storyId === storyId &&
        e.deletedAt === null &&
        normalizeName(e.name) === normalizeName(name),
    )?.id;

  const hokkaidoMapId = createId('map');
  const abashiriMapId = createId('map');
  const goryokakuMapId = createId('map');

  // 1. Main World Map: Hokkaido & Southern Karafuto (1907–1908)
  const hokkaidoPins: StoryMapPin[] = [];
  const addHokkaidoTerritory = (
    name: string,
    x: number,
    y: number,
    polygon: Array<{ x: number; y: number }>,
    colorOverride: string,
    fillPattern: 'solid' | 'hatch' | 'dots',
    note: string,
  ) => {
    const entryId = findId(name);
    if (!entryId) return;
    hokkaidoPins.push({
      id: createId('pin'),
      entryId,
      kind: 'territory',
      x,
      y,
      polygon,
      colorOverride,
      fillPattern,
      note,
    });
  };

  addHokkaidoTerritory(
    'Karafuto',
    51,
    13,
    [
      { x: 45, y: 2 },
      { x: 56, y: 3 },
      { x: 58, y: 23 },
      { x: 52, y: 26 },
      { x: 45, y: 24 },
    ],
    '#0284C7',
    'hatch',
    'Frozen northern island of Sakhalin — theater of the Karafuto Expedition and Alexandrovskaya Prison.',
  );
  addHokkaidoTerritory(
    'Hokkaido',
    53,
    56,
    [
      { x: 44, y: 31 },
      { x: 55, y: 40 },
      { x: 71, y: 46 },
      { x: 70, y: 63 },
      { x: 56, y: 78 },
      { x: 45, y: 69 },
      { x: 41, y: 55 },
    ],
    '#B45309',
    'solid',
    'Ainu Mosir / Hokkaido — main island of the 24 Tattooed Skins gold hunt.',
  );

  const addHokkaidoPin = (
    name: string,
    x: number,
    y: number,
    opts?: {
      size?: 'sm' | 'md' | 'lg';
      colorOverride?: string;
      linkedMapId?: string;
      note?: string;
    },
  ) => {
    const entryId = findId(name);
    if (!entryId) return;
    hokkaidoPins.push({
      id: createId('pin'),
      entryId,
      kind: 'point',
      x,
      y,
      size: opts?.size ?? 'md',
      colorOverride: opts?.colorOverride,
      linkedMapId: opts?.linkedMapId,
      note: opts?.note,
    });
  };

  addHokkaidoPin('Otaru', 41, 63, {
    size: 'md',
    colorOverride: '#B45309',
    note: 'Snowy western herring port where Sugimoto learns of the tattooed skins.',
  });
  addHokkaidoPin("Asirpa's Kotan", 40, 68, {
    size: 'md',
    colorOverride: '#0D9488',
    note: 'Home kotan of Asirpa and Huci in the forest hills south of Otaru.',
  });
  addHokkaidoPin('Sapporo', 45, 64, {
    size: 'lg',
    colorOverride: '#DC2626',
    note: 'Prefectural capital — Sapporo World Hotel & Sapporo Beer Factory showdown.',
  });
  addHokkaidoPin('Barato', 45, 59, {
    size: 'sm',
    colorOverride: '#6D28D9',
    note: 'Estuary hideout where Sugimoto and Hijikata forge their uneasy truce.',
  });
  addHokkaidoPin('Yubari', 50, 66, {
    size: 'sm',
    colorOverride: '#9F1239',
    note: 'Coal-mining town of Edogai Yasaku and his six forged skins.',
  });
  addHokkaidoPin('Asahikawa', 52, 51, {
    size: 'lg',
    colorOverride: '#1E3A8A',
    note: 'Central garrison headquarters of the Imperial Japanese Army 7th Division.',
  });
  addHokkaidoPin('Abashiri Prison', 63, 47, {
    size: 'lg',
    colorOverride: '#7F1D1D',
    linkedMapId: abashiriMapId,
    note: 'Five-wing maximum-security prison holding Noppera-bou — tap Open Map to inspect cellblocks.',
  });
  addHokkaidoPin('Akan', 62, 57, {
    size: 'sm',
    colorOverride: '#15803D',
    note: 'Volcanic highlands and lakeside kotans along the eastern route.',
  });
  addHokkaidoPin('Kushiro', 63, 64, {
    size: 'sm',
    colorOverride: '#0D9488',
    note: 'Foggy Pacific marshland port on the road to Abashiri.',
  });
  addHokkaidoPin('Wakkanai', 45, 33, {
    size: 'sm',
    colorOverride: '#0284C7',
    note: 'Northernmost staging point before crossing the frozen Soya Strait.',
  });
  addHokkaidoPin('Odomari', 54, 21, {
    size: 'sm',
    colorOverride: '#0284C7',
    note: 'Southern landing port in Japanese-held Karafuto.',
  });
  addHokkaidoPin('Toyohara', 51, 14, {
    size: 'md',
    colorOverride: '#4F46E5',
    note: 'Karafuto hub of stenka bare-knuckle bouts, the circus, and Vasily.',
  });
  addHokkaidoPin('Alexandrovskaya Prison', 48, 7, {
    size: 'lg',
    colorOverride: '#BE123C',
    note: 'Russian imperial fortress prison where Sofia Goldenhand is freed.',
  });
  addHokkaidoPin('Goryokaku Star Fort', 34, 82, {
    size: 'lg',
    colorOverride: '#D97706',
    linkedMapId: goryokakuMapId,
    note: 'Pentagonal fortress in Hakodate — site of the gold and final siege. Tap Open Map to zoom in.',
  });

  // 2. Detail Map: Abashiri Prison — Five-Wing Radial Cellblock
  const abashiriPins: StoryMapPin[] = [];
  const prisonId = findId('Abashiri Prison');
  if (prisonId) {
    abashiriPins.push({
      id: createId('pin'),
      entryId: prisonId,
      kind: 'territory',
      x: 54,
      y: 52,
      polygon: [
        { x: 29, y: 36 },
        { x: 56, y: 20 },
        { x: 81, y: 38 },
        { x: 75, y: 74 },
        { x: 47, y: 83 },
        { x: 31, y: 71 },
      ],
      colorOverride: '#7F1D1D',
      fillPattern: 'dots',
      borderStyle: 'dashed',
      note: 'Timber stockade perimeter of the five-wing radial penitentiary.',
    });
  }
  const addAbashiriPin = (name: string, x: number, y: number, colorOverride: string, note: string) => {
    const entryId = findId(name);
    if (!entryId) return;
    abashiriPins.push({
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
  addAbashiriPin(
    'Central Guard Rotunda',
    54,
    46,
    '#B45309',
    'Panopticon watch hub overseeing all five wooden cellblock spokes.',
  );
  addAbashiriPin(
    'East Solitary Wing',
    68,
    46,
    '#7C3AED',
    'High-security cellblock where Noppera-bou / Wilk is held before Ogata fires.',
  );
  addAbashiriPin(
    'Lake Abashiri Pier',
    17,
    75,
    '#0284C7',
    'Frozen lakeside pier bombarded by the 7th Division gunboat.',
  );

  // 3. Detail Map: Hakodate & Goryokaku Star Fort
  const goryokakuPins: StoryMapPin[] = [];
  const fortId = findId('Goryokaku Star Fort');
  if (fortId) {
    goryokakuPins.push({
      id: createId('pin'),
      entryId: fortId,
      kind: 'territory',
      x: 54,
      y: 42,
      polygon: [
        { x: 54, y: 15 },
        { x: 59, y: 32 },
        { x: 72, y: 33 },
        { x: 62, y: 45 },
        { x: 65, y: 64 },
        { x: 54, y: 54 },
        { x: 43, y: 64 },
        { x: 46, y: 45 },
        { x: 36, y: 33 },
        { x: 49, y: 32 },
      ],
      colorOverride: '#D97706',
      fillPattern: 'solid',
      note: 'Five-pointed moated earthen star bastion — final vault of the Ainu gold.',
    });
  }
  const addFortPin = (name: string, x: number, y: number, colorOverride: string, note: string) => {
    const entryId = findId(name);
    if (!entryId) return;
    goryokakuPins.push({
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
  addFortPin(
    'Central Magistrate Hall',
    54,
    41,
    '#B45309',
    'Heart of Goryokaku and location of the deep well hiding the Hokkaido deed and gold.',
  );
  addFortPin(
    'Hakodate Harbor',
    21,
    71,
    '#1E3A8A',
    'Southern anchorage and rail terminus of the runaway steam locomotive battle.',
  );

  return [
    {
      id: hokkaidoMapId,
      storyId,
      name: 'Hokkaido & Karafuto (1907–1908)',
      description:
        'Full theater of the Golden Kamuy expedition from Otaru and Abashiri to northern Karafuto and Hakodate.',
      imageDataUrl: GK_ASSETS.mapHokkaido,
      imageWidth: 1408,
      imageHeight: 768,
      pins: hokkaidoPins,
      sort: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: abashiriMapId,
      storyId,
      name: 'Abashiri Prison — Five-Wing Cellblock',
      description:
        'Architectural layout of Abashiri Prison, Lake Abashiri pier, and Noppera-bou’s solitary wing.',
      imageDataUrl: GK_ASSETS.mapAbashiri,
      imageWidth: 1408,
      imageHeight: 768,
      pins: abashiriPins,
      sort: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: goryokakuMapId,
      storyId,
      name: 'Hakodate & Goryokaku Star Fort',
      description:
        'Pentagonal star fortress, Magistrate Hall well, Hakodate Harbor, and the Meiji steam rail line.',
      imageDataUrl: GORYOKAKU_STAR_FORT_SVG,
      imageWidth: 1200,
      imageHeight: 800,
      pins: goryokakuPins,
      sort: 2,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];
}

/**
 * Seeds chapter-stamped character portraits (generated Meiji editorial portraits +
 * custom woodblock emblem portraits) plus a Story Cover Banner and matching PICTURE logs.
 */
export function buildGoldenKamuyMediaAndLogs(
  storyId: string,
  entries: Entry[],
  kinds: Kind[],
  startingSeq: number,
): {
  media: MediaItem[];
  logs: LogOp[];
  storyCoverMediaId: string;
} {
  const now = Date.now();
  const findEntry = (name: string) =>
    entries.find(
      (e) =>
        e.storyId === storyId &&
        e.deletedAt === null &&
        normalizeName(e.name) === normalizeName(name),
    );
  const charKind = kinds.find((k) => k.storyId === storyId && k.sigil === '@');

  const media: MediaItem[] = [];
  const logs: LogOp[] = [];
  let seq = startingSeq;

  // Story Cover Banner (uses the generated Meiji Hokkaido parchment map)
  const storyCoverMediaId = createId('med');
  media.push({
    id: storyCoverMediaId,
    storyId,
    entryId: '__story_cover__',
    chapter: 0,
    dataUrl: GK_ASSETS.mapHokkaido,
    mimeType: 'image/jpeg',
    width: 1408,
    height: 768,
    focalX: 52,
    focalY: 48,
    caption: 'Hokkaido & Karafuto Archival Map (1907)',
    createdAt: now,
    deletedAt: null,
  });

  const addPortrait = (
    entryName: string,
    chapter: number,
    dataUrl: string,
    caption: string,
    focalX = 50,
    focalY = 30,
  ) => {
    const entry = findEntry(entryName);
    if (!entry) return;
    const medId = createId('med');
    media.push({
      id: medId,
      storyId,
      entryId: entry.id,
      chapter,
      dataUrl,
      mimeType: dataUrl.startsWith('data:image/svg') ? 'image/svg+xml' : 'image/jpeg',
      width: 600,
      height: 800,
      focalX,
      focalY,
      caption,
      createdAt: now + seq,
      deletedAt: null,
    });
    seq += 1;
    const sigil = charKind?.sigil ?? '@';
    logs.push({
      id: createId('op'),
      storyId,
      batchId: 'gk_media_seed',
      statementId: createId('stmt'),
      chapter,
      seq,
      sub: 0,
      op: 'PICTURE',
      entryId: entry.id,
      targetId: null,
      payload: {
        mediaId: medId,
        text: caption,
        certainty: 'confirmed',
      },
      source: 'text',
      formulaText: `PICTURE(${sigil}[${entry.name}], "${caption}")`,
      createdAt: now + seq,
      editedAt: null,
      deletedAt: null,
    });
  };

  // High-res generated editorial portraits for the 4 flagship leads
  addPortrait(
    'Sugimoto Saichi',
    1,
    GK_ASSETS.portraitSugimoto,
    'Otaru Winter Coat · Immortal Sugimoto',
    50,
    28,
  );
  addPortrait(
    'Asirpa',
    1,
    GK_ASSETS.portraitAsirpa,
    'Ainu Attus Robe & Hunting Bow',
    50,
    24,
  );
  addPortrait(
    'Tsurumi Tokushirou',
    8,
    GK_ASSETS.portraitTsurumi,
    '7th Division Barracks · Ceramic Forehead Plate',
    50,
    28,
  );
  addPortrait(
    'Hijikata Toshizou',
    15,
    GK_ASSETS.portraitHijikata,
    'Demon Vice-Commander in Hokkaido Snow',
    50,
    26,
  );

  // Editorial woodblock monogram portraits for key supporting cast
  addPortrait(
    'Shiraishi Yoshitake',
    8,
    buildEditorialPortraitSvg({
      monogram: 'SY',
      epithet: 'Escape King',
      bgTop: '#1E293B',
      bgBottom: '#0F172A',
      accent: '#F59E0B',
      motif: 'key',
    }),
    'Abashiri Escape Artist Emblem',
    50,
    45,
  );
  addPortrait(
    'Ogata Hyakunosuke',
    8,
    buildEditorialPortraitSvg({
      monogram: 'OH',
      epithet: 'Wildcat Sniper',
      bgTop: '#1C1917',
      bgBottom: '#0C0A09',
      accent: '#E11D48',
      motif: 'rifle',
    }),
    'Type 30 Sharpshooter Emblem',
    50,
    45,
  );
  addPortrait(
    'Tanigaki Genjirou',
    8,
    buildEditorialPortraitSvg({
      monogram: 'TG',
      epithet: 'Matagi Hunter',
      bgTop: '#14532D',
      bgBottom: '#052E16',
      accent: '#FBBF24',
      motif: 'paw',
    }),
    'Akita Matagi Bear Hunter Emblem',
    50,
    45,
  );
  addPortrait(
    'Kiroranke',
    22,
    buildEditorialPortraitSvg({
      monogram: 'KR',
      epithet: 'Far-East Partisan',
      bgTop: '#1E1B4B',
      bgBottom: '#0F172A',
      accent: '#38BDF8',
      motif: 'compass',
    }),
    'Siberian Frontier Sapper Emblem',
    50,
    45,
  );
  addPortrait(
    'Ushiyama Tatsuuma',
    15,
    buildEditorialPortraitSvg({
      monogram: 'UT',
      epithet: 'The Undefeated',
      bgTop: '#451A03',
      bgBottom: '#1C1917',
      accent: '#FB923C',
      motif: 'star',
    }),
    'Judo Grandmaster Emblem',
    50,
    45,
  );
  addPortrait(
    'Koito Otonoshin',
    85,
    buildEditorialPortraitSvg({
      monogram: 'KO',
      epithet: 'Jigen-ryu Officer',
      bgTop: '#172554',
      bgBottom: '#0F172A',
      accent: '#60A5FA',
      motif: 'blade',
    }),
    '7th Division Second Lieutenant Emblem',
    50,
    45,
  );
  addPortrait(
    'Inkarmat',
    52,
    buildEditorialPortraitSvg({
      monogram: 'IK',
      epithet: 'Ainu Seer',
      bgTop: '#3B0764',
      bgBottom: '#1E1B4B',
      accent: '#C084FC',
      motif: 'fox',
    }),
    'White Fox Fortune-Teller Emblem',
    50,
    45,
  );
  addPortrait(
    'Boutarou the Pirate',
    225,
    buildEditorialPortraitSvg({
      monogram: 'BP',
      epithet: 'Pirate Outlaw',
      bgTop: '#0C4A6E',
      bgBottom: '#082F49',
      accent: '#38BDF8',
      motif: 'anchor',
    }),
    'Southern Island Outlaw Emblem',
    50,
    45,
  );

  return { media, logs, storyCoverMediaId };
}

/**
 * Builds 2 complete Folio Boards + Folders, Capture Presets, Saved Console Queries,
 * and Inbox Triage Notes tailored for Golden Kamuy.
 */
export function buildGoldenKamuyWorkspaceExtras(
  storyId: string,
  kinds: Kind[],
  relationTypes: RelationType[],
  entries: Entry[],
): {
  folioFolders: FolioFolder[];
  folioBoards: FolioBoard[];
  capturePresets: CapturePreset[];
  savedConsoleQueries: SavedConsoleQuery[];
  notes: NoteItem[];
} {
  const now = Date.now();
  const charKind = kinds.find((k) => k.sigil === '@');
  const factionKind = kinds.find((k) => k.sigil === '#');
  const itemKind = kinds.find((k) => k.sigil === '€');
  const loreKind = kinds.find((k) => k.sigil === '§');
  const memberRel = relationTypes.find((r) => r.phrases.includes('member of'));
  const locRel = relationTypes.find((r) => r.phrases.includes('located in'));
  const carriesRel = relationTypes.find((r) => r.phrases.includes('carries'));

  const folderId = createId('ffld');
  const folioFolders: FolioFolder[] = [
    {
      id: folderId,
      storyId,
      name: 'Hokkaido Intelligence',
      color: '#B45309',
      sort: 0,
      createdAt: now,
    },
  ];

  const charQuery = {
    ...DEFAULT_SCHEMA_QUERY,
    kindIds: charKind ? [charKind.id] : [],
  };
  const allQuery = { ...DEFAULT_SCHEMA_QUERY };

  const folioBoards: FolioBoard[] = [
    {
      id: createId('fbrd'),
      storyId,
      folderId,
      name: 'Gold Hunt Command Overview',
      description:
        'Live chapter-aware breakdown of cast survival, faction alignments, tattooed skin progress, and story cast growth.',
      pinned: true,
      crossFilterEnabled: true,
      createdAt: now,
      updatedAt: now,
      widgets: [
        {
          id: createId('fwgt'),
          type: 'kpi',
          title: 'Active Characters',
          subtitle: 'Visible up to current chapter',
          width: 'half',
          pinnedToOverview: true,
          query: charQuery,
          metric: { type: 'count' },
        },
        {
          id: createId('fwgt'),
          type: 'pie',
          title: 'Characters by Survival Status',
          subtitle: 'Scrub the Chapter Slider to watch casualties unfold',
          width: 'half',
          pinnedToOverview: true,
          query: charQuery,
          groupBy: { type: 'status' },
          metric: { type: 'count' },
        },
        {
          id: createId('fwgt'),
          type: 'bar',
          title: 'Tattooed Skin Tracking',
          subtitle: 'Skin status across all characters',
          width: 'half',
          query: charQuery,
          groupBy: { type: 'field', fieldId: 'skin_status' },
          metric: { type: 'count' },
        },
        {
          id: createId('fwgt'),
          type: 'donut',
          title: 'World Compendium by Kind',
          subtitle: 'Characters, factions, locations, skins, lore & events',
          width: 'half',
          query: allQuery,
          groupBy: { type: 'kind' },
          metric: { type: 'count' },
        },
        {
          id: createId('fwgt'),
          type: 'evolution',
          title: 'Story Discovery Growth (Ch 1–314)',
          subtitle: 'Cumulative entries introduced across the 12 arcs',
          width: 'full',
          query: allQuery,
          evolutionMode: 'cumulative_entries',
        },
      ],
    },
    {
      id: createId('fbrd'),
      storyId,
      folderId,
      name: 'Cast, Factions & Tattooed Skins Ledger',
      description:
        'Sortable spreadsheet of every character, their combat prowess, faction, location, and network centrality.',
      pinned: false,
      crossFilterEnabled: true,
      createdAt: now + 1,
      updatedAt: now + 1,
      widgets: [
        {
          id: createId('fwgt'),
          type: 'note',
          title: '24 Tattooed Skins Cipher Brief',
          width: 'full',
          query: allQuery,
          noteText:
            'Wilk (Noppera-bou) tattooed a split map across 24 Abashiri convicts. Tsurumi planted 6 Edogai forgeries in Yubari to disrupt rivals, while the true decryption key rested in Asirpa’s memory of her Ainu name—leading all factions to Goryokaku Star Fort in Hakodate.',
        },
        {
          id: createId('fwgt'),
          type: 'matrix',
          title: 'Combat Prowess × Survival Matrix',
          subtitle: 'Cross-tab of Character tier against current status',
          width: 'full',
          query: charQuery,
          groupBy: { type: 'field', fieldId: 'combat_tier' },
          secondaryGroupBy: { type: 'status' },
          metric: { type: 'count' },
        },
        {
          id: createId('fwgt'),
          type: 'leaderboard',
          title: 'Most Connected Figures',
          subtitle: 'Ranked by active relationship degree',
          width: 'half',
          query: charQuery,
          metric: { type: 'degree' },
          limit: 10,
        },
        {
          id: createId('fwgt'),
          type: 'hbar',
          title: 'Cast by Heritage / People',
          subtitle: 'Wajin, Ainu, Russian, and Karafuto origins',
          width: 'half',
          query: charQuery,
          groupBy: { type: 'field', fieldId: 'heritage' },
          metric: { type: 'count' },
        },
        {
          id: createId('fwgt'),
          type: 'ledger',
          title: 'Full Character & Skin Roster',
          width: 'full',
          query: charQuery,
          ledgerColumns: [
            { id: 'c_entry', kind: 'entry', label: 'Character' },
            { id: 'c_status', kind: 'status', label: 'Status' },
            { id: 'c_skin', kind: 'field', fieldId: 'skin_status', label: 'Tattooed Skin' },
            { id: 'c_tier', kind: 'field', fieldId: 'combat_tier', label: 'Prowess' },
            ...(memberRel
              ? [{ id: 'c_fac', kind: 'relation' as const, relationTypeId: memberRel.id, direction: 'out' as const, label: 'Faction' }]
              : []),
            ...(locRel
              ? [{ id: 'c_loc', kind: 'relation' as const, relationTypeId: locRel.id, direction: 'out' as const, label: 'Location' }]
              : []),
            { id: 'c_first', kind: 'first_seen', label: 'Debut' },
          ],
          ledgerSortBy: 'c_first',
          ledgerSortDir: 'asc',
        },
      ],
    },
  ];

  const convictsEntry = entries.find(
    (e) => e.storyId === storyId && normalizeName(e.name) === normalizeName('Abashiri Convicts'),
  );

  const capturePresets: CapturePreset[] = [
    {
      id: createId('cpr'),
      name: 'New Tattooed Convict',
      description: 'Quick-create an escaped Abashiri convict linked to the convicts group',
      color: '#9F1239',
      mode: 'new_entry',
      kindId: charKind?.id,
      defaultFields: {
        status: 'Alive',
        skin_status: 'Tattooed (Alive)',
        combat_tier: 'Veteran',
      },
      defaultConnections:
        memberRel && convictsEntry
          ? [{ relationTypeId: memberRel.id, targetEntryId: convictsEntry.id, role: 'Convict' }]
          : [],
    },
    {
      id: createId('cpr'),
      name: 'Expedition Roll Call',
      description: 'Mark everyone travelling together in the current chapter',
      color: '#0D9488',
      mode: 'multi_pick',
      filterKindId: charKind?.id ?? '',
      multiAction: 'present',
    },
    {
      id: createId('cpr'),
      name: 'Log Hinna Meal / Ainu Lore',
      description: 'Formula template to record an Ainu dish or cultural lesson',
      color: '#B45309',
      mode: 'formula',
      formulaTemplate: '§{{DishName}}: "{{Description}}"\n§{{DishName}}.category = "Cuisine (Hinna)"\n@Asirpa taught §{{DishName}} as "Cook"',
    },
  ];

  const savedConsoleQueries: SavedConsoleQuery[] = [
    {
      id: createId('scq'),
      name: 'Shortest path: Sugimoto → Sofia',
      prompt: 'path from Sugimoto Saichi to Sofia Goldenhand',
      pinned: true,
      createdAt: now,
    },
    {
      id: createId('scq'),
      name: 'Most central characters',
      prompt: 'most central characters',
      pinned: true,
      createdAt: now + 1,
    },
    {
      id: createId('scq'),
      name: 'Abashiri Raid diff (Ch 115 → 140)',
      prompt: 'diff 115 to 140',
      pinned: false,
      createdAt: now + 2,
    },
    {
      id: createId('scq'),
      name: 'Build Faction Breakdown Chart',
      prompt: 'folio bar of characters by combat_tier in board "Gold Hunt Command Overview"',
      pinned: false,
      createdAt: now + 3,
    },
  ];

  // Seed 2 realistic Inbox Triage Notes with @/%/€ mentions
  const findEntId = (name: string) =>
    entries.find((e) => e.storyId === storyId && normalizeName(e.name) === normalizeName(name))?.id;

  const note1 =
    'Double-check how @[Ogata Hyakunosuke] shifts allegiance from #[7th Division] to #[Hijikata Faction] to #[Sugimoto Party] before the %[Abashiri Prison] ambush.';
  const note2 =
    'Add extra Ainu cooking quotes from @Asirpa about §Chitatap and §Ohaw during the %Karafuto winter trek.';

  const notes: NoteItem[] = [
    {
      id: createId('note'),
      storyId,
      chapter: 138,
      text: note1,
      source: 'quick',
      sourceApp: 'Reader',
      status: 'inbox',
      mentionEntryIds: extractNoteMentions(note1, kinds)
        .map((m) => findEntId(m.rawName))
        .filter((id): id is string => Boolean(id)),
      createdAt: now - 5400_000,
      processedAt: null,
      deletedAt: null,
    },
    {
      id: createId('note'),
      storyId,
      chapter: 165,
      text: note2,
      source: 'selection',
      sourceApp: 'Reader',
      status: 'inbox',
      mentionEntryIds: extractNoteMentions(note2, kinds)
        .map((m) => findEntId(m.rawName))
        .filter((id): id is string => Boolean(id)),
      createdAt: now - 2100_000,
      processedAt: null,
      deletedAt: null,
    },
  ];

  // Reference unused locals softly if needed
  void factionKind;
  void itemKind;
  void loreKind;
  void carriesRel;

  return {
    folioFolders,
    folioBoards,
    capturePresets,
    savedConsoleQueries,
    notes,
  };
}
