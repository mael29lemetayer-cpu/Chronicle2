/**
 * Three Interconnected Crisp Inline-SVG Atlas Maps for Lord of the Mysteries Book 1:
 *  1. World Map: Northern & Southern Continents, Five Seas & Forsaken Land of the Gods
 *  2. Backlund — Land of Hope (7 Borough Territories & Major Landmarks)
 *  3. Tingen City — Volume 1 Map (Iron Cross Street to Chanis Gate)
 * Zero external image URLs.
 */
import type { Entry, StoryMap, StoryMapPin } from '../../types/chronicle';
import { createId, normalizeName } from '../../engine/normalize';

const encodeSvg = (svg: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;

export const LOTM_WORLD_MAP_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <linearGradient id="oceanGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#172538"/>
      <stop offset="55%" stop-color="#1f344d"/>
      <stop offset="100%" stop-color="#142233"/>
    </linearGradient>
    <linearGradient id="northLand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#efe3c8"/>
      <stop offset="100%" stop-color="#d8c39b"/>
    </linearGradient>
    <linearGradient id="southLand" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#dfc89f"/>
      <stop offset="100%" stop-color="#c3a575"/>
    </linearGradient>
    <linearGradient id="forsakenLand" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3a3347"/>
      <stop offset="100%" stop-color="#221d2d"/>
    </linearGradient>
    <linearGradient id="fogVeil" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#94a3b8" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#94a3b8" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="800" fill="url(#oceanGrad)"/>

  <!-- Subtle cartographic grid -->
  <g stroke="#64748b" stroke-width="0.6" opacity="0.22">
    <line x1="0" y1="200" x2="1200" y2="200"/>
    <line x1="0" y1="400" x2="1200" y2="400"/>
    <line x1="0" y1="600" x2="1200" y2="600"/>
    <line x1="240" y1="0" x2="240" y2="800"/>
    <line x1="480" y1="0" x2="480" y2="800"/>
    <line x1="720" y1="0" x2="720" y2="800"/>
    <line x1="960" y1="0" x2="960" y2="800"/>
  </g>

  <!-- Fog Sea mist on far west -->
  <rect x="0" y="0" width="240" height="800" fill="url(#fogVeil)"/>

  <!-- Northern Continent -->
  <path d="M 210 130 C 260 95, 420 88, 560 112 C 635 128, 678 188, 668 258 C 655 322, 592 365, 520 382 C 445 402, 345 408, 274 378 C 218 352, 188 292, 194 222 C 198 175, 195 152, 210 130 Z"
        fill="url(#northLand)" stroke="#8b6f47" stroke-width="2.5"/>

  <!-- Hornacis Mountain Range ridge -->
  <path d="M 355 245 L 372 220 L 389 246 L 406 218 L 425 247 L 442 224 L 460 248"
        fill="none" stroke="#7c5d3a" stroke-width="2.4" stroke-linejoin="round"/>

  <!-- Southern Continent (Balam) -->
  <path d="M 272 486 C 342 465, 466 472, 548 510 C 602 538, 616 618, 578 686 C 534 745, 424 762, 340 732 C 276 708, 240 638, 248 560 C 252 518, 256 496, 272 486 Z"
        fill="url(#southLand)" stroke="#7c5d3a" stroke-width="2.5"/>

  <!-- Sonia Island & Rorsted Archipelago -->
  <ellipse cx="725" cy="398" rx="44" ry="24" fill="#d8c39b" stroke="#8b6f47" stroke-width="2"/>
  <circle cx="678" cy="462" r="16" fill="#d8c39b" stroke="#8b6f47" stroke-width="1.8"/>
  <circle cx="708" cy="482" r="11" fill="#d8c39b" stroke="#8b6f47" stroke-width="1.5"/>
  <circle cx="655" cy="492" r="9" fill="#d8c39b" stroke="#8b6f47" stroke-width="1.4"/>

  <!-- Primitive Island (Fog Sea) -->
  <circle cx="115" cy="395" r="15" fill="#cbd5e1" fill-opacity="0.7" stroke="#94a3b8" stroke-width="1.6"/>

  <!-- Forsaken Land of the Gods (Eastern Continent - Dark & Lightning-Scarred) -->
  <path d="M 858 145 C 930 112, 1068 118, 1138 178 C 1175 232, 1174 445, 1136 565 C 1094 646, 976 668, 892 612 C 845 572, 825 462, 836 335 C 842 238, 834 176, 858 145 Z"
        fill="url(#forsakenLand)" stroke="#6366f1" stroke-width="2.5" stroke-dasharray="6,4"/>

  <!-- Storm barrier wall along Sea of Ruins -->
  <path d="M 806 130 C 792 280, 792 480, 814 640" fill="none" stroke="#818cf8" stroke-width="2.2" stroke-dasharray="4,6" opacity="0.65"/>

  <!-- Sefirah Castle Halo (Top Center-Left) -->
  <ellipse cx="145" cy="145" rx="78" ry="44" fill="#e2e8f0" fill-opacity="0.14" stroke="#cbd5e1" stroke-width="1.8" stroke-dasharray="5,4"/>
  <text x="145" y="135" text-anchor="middle" font-family="Georgia, serif" font-size="13" fill="#e2e8f0" letter-spacing="1.5">GRAY FOG</text>
  <text x="145" y="153" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#cbd5e1" opacity="0.85">Sefirah Castle</text>

  <!-- Western Continent Seal Indicator (Bottom Left) -->
  <rect x="42" y="646" width="154" height="66" rx="10" fill="#1e293b" fill-opacity="0.82" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="5,3"/>
  <text x="119" y="673" text-anchor="middle" font-family="Georgia, serif" font-size="12" font-weight="700" fill="#fcd34d">WESTERN CONTINENT</text>
  <text x="119" y="692" text-anchor="middle" font-family="Georgia, serif" font-size="10.5" fill="#cbd5e1">Sealed Barrier (7 Sefirot)</text>

  <!-- Sea Labels -->
  <text x="116" y="295" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-style="italic" fill="#94a3b8">Fog Sea</text>
  <text x="580" y="92" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-style="italic" fill="#94a3b8">Sunya Sea</text>
  <text x="720" y="330" text-anchor="middle" font-family="Georgia, serif" font-size="16" font-style="italic" fill="#93c5fd">Sonia Sea</text>
  <text x="455" y="445" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-style="italic" fill="#93c5fd">Berserk Sea</text>
  <text x="772" y="566" text-anchor="middle" font-family="Georgia, serif" font-size="13" font-style="italic" fill="#a5b4fc">Sea of Ruins</text>

  <!-- Continent Headers -->
  <text x="440" y="160" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#5c4226" letter-spacing="2" opacity="0.72">NORTHERN CONTINENT</text>
  <text x="424" y="608" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#5c4226" letter-spacing="2" opacity="0.72">SOUTHERN CONTINENT</text>
  <text x="1002" y="205" text-anchor="middle" font-family="Georgia, serif" font-size="13" font-weight="700" fill="#c7d2fe" letter-spacing="1.6">FORSAKEN LAND</text>
  <text x="1002" y="224" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#a5b4fc" letter-spacing="1.4">OF THE GODS</text>

  <!-- Title Cartouche -->
  <rect x="24" y="24" width="1152" height="752" rx="14" fill="none" stroke="#94a3b8" stroke-width="1.8" opacity="0.35"/>
  <rect x="815" y="688" width="340" height="68" rx="10" fill="#0f172a" fill-opacity="0.88" stroke="#6366f1" stroke-width="1.4"/>
  <text x="835" y="716" font-family="Georgia, serif" font-size="19" font-weight="700" fill="#f8fafc">Fifth Epoch World Atlas</text>
  <text x="835" y="738" font-family="Georgia, serif" font-size="12" fill="#94a3b8">Lord of the Mysteries — Book 1 (Ch 1–1394)</text>
</svg>
`);

export const BACKLUND_MAP_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <linearGradient id="paperBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f6efe2"/>
      <stop offset="100%" stop-color="#e7dbc5"/>
    </linearGradient>
    <linearGradient id="tussockRiver" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#3b6e8c"/>
      <stop offset="100%" stop-color="#285069"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="800" fill="url(#paperBg)"/>

  <!-- Subtle street blocks -->
  <g stroke="#b8a586" stroke-width="1" opacity="0.45">
    <line x1="120" y1="140" x2="1080" y2="140"/>
    <line x1="120" y1="260" x2="1080" y2="260"/>
    <line x1="120" y1="380" x2="1080" y2="380"/>
    <line x1="120" y1="520" x2="1080" y2="520"/>
    <line x1="120" y1="640" x2="1080" y2="640"/>
    <line x1="250" y1="90" x2="250" y2="720"/>
    <line x1="450" y1="90" x2="450" y2="720"/>
    <line x1="650" y1="90" x2="650" y2="720"/>
    <line x1="850" y1="90" x2="850" y2="720"/>
  </g>

  <!-- Tussock River winding west-to-east -->
  <path d="M 40 470 C 210 440, 360 510, 560 478 C 740 448, 920 512, 1160 486"
        fill="none" stroke="url(#tussockRiver)" stroke-width="44" stroke-linecap="round"/>
  <text x="580" y="484" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-style="italic" fill="#e0f2fe" letter-spacing="3">TUSSOCK RIVER</text>

  <!-- Backlund Bridge -->
  <rect x="615" y="444" width="38" height="66" rx="4" fill="#92400e" stroke="#451a03" stroke-width="2"/>

  <!-- Borough Labels -->
  <text x="275" y="210" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#4f46e5" opacity="0.65">EMPRESS BOROUGH</text>
  <text x="530" y="210" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#7c3aed" opacity="0.65">HILLSTON BOROUGH</text>
  <text x="275" y="375" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#1d4ed8" opacity="0.65">WEST BOROUGH</text>
  <text x="795" y="245" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#0d9488" opacity="0.65">CHERWOOD BOROUGH</text>
  <text x="640" y="568" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#b45309" opacity="0.72">BACKLUND BRIDGE AREA</text>
  <text x="955" y="375" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#991b1b" opacity="0.65">EAST BOROUGH</text>
  <text x="395" y="645" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#475569" opacity="0.68">ST. GEORGE BOROUGH</text>

  <!-- Frame & Title -->
  <rect x="24" y="24" width="1152" height="752" rx="14" fill="none" stroke="#785a32" stroke-width="2.4" opacity="0.55"/>
  <rect x="44" y="42" width="380" height="66" rx="10" fill="#fbf6e9" fill-opacity="0.94" stroke="#8b6f47" stroke-width="1.5"/>
  <text x="62" y="71" font-family="Georgia, serif" font-size="22" font-weight="700" fill="#3f2a15">Backlund — Land of Hope</text>
  <text x="62" y="93" font-family="Georgia, serif" font-size="12" fill="#7c5c34">Capital of the Loen Kingdom · Seven Boroughs &amp; Key Landmarks</text>
</svg>
`);

export const TINGEN_MAP_SVG = encodeSvg(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">
  <defs>
    <linearGradient id="tingenBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f3eee3"/>
      <stop offset="100%" stop-color="#e2d9c8"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="800" fill="url(#tingenBg)"/>

  <!-- Khoy River curving along lower south -->
  <path d="M 40 640 C 310 595, 620 690, 1160 612"
        fill="none" stroke="#477a96" stroke-width="34" stroke-linecap="round"/>
  <text x="590" y="655" text-anchor="middle" font-family="Georgia, serif" font-size="13" font-style="italic" fill="#e0f2fe" letter-spacing="2.5">KHOY RIVER &amp; DOCKS</text>

  <!-- Main Tingen Avenues -->
  <g stroke="#a6957c" stroke-width="3" opacity="0.6">
    <line x1="160" y1="260" x2="1040" y2="260"/>
    <line x1="160" y1="430" x2="1040" y2="430"/>
    <line x1="360" y1="140" x2="360" y2="610"/>
    <line x1="680" y1="140" x2="680" y2="610"/>
  </g>

  <!-- District hints -->
  <text x="275" y="210" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#475569" opacity="0.65">UNIVERSITY QUARTER</text>
  <text x="530" y="340" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#4338ca" opacity="0.65">NORTH BOROUGH &amp; ZOUTELAND</text>
  <text x="895" y="355" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="700" fill="#92400e" opacity="0.65">LOWER TINGEN</text>

  <!-- Frame & Title -->
  <rect x="24" y="24" width="1152" height="752" rx="14" fill="none" stroke="#785a32" stroke-width="2.4" opacity="0.55"/>
  <rect x="44" y="42" width="375" height="66" rx="10" fill="#fbf6e9" fill-opacity="0.94" stroke="#8b6f47" stroke-width="1.5"/>
  <text x="62" y="71" font-family="Georgia, serif" font-size="22" font-weight="700" fill="#3f2a15">Tingen City — Awwa County</text>
  <text x="62" y="93" font-family="Georgia, serif" font-size="12" fill="#7c5c34">Volume 1: Clown · Where Klein’s Journey Began</text>
</svg>
`);

export function buildLotmBook1Maps(storyId: string, entries: Entry[]): StoryMap[] {
  const findId = (name: string): string | null =>
    entries.find(
      (e) =>
        e.storyId === storyId &&
        e.deletedAt === null &&
        normalizeName(e.name) === normalizeName(name),
    )?.id ?? null;

  const worldMapId = createId('map');
  const backlundMapId = createId('map');
  const tingenMapId = createId('map');
  const now = Date.now();

  const worldPins: StoryMapPin[] = [];
  const addTerritory = (
    list: StoryMapPin[],
    name: string,
    x: number,
    y: number,
    polygon: Array<{ x: number; y: number }>,
    colorOverride: string,
    note?: string,
  ) => {
    const entryId = findId(name);
    if (!entryId) return;
    list.push({
      id: createId('pin'),
      entryId,
      kind: 'territory',
      x,
      y,
      polygon,
      colorOverride,
      fillOpacity: 0.2,
      borderStyle: 'solid',
      note,
    });
  };
  const addPoint = (
    list: StoryMapPin[],
    name: string,
    x: number,
    y: number,
    opts?: { colorOverride?: string; size?: 'sm' | 'md' | 'lg'; linkedMapId?: string | null; note?: string },
  ) => {
    const entryId = findId(name);
    if (!entryId) return;
    list.push({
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

  // World Map Territories
  addTerritory(
    worldPins,
    'Loen Kingdom',
    45,
    24,
    [
      { x: 37, y: 15 },
      { x: 55, y: 16 },
      { x: 56, y: 31 },
      { x: 38, y: 30 },
    ],
    '#4F46E5',
    'Constitutional monarchy of House Augustus; home to Backlund and Tingen.',
  );
  addTerritory(
    worldPins,
    'Intis Republic',
    28,
    31,
    [
      { x: 18, y: 24 },
      { x: 37, y: 24 },
      { x: 38, y: 40 },
      { x: 20, y: 39 },
    ],
    '#D97706',
    'Industrial republic reshaped by Emperor Roselle Gustav.',
  );
  addTerritory(
    worldPins,
    'Feysac Empire',
    45,
    14,
    [
      { x: 25, y: 10 },
      { x: 55, y: 11 },
      { x: 54, y: 18 },
      { x: 26, y: 19 },
    ],
    '#DC2626',
    'Northern martial empire of the Einhorn dynasty and God of Combat.',
  );
  addTerritory(
    worldPins,
    'Feynapotter Kingdom',
    44,
    40,
    [
      { x: 34, y: 33 },
      { x: 52, y: 33 },
      { x: 50, y: 46 },
      { x: 33, y: 46 },
    ],
    '#16A34A',
    'Southern Northern-Continent kingdom devoted to Earth Mother.',
  );
  addTerritory(
    worldPins,
    'Southern Continent',
    36,
    76,
    [
      { x: 22, y: 61 },
      { x: 48, y: 63 },
      { x: 48, y: 90 },
      { x: 22, y: 88 },
    ],
    '#B45309',
    'East and West Balam — ancestral seat of the Fourth Epoch Death Empire.',
  );
  addTerritory(
    worldPins,
    'Forsaken Land of the Gods',
    84,
    47,
    [
      { x: 71, y: 18 },
      { x: 96, y: 22 },
      { x: 95, y: 74 },
      { x: 70, y: 74 },
    ],
    '#6366F1',
    'Eternal night continent where City of Silver, Moon City, Chernobyl, and Giant King’s Court endure.',
  );

  // World Map Linked Cities & Landmarks
  addPoint(worldPins, 'Backlund', 46, 26, {
    size: 'lg',
    colorOverride: '#4F46E5',
    linkedMapId: backlundMapId,
    note: 'Capital of Loen Kingdom — open detailed 7-borough Backlund map.',
  });
  addPoint(worldPins, 'Tingen', 49, 21, {
    size: 'md',
    colorOverride: '#0D9488',
    linkedMapId: tingenMapId,
    note: 'Awwa County university city — open detailed Volume 1 Tingen map.',
  });
  addPoint(worldPins, 'Pritz Harbor', 51, 29, {
    size: 'sm',
    colorOverride: '#2563EB',
    note: 'Loen naval port where Gehrman Sparrow departs for the Sonia Sea.',
  });
  addPoint(worldPins, 'Trier', 27, 32, {
    size: 'md',
    colorOverride: '#D97706',
    note: 'Capital of the Intis Republic.',
  });
  addPoint(worldPins, 'Hornacis Mountain Range', 35, 29, {
    size: 'md',
    colorOverride: '#7C3AED',
    note: 'Site of Nation of the Evernight, Antigonus, and The Fool’s Apotheosis.',
  });
  addPoint(worldPins, 'Utopia', 54, 24, {
    size: 'sm',
    colorOverride: '#9333EA',
    note: 'Marionette city built by Merlin Hermes for his Seq 1 ritual.',
  });
  addPoint(worldPins, 'Bayam', 57, 58, {
    size: 'lg',
    colorOverride: '#0EA5E9',
    note: 'Rorsted Archipelago port and headquarters of the Church of The Fool.',
  });
  addPoint(worldPins, 'Bansy Harbor', 61, 49, {
    size: 'sm',
    colorOverride: '#E11D48',
    note: 'Weather-cursed harbor tied to Red Angel Medici.',
  });
  addPoint(worldPins, 'Primitive Island', 10, 49, {
    size: 'sm',
    colorOverride: '#F59E0B',
    note: 'Fog Sea island hiding Emperor Roselle’s corrupted Black Emperor Mausoleum.',
  });
  addPoint(worldPins, 'City of Silver', 81, 36, {
    size: 'md',
    colorOverride: '#FACC15',
    note: 'Derrick Berg’s homeland enduring 2,500 years of darkness.',
  });
  addPoint(worldPins, 'Moon City', 87, 47, {
    size: 'md',
    colorOverride: '#A855F7',
    note: 'Resilient survivor city near the Giant King’s Court.',
  });
  addPoint(worldPins, 'Giant King\'s Court', 91, 56, {
    size: 'lg',
    colorOverride: '#F97316',
    note: 'Frozen sunset citadel housing Dark Angel Sasrir and the exit to the Sonia Sea.',
  });
  addPoint(worldPins, 'Chernobyl', 78, 59, {
    size: 'md',
    colorOverride: '#EF4444',
    note: 'First Epoch ruin revealing the world is post-apocalyptic Earth.',
  });
  addPoint(worldPins, 'Sefirah Castle', 12, 18, {
    size: 'lg',
    colorOverride: '#6366F1',
    note: 'Above the Gray Fog — seat of Mr. Fool and the Tarot Club.',
  });
  addPoint(worldPins, 'Western Continent', 10, 85, {
    size: 'md',
    colorOverride: '#F59E0B',
    note: 'Sealed behind the barrier; Alger’s Book 1 epilogue voyage destination.',
  });

  // Backlund Detail Map
  const backlundPins: StoryMapPin[] = [];
  addTerritory(
    backlundPins,
    'Empress Borough',
    23,
    25,
    [
      { x: 10, y: 16 },
      { x: 37, y: 16 },
      { x: 37, y: 36 },
      { x: 10, y: 36 },
    ],
    '#4F46E5',
    'Noble district housing 160 Böklund Street and Saint Samuel Cathedral.',
  );
  addTerritory(
    backlundPins,
    'Hillston Borough',
    45,
    26,
    [
      { x: 38, y: 16 },
      { x: 56, y: 16 },
      { x: 56, y: 37 },
      { x: 38, y: 37 },
    ],
    '#7C3AED',
    'Affluent scholarly and merchant borough.',
  );
  addTerritory(
    backlundPins,
    'West Borough',
    23,
    47,
    [
      { x: 10, y: 38 },
      { x: 38, y: 38 },
      { x: 38, y: 55 },
      { x: 10, y: 55 },
    ],
    '#2563EB',
    'Political heart containing Sovey Palace and Parliament.',
  );
  addTerritory(
    backlundPins,
    'Cherwood Borough',
    66,
    29,
    [
      { x: 57, y: 17 },
      { x: 76, y: 17 },
      { x: 76, y: 42 },
      { x: 57, y: 42 },
    ],
    '#0D9488',
    'Middle-class district containing 15 Minsk Street.',
  );
  addTerritory(
    backlundPins,
    'East Borough',
    82,
    44,
    [
      { x: 77, y: 28 },
      { x: 92, y: 28 },
      { x: 92, y: 56 },
      { x: 77, y: 56 },
    ],
    '#DC2626',
    'Soot-stained slums devastated by the Great Smog of Backlund.',
  );
  addTerritory(
    backlundPins,
    'Backlund Bridge Area',
    54,
    70,
    [
      { x: 44, y: 62 },
      { x: 68, y: 62 },
      { x: 68, y: 80 },
      { x: 44, y: 80 },
    ],
    '#D97706',
    'South-bank docks with Harvest Church and Bravehearts Bar.',
  );
  addTerritory(
    backlundPins,
    'St. George Borough',
    32,
    78,
    [
      { x: 18, y: 67 },
      { x: 43, y: 67 },
      { x: 43, y: 88 },
      { x: 18, y: 88 },
    ],
    '#64748B',
    'Southern trade and railway quarter.',
  );

  addPoint(backlundPins, '160 Böklund Street', 20, 29, {
    size: 'lg',
    colorOverride: '#4F46E5',
    note: 'Dwayne Dantès’s Empress Borough residence.',
  });
  addPoint(backlundPins, 'Saint Samuel Cathedral', 31, 24, {
    size: 'lg',
    colorOverride: '#6366F1',
    note: 'Evernight Backlund Archdiocese headquarters & Chanis Gate.',
  });
  addPoint(backlundPins, 'Sovey Palace', 21, 46, {
    size: 'md',
    colorOverride: '#CA8A04',
    note: 'Royal seat of King George III.',
  });
  addPoint(backlundPins, 'Backlund University', 33, 49, {
    size: 'sm',
    colorOverride: '#2563EB',
    note: 'Premier academic institution of Loen.',
  });
  addPoint(backlundPins, '15 Minsk Street', 65, 34, {
    size: 'lg',
    colorOverride: '#0D9488',
    note: 'Sherlock Moriarty’s detective home.',
  });
  addPoint(backlundPins, 'Harvest Church', 50, 72, {
    size: 'md',
    colorOverride: '#16A34A',
    note: 'Father Utravsky’s Earth Mother cathedral where Emlyn White works.',
  });
  addPoint(backlundPins, 'Bravehearts Bar', 60, 68, {
    size: 'md',
    colorOverride: '#9333EA',
    note: 'Underground Beyonder bar frequented by Sharron, Maric, and Kaspars.',
  });

  // Tingen Detail Map
  const tingenPins: StoryMapPin[] = [];
  addPoint(tingenPins, 'Khoy University', 23, 30, {
    size: 'lg',
    colorOverride: '#2563EB',
    note: 'Klein’s alma mater where Azik Eggers taught history.',
  });
  addPoint(tingenPins, 'Blackthorn Security Company', 46, 36, {
    size: 'lg',
    colorOverride: '#4F46E5',
    note: '36 Zouteland Street — Tingen Nighthawks headquarters.',
  });
  addPoint(tingenPins, 'Zouteland Street', 52, 41, {
    size: 'sm',
    colorOverride: '#6366F1',
    note: 'Central commercial avenue.',
  });
  addPoint(tingenPins, 'Saint Selena Cathedral', 38, 52, {
    size: 'lg',
    colorOverride: '#7C3AED',
    note: 'Site of the Chanis Gate and the Volume 1 climax.',
  });
  addPoint(tingenPins, 'Tingen Divination Club', 58, 30, {
    size: 'md',
    colorOverride: '#9333EA',
    note: 'Where Klein honed the Seer acting method.',
  });
  addPoint(tingenPins, 'Daffodil Street', 64, 48, {
    size: 'md',
    colorOverride: '#0D9488',
    note: '2 Daffodil Street — the Morettis’ brighter terraced home.',
  });
  addPoint(tingenPins, 'Iron Cross Street', 79, 44, {
    size: 'md',
    colorOverride: '#B45309',
    note: 'Working-class apartment where Zhou Mingrui first awakened.',
  });
  addPoint(tingenPins, 'Ray Bieber\'s Hideout', 83, 66, {
    size: 'sm',
    colorOverride: '#E11D48',
    note: 'Dockside warehouse where the Antigonus Notebook erupted.',
  });

  return [
    {
      id: worldMapId,
      storyId,
      name: 'Fifth Epoch World Atlas',
      description:
        'Northern & Southern Continents, Five Seas, Sefirah Castle, and Forsaken Land of the Gods. Tap Backlund or Tingen to zoom into city maps.',
      imageDataUrl: LOTM_WORLD_MAP_SVG,
      imageWidth: 1200,
      imageHeight: 800,
      pins: worldPins,
      sort: 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: backlundMapId,
      storyId,
      name: 'Backlund — Land of Hope',
      description: 'Seven Boroughs of the Loen capital from Empress Borough to Backlund Bridge Area.',
      imageDataUrl: BACKLUND_MAP_SVG,
      imageWidth: 1200,
      imageHeight: 800,
      pins: backlundPins,
      sort: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: tingenMapId,
      storyId,
      name: 'Tingen City — Volume 1 Map',
      description: 'Awwa County landmarks from Iron Cross Street and Khoy University to Chanis Gate.',
      imageDataUrl: TINGEN_MAP_SVG,
      imageWidth: 1200,
      imageHeight: 800,
      pins: tingenPins,
      sort: 2,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ];
}
