/**
 * Exhaustive Lord of the Mysteries Book 1 World Atlas, Factions, Sealed Artifacts,
 * Blasphemy Cards, Sefirot, and Mysticism Concepts (strictly Book 1, Ch 1–1394).
 */
import { buildPathwaysFormulaBlock } from './pathwaysData';

export const BOOK1_ARCS_AND_FOUNDATION_SCRIPT = `
ARC("Vol. 1: Clown", 1, 213)
ARC("Vol. 2: Faceless", 214, 482)
ARC("Vol. 3: Traveler", 483, 733)
ARC("Vol. 4: Undying", 734, 946)
ARC("Vol. 5: Red Priest", 947, 1150)
ARC("Vol. 6: Lightseeker", 1151, 1266)
ARC("Vol. 7: The Hanged Man", 1267, 1357)
ARC("Vol. 8: Fool", 1358, 1394)

Ch 1: "World Geography, Factions, Pathways & Laws"
CHAPTER("Crimson", summary: "Zhou Mingrui awakens in Klein Moretti's bullet-wounded body in Tingen City, stepping into a Victorian world of steam, secret organizations, 22 Beyonder Pathways, and slumbering gods.")

%[Northern Continent]: "Primary continent of the Fifth Epoch, home to the four great powers: Loen Kingdom, Intis Republic, Feysac Empire, and Feynapotter Kingdom."
%[Northern Continent].region = "Earth (Fifth Epoch)"
%[Northern Continent].loc_type = Continent

%[Southern Continent]: "Former territory of the Fourth Epoch Balam Empire, split into East and West Balam and heavily colonized by Northern powers."
%[Southern Continent].region = "Earth (Fifth Epoch)"
%[Southern Continent].loc_type = Continent

%[Western Continent]: "Mysterious continent sealed away behind an impassable barrier since the First Epoch; home to the remaining seven Sefirot."
%[Western Continent].region = "Earth (Sealed)"
%[Western Continent].loc_type = Continent

%[Forsaken Land of the Gods]: "The Eastern Continent cursed into eternal darkness and periodic lightning after the Third Epoch Cataclysm; home to City of Silver and Moon City."
%[Forsaken Land of the Gods].region = "Eastern Continent (Sealed)"
%[Forsaken Land of the Gods].loc_type = Continent

%[Sefirah Castle]: "Mysterious gray-fog domain above the Spirit World housing a grand palace, twenty-two high-backed crimson-starred chairs, and hanging transmigrator cocoons."
ALIAS(%[Sefirah Castle], "Above the Gray Fog")
%[Sefirah Castle].region = "Above the Spirit World"
%[Sefirah Castle].loc_type = "Mystical Realm"

%[Spirit World]: "Layered surreal realm overlapping reality, filled with spirit creatures, Seven Lights, and shortcuts for Travelers."
%[Spirit World].region = "Metaphysical Plane"
%[Spirit World].loc_type = "Mystical Realm"

%[Astral World]: "Highest symbolic plane of abstract authorities, True Deities' Divine Kingdoms, and the weakened World Barrier holding back Outer Deities."
%[Astral World].region = "Metaphysical Plane"
%[Astral World].loc_type = "Mystical Realm"

%[Abyss]: "Corrupted subterranean plane of devils, sulfur flames, and depravity tied to the Abyss Pathway."
%[Abyss].region = "Corrupted Plane"
%[Abyss].loc_type = "Mystical Realm"

%[Loen Kingdom]: "Steam-era constitutional monarchy in the northern Northern Continent, ruled by the Augustus royal family and backed by the Evernight and Storm Churches."
%[Loen Kingdom].region = "Northern Continent"
%[Loen Kingdom].loc_type = Kingdom
%[Loen Kingdom] located in %[Northern Continent]

%[Intis Republic]: "Powerful industrial republic southwest of Loen reshaped by Emperor Roselle Gustav; stronghold of Eternal Blazing Sun and Steam & Machinery."
%[Intis Republic].region = "Northern Continent"
%[Intis Republic].loc_type = Kingdom
%[Intis Republic] located in %[Northern Continent]

%[Feysac Empire]: "Cold northern martial empire ruled by the Einhorn royal family and backed by the Church of the God of Combat."
%[Feysac Empire].region = "Northern Continent"
%[Feysac Empire].loc_type = Kingdom
%[Feysac Empire] located in %[Northern Continent]

%[Feynapotter Kingdom]: "Fertile southern kingdom of the Northern Continent where the Church of Earth Mother reigns supreme."
%[Feynapotter Kingdom].region = "Northern Continent"
%[Feynapotter Kingdom].loc_type = Kingdom
%[Feynapotter Kingdom] located in %[Northern Continent]

%[Lenburg]: "Scholarly nation in the Northern Continent serving as the primary domain of the Church of the God of Knowledge and Wisdom."
%[Lenburg].region = "Northern Continent"
%[Lenburg].loc_type = Kingdom
%[Lenburg] located in %[Northern Continent]

%[Masin]: "Small Northern Continent nation aligned with the Church of Knowledge and Wisdom."
%[Masin].region = "Northern Continent"
%[Masin].loc_type = Kingdom
%[Masin] located in %[Northern Continent]

%[Segar]: "Small scholarly state neighboring Lenburg in the Northern Continent."
%[Segar].region = "Northern Continent"
%[Segar].loc_type = Kingdom
%[Segar] located in %[Northern Continent]

%Trier: "Historic capital of the Intis Republic, famed for Emperor Roselle's architectural legacy, steam industry, and deep underground catacombs from the Fourth Epoch."
%Trier.region = "Intis Republic"
%Trier.loc_type = City
%Trier located in %[Intis Republic]

%Backlund: "Capital of the Loen Kingdom and 'Land of Hope', a vast metropolis of five million people divided by the Tussock River into noble west and soot-choked east."
%Backlund.region = "Loen Kingdom"
%Backlund.loc_type = City
%Backlund located in %[Loen Kingdom]

%[Empress Borough]: "Opulent noble district of Backlund filled with aristocratic manors, gardens, and Saint Samuel Cathedral."
%[Empress Borough].region = "Backlund"
%[Empress Borough].loc_type = District
%[Empress Borough] located in %Backlund

%[Hillston Borough]: "Affluent upper-middle-class district of Backlund where affluent merchants and scholars reside."
%[Hillston Borough].region = "Backlund"
%[Hillston Borough].loc_type = District
%[Hillston Borough] located in %Backlund

%[West Borough]: "Political heart of Backlund containing Loen's Parliament, Sovey Palace, and noble townhouses."
%[West Borough].region = "Backlund"
%[West Borough].loc_type = District
%[West Borough] located in %Backlund

%[Cherwood Borough]: "Respectable middle-class borough of Backlund where Sherlock Moriarty opens his detective agency on Minsk Street."
%[Cherwood Borough].region = "Backlund"
%[Cherwood Borough].loc_type = District
%[Cherwood Borough] located in %Backlund

%[Backlund Bridge Area]: "Bustling working-class dockside zone bordering the Tussock River, home to Bravehearts Bar and Harvest Church."
%[Backlund Bridge Area].region = "Backlund"
%[Backlund Bridge Area].loc_type = District
%[Backlund Bridge Area] located in %Backlund

%[East Borough]: "Overcrowded, soot-stained slum district of Backlund ravaged by poverty and later the Great Smog of Backlund."
%[East Borough].region = "Backlund"
%[East Borough].loc_type = District
%[East Borough] located in %Backlund

%[St. George Borough]: "Southern commercial and harbor-linked district of Backlund bordering major rail lines."
%[St. George Borough].region = "Backlund"
%[St. George Borough].loc_type = District
%[St. George Borough] located in %Backlund

%[160 Böklund Street]: "Grand townhouse in Empress Borough rented by Klein's tycoon persona Dwayne Dantès."
%[160 Böklund Street].region = "Empress Borough, Backlund"
%[160 Böklund Street].loc_type = Building
%[160 Böklund Street] located in %[Empress Borough]

%[15 Minsk Street]: "Cozy two-story terraced house in Cherwood Borough serving as Sherlock Moriarty's detective residence."
%[15 Minsk Street].region = "Cherwood Borough, Backlund"
%[15 Minsk Street].loc_type = Building
%[15 Minsk Street] located in %[Cherwood Borough]

%[Saint Samuel Cathedral]: "Headquarters of the Church of the Evernight Goddess in Backlund, concealing a deep Chanis Gate vault."
%[Saint Samuel Cathedral].region = "Empress Borough, Backlund"
%[Saint Samuel Cathedral].loc_type = Building
%[Saint Samuel Cathedral] located in %[Empress Borough]

%[Harvest Church]: "Church of Earth Mother cathedral in Backlund Bridge Area run by Father Utravsky and Emlyn White."
%[Harvest Church].region = "Backlund Bridge Area, Backlund"
%[Harvest Church].loc_type = Building
%[Harvest Church] located in %[Backlund Bridge Area]

%[Bravehearts Bar]: "Dim underground tavern in Backlund Bridge Area where Beyonders trade secrets and Sharron meets clients."
%[Bravehearts Bar].region = "Backlund Bridge Area, Backlund"
%[Bravehearts Bar].loc_type = Building
%[Bravehearts Bar] located in %[Backlund Bridge Area]

%[Sovey Palace]: "Royal residence of King George III and the Augustus dynasty in Backlund's West Borough."
%[Sovey Palace].region = "West Borough, Backlund"
%[Sovey Palace].loc_type = Building
%[Sovey Palace] located in %[West Borough]

%[Backlund University]: "Premier academic institution of the Loen Kingdom in Backlund."
%[Backlund University].region = "West Borough, Backlund"
%[Backlund University].loc_type = Building
%[Backlund University] located in %[West Borough]

%Tingen: "Quiet university and industrial city in Awwa County, Loen Kingdom, where Klein Moretti awakens and joins the Nighthawks."
%Tingen.region = "Awwa County, Loen Kingdom"
%Tingen.loc_type = City
%Tingen located in %[Loen Kingdom]

%[Iron Cross Street]: "Working-class apartment row in lower Tingen where Klein, Benson, and Melissa live at the start of Volume 1."
%[Iron Cross Street].region = "Tingen City"
%[Iron Cross Street].loc_type = District
%[Iron Cross Street] located in %Tingen

%[Daffodil Street]: "Clean terraced residential street in Tingen where the Morettis move after Klein earns his Nighthawk salary."
%[Daffodil Street].region = "Tingen City"
%[Daffodil Street].loc_type = District
%[Daffodil Street] located in %Tingen

%[Blackthorn Security Company]: "Front office on Zouteland Street housing the Tingen City Nighthawks squad."
%[Blackthorn Security Company].region = "Tingen City"
%[Blackthorn Security Company].loc_type = Building
%[Blackthorn Security Company] located in %Tingen

%[Zouteland Street]: "Commercial street in Tingen housing Blackthorn Security Company and the local Evil Dragon Bar."
%[Zouteland Street].region = "Tingen City"
%[Zouteland Street].loc_type = District
%[Zouteland Street] located in %Tingen

%[Saint Selena Cathedral]: "Main Evernight cathedral in Tingen whose underground Chanis Gate seals Grade 2 and Grade 3 artifacts plus Saint Selena's Ashes."
%[Saint Selena Cathedral].region = "Tingen City"
%[Saint Selena Cathedral].loc_type = Building
%[Saint Selena Cathedral] located in %Tingen

%[Khoy University]: "Prestigious university in Tingen where Klein Moretti graduated in History and Azik Eggers lectured."
%[Khoy University].region = "Tingen City"
%[Khoy University].loc_type = Building
%[Khoy University] located in %Tingen

%[Tingen Divination Club]: "Occult club in Tingen where Klein practices acting as a Seer and meets Madam Daly's former circles and fortune-seekers."
%[Tingen Divination Club].region = "Tingen City"
%[Tingen Divination Club].loc_type = Building
%[Tingen Divination Club] located in %Tingen

%[Ray Bieber's Hideout]: "Abandoned dockside warehouse in Tingen where Ray Bieber loses control over the Antigonus Family Notebook."
%[Ray Bieber's Hideout].region = "Tingen City"
%[Ray Bieber's Hideout].loc_type = Building
%[Ray Bieber's Hideout] located in %Tingen

%[Pritz Harbor]: "Major naval base and ocean port of the Loen Kingdom southeast of Backlund."
%[Pritz Harbor].region = "Loen Kingdom"
%[Pritz Harbor].loc_type = City
%[Pritz Harbor] located in %[Loen Kingdom]

%[Enmat Harbor]: "Port city in Awwa County near Tingen connecting sea routes to the Sonia Sea."
%[Enmat Harbor].region = "Loen Kingdom"
%[Enmat Harbor].loc_type = City
%[Enmat Harbor] located in %[Loen Kingdom]

%Constant: "Industrial city in Midseashire, Loen Kingdom, famed for coal mines and Azik's ancient memories."
%Constant.region = "Loen Kingdom"
%Constant.loc_type = City
%Constant located in %[Loen Kingdom]

%[Hornacis Mountain Range]: "Towering frost-shrouded mountain chain between Loen and Intis hiding the Nation of the Evernight and the Half-Fool Antigonus."
%[Hornacis Mountain Range].region = "Northern Continent"
%[Hornacis Mountain Range].loc_type = "Ruins / Forbidden"
%[Hornacis Mountain Range] located in %[Northern Continent]

%[Nation of the Evernight]: "Ancient ruined city atop Hornacis's main peak where Antigonus sat petrified upon the Fool's throne."
%[Nation of the Evernight].region = "Hornacis Mountain Range"
%[Nation of the Evernight].loc_type = "Ruins / Forbidden"
%[Nation of the Evernight] located in %[Hornacis Mountain Range]

%[East Balam]: "Eastern half of the Southern Continent colonized heavily by Loen and Intis, rife with Numinous Episcopate and Rose School plots."
%[East Balam].region = "Southern Continent"
%[East Balam].loc_type = Kingdom
%[East Balam] located in %[Southern Continent]

%[West Balam]: "Western region of the Southern Continent contested by imperial powers and local resistance forces."
%[West Balam].region = "Southern Continent"
%[West Balam].loc_type = Kingdom
%[West Balam] located in %[Southern Continent]

%[Desi Bay]: "Strategic colonial bay linking the Northern Continent's sea lanes to the Southern Continent."
%[Desi Bay].region = "Southern Continent"
%[Desi Bay].loc_type = Sea
%[Desi Bay] located in %[Southern Continent]

%[Sonia Sea]: "Vast eastern sea dotted with colonial islands, pirate lanes, and the Rorsted Archipelago."
%[Sonia Sea].region = "Five Seas"
%[Sonia Sea].loc_type = Sea

%[Berserk Sea]: "Treacherous tempest-wracked sea between the Northern and Southern Continents; site of ancient divine battles."
%[Berserk Sea].region = "Five Seas"
%[Berserk Sea].loc_type = Sea

%[Fog Sea]: "Mysterious fog-blanketed western ocean ruled by Queen Mystic Bernadette and hiding Primitive Island."
%[Fog Sea].region = "Five Seas"
%[Fog Sea].loc_type = Sea

%[Sunya Sea]: "Northern frigid sea bordering the Feysac Empire and treacherous pirate channels."
%[Sunya Sea].region = "Five Seas"
%[Sunya Sea].loc_type = Sea

%[Sea of Ruins]: "Cursed eastern waters bordering the edge of the Forsaken Land of the Gods, shrouded in storm and ancient divine remnants."
%[Sea of Ruins].region = "Five Seas"
%[Sea of Ruins].loc_type = Sea

%[Rorsted Archipelago]: "Colonial island chain in the Sonia Sea centered on Bayam; later becomes the seat of the Church of The Fool."
%[Rorsted Archipelago].region = "Sonia Sea"
%[Rorsted Archipelago].loc_type = Island
%[Rorsted Archipelago] located in %[Sonia Sea]

%Bayam: "City of Generosity and main port of the Rorsted Archipelago, base of the Sea God faith and later New City of Silver."
%Bayam.region = "Rorsted Archipelago"
%Bayam.loc_type = City
%Bayam located in %[Rorsted Archipelago]

%[Sonia Island]: "Prosperous island hub in the Sonia Sea famous for Damir Harbor and pirate trade."
%[Sonia Island].region = "Sonia Sea"
%[Sonia Island].loc_type = Island
%[Sonia Island] located in %[Sonia Sea]

%[Bansy Harbor]: "Eerie weather-locked harbor on Sonia Island concealing an ancient altar tied to the Red Angel Medici."
%[Bansy Harbor].region = "Sonia Island"
%[Bansy Harbor].loc_type = City
%[Bansy Harbor] located in %[Sonia Island]

%[Primitive Island]: "Uncharted island deep in the Fog Sea holding Emperor Roselle Gustav's corrupted Black Emperor Mausoleum."
%[Primitive Island].region = "Fog Sea"
%[Primitive Island].loc_type = Island
%[Primitive Island] located in %[Fog Sea]

%[City of Silver]: "Fortress-city of giant-blooded human survivors who endured over 2,500 years of darkness in the Forsaken Land of the Gods."
%[City of Silver].region = "Forsaken Land of the Gods"
%[City of Silver].loc_type = City
%[City of Silver] located in %[Forsaken Land of the Gods]

%[Moon City]: "Deformed yet resilient survivor settlement near the Giant King's Court saved by Gehrman Sparrow and led to the outside world."
%[Moon City].region = "Forsaken Land of the Gods"
%[Moon City].loc_type = City
%[Moon City] located in %[Forsaken Land of the Gods]

%[Giant King's Court]: "Frozen sunset citadel of the Second Epoch Giant King Aurmir, housing Dark Angel Sasrir's slumbering palace and the exit to the outside world."
%[Giant King's Court].region = "Forsaken Land of the Gods"
%[Giant King's Court].loc_type = "Ruins / Forbidden"
%[Giant King's Court] located in %[Forsaken Land of the Gods]

%Chernobyl: "Shattered First Epoch nuclear facility beneath the Forsaken Land of the Gods where Klein discovers the world is post-apocalyptic Earth."
%Chernobyl.region = "Forsaken Land of the Gods"
%Chernobyl.loc_type = "Ruins / Forbidden"
%Chernobyl located in %[Forsaken Land of the Gods]

%[Calderon City]: "Subterranean Spirit World city of undead and Spirit World Plunderers tied to the Death Pathway."
%[Calderon City].region = "Spirit World"
%[Calderon City].loc_type = "Mystical Realm"
%[Calderon City] located in %[Spirit World]

%[Groselle's Travels Book World]: "Living illusionary world inside the Grade 1 book created by Dragon of Imagination Ankewelt."
%[Groselle's Travels Book World].region = "Sealed Artifact Dimension"
%[Groselle's Travels Book World].loc_type = "Mystical Realm"

%Utopia: "Living marionette city built by Klein as Merlin Hermes on the Loen coast to complete his Sequence 1 Attendant of Mysteries ritual."
%Utopia.region = "Loen Kingdom"
%Utopia.loc_type = City
%Utopia located in %[Loen Kingdom]

%[Foggy Town]: "Concealed timeless town created by the Evernight Goddess in the Hornacis range, sealing Zaratul's relics and the Antigonus secrets."
%[Foggy Town].region = "Hornacis Mountain Range"
%[Foggy Town].loc_type = "Mystical Realm"
%[Foggy Town] located in %[Hornacis Mountain Range]

#[Tarot Club]: "Secret Monday gathering convened by Mr. Fool above the Gray Fog, whose members rise from low-sequence Beyonders into pivotal Demigods."
#[Tarot Club].alignment = Secret
#[Tarot Club].deity = "Mr. Fool"
#[Tarot Club].headquarters = %[Sefirah Castle]

#[Church of The Fool]: "New orthodox church born from the Sea God faith, City of Silver, and Moon City on the Rorsted Archipelago."
#[Church of The Fool].alignment = Orthodox
#[Church of The Fool].deity = "The Fool"
#[Church of The Fool].headquarters = %Bayam

#[Church of the Evernight Goddess]: "Dominant orthodox church of the Loen Kingdom upholding the Darkness Pathway, repose, and concealment."
#[Church of the Evernight Goddess].alignment = Orthodox
#[Church of the Evernight Goddess].deity = "Evernight Goddess"
#[Church of the Evernight Goddess].headquarters = %[Saint Samuel Cathedral]

#Nighthawks: "Elite Beyonder enforcement squads of the Church of the Evernight Goddess guarding cities and Chanis Gates."
#Nighthawks.alignment = Orthodox
#Nighthawks.deity = "Evernight Goddess"
#Nighthawks.headquarters = %[Blackthorn Security Company]
#Nighthawks member of #[Church of the Evernight Goddess]

#[Red Gloves]: "Mobile elite Nighthawk strike teams answering directly to the Holy Cathedral of Evernight."
#[Red Gloves].alignment = Orthodox
#[Red Gloves].deity = "Evernight Goddess"
#[Red Gloves].headquarters = %[Saint Samuel Cathedral]
#[Red Gloves] member of #[Church of the Evernight Goddess]

#[Church of the Lord of Storms]: "Maritime orthodox church controlling the Tyrant Pathway across Loen's coasts and the Five Seas."
#[Church of the Lord of Storms].alignment = Orthodox
#[Church of the Lord of Storms].deity = "Lord of Storms"
#[Church of the Lord of Storms].headquarters = %Backlund

#[Mandated Punishers]: "Zealous Beyonder enforcement arm of the Church of the Lord of Storms."
#[Mandated Punishers].alignment = Orthodox
#[Mandated Punishers].deity = "Lord of Storms"
#[Mandated Punishers].headquarters = %Backlund
#[Mandated Punishers] member of #[Church of the Lord of Storms]

#[Church of the God of Steam and Machinery]: "Industrial orthodox church governing the Paragon Pathway, artisans, and steam-era innovation."
#[Church of the God of Steam and Machinery].alignment = Orthodox
#[Church of the God of Steam and Machinery].deity = "God of Steam and Machinery"
#[Church of the God of Steam and Machinery].headquarters = %Backlund

#[Machinery Hivemind]: "Beyonder enforcement branch of the Church of Steam and Machinery fielding specialized mystical weaponry."
#[Machinery Hivemind].alignment = Orthodox
#[Machinery Hivemind].deity = "God of Steam and Machinery"
#[Machinery Hivemind].headquarters = %Backlund
#[Machinery Hivemind] member of #[Church of the God of Steam and Machinery]

#[Church of the Eternal Blazing Sun]: "Radiant orthodox church based in the Intis Republic governing the Sun Pathway and purification."
#[Church of the Eternal Blazing Sun].alignment = Orthodox
#[Church of the Eternal Blazing Sun].deity = "Eternal Blazing Sun"
#[Church of the Eternal Blazing Sun].headquarters = %Trier

#[Church of Earth Mother]: "Agrarian orthodox church dominant in Feynapotter Kingdom governing the Mother Pathway and Harvest Churches."
#[Church of Earth Mother].alignment = Orthodox
#[Church of Earth Mother].deity = "Earth Mother"
#[Church of Earth Mother].headquarters = %[Harvest Church]

#[Church of the God of Combat]: "Martial orthodox church of the Feysac Empire governing the Twilight Giant Pathway until its deity falls in the World War."
#[Church of the God of Combat].alignment = Orthodox
#[Church of the God of Combat].deity = "God of Combat"
#[Church of the God of Combat].headquarters = %[Feysac Empire]

#[Church of the God of Knowledge and Wisdom]: "Scholarly orthodox church centered in Lenburg governing the White Tower Pathway."
#[Church of the God of Knowledge and Wisdom].alignment = Orthodox
#[Church of the God of Knowledge and Wisdom].deity = "God of Knowledge and Wisdom"
#[Church of the God of Knowledge and Wisdom].headquarters = %Lenburg

#[Loen Royal Family]: "House Augustus, ruling constitutional monarchs of Loen holding the Black Emperor and Justiciar bloodline heritage."
#[Loen Royal Family].alignment = "Royal / State"
#[Loen Royal Family].deity = "House Augustus"
#[Loen Royal Family].headquarters = %[Sovey Palace]

#MI9: "Loen Kingdom's covert military intelligence agency staffed with Justiciar Pathway Beyonders."
#MI9.alignment = "Royal / State"
#MI9.deity = "Loen Crown"
#MI9.headquarters = %Backlund
#MI9 member of #[Loen Royal Family]

#[Loen Military]: "Royal army and ironclad fleet of the Loen Kingdom fighting Feysac and Intis during the World War."
#[Loen Military].alignment = "Royal / State"
#[Loen Military].deity = "Loen Crown"
#[Loen Military].headquarters = %[Pritz Harbor]
#[Loen Military] member of #[Loen Royal Family]

#[Secret Order]: "Ancient clandestine organization founded by the Zaratul family controlling the Fool Pathway."
#[Secret Order].alignment = Secret
#[Secret Order].deity = "Zaratul"
#[Secret Order].headquarters = %[Northern Continent]

#[Aurora Order]: "Fanatical cult worshipping the True Creator, staffed by Hanged Man Pathway Saints and Oracles."
#[Aurora Order].alignment = Evil
#[Aurora Order].deity = "True Creator"
#[Aurora Order].headquarters = %Backlund

#[Demoness Sect]: "Sinister secret sect worshipping the Primordial Demoness Cheek and orchestrating plagues and royal disasters."
#[Demoness Sect].alignment = Evil
#[Demoness Sect].deity = "Primordial Demoness"
#[Demoness Sect].headquarters = %Backlund

#[Psychology Alchemists]: "Clandestine society of Visionary Pathway Beyonders exploring the Mind World and quietly steered by Adam."
#[Psychology Alchemists].alignment = Secret
#[Psychology Alchemists].deity = "Mind World / Hermes"
#[Psychology Alchemists].headquarters = %Backlund

#[Moses Ascetic Order]: "Secret society of Hermit Pathway scholars corrupted by the living knowledge entity known as the Hidden Sage."
#[Moses Ascetic Order].alignment = Secret
#[Moses Ascetic Order].deity = "Hidden Sage"
#[Moses Ascetic Order].headquarters = %[Northern Continent]

#[Life School of Thought]: "Secret organization of Wheel of Fortune Beyonders split between Will Auceptin's allies and Ouroboros's faction."
#[Life School of Thought].alignment = Secret
#[Life School of Thought].deity = "Fate"
#[Life School of Thought].headquarters = %Backlund

#[Rose School of Thought]: "Ancient Chained Pathway organization split between the Indulgence faction worshipping Mother Tree of Desire and the Temperance faction."
#[Rose School of Thought].alignment = Evil
#[Rose School of Thought].deity = "Chained God / Mother Tree of Desire"
#[Rose School of Thought].headquarters = %[East Balam]

#[Numinous Episcopate]: "Southern Continent Death Pathway organization divided into Artificial Death and Royal factions seeking to revive Pale Death."
#[Numinous Episcopate].alignment = Secret
#[Numinous Episcopate].deity = "Death (Salinger)"
#[Numinous Episcopate].headquarters = %[East Balam]

#[Twilight Hermit Order]: "Ultra-secret cabal founded by Adam to steer world epochs and historical tides from behind the curtain."
#[Twilight Hermit Order].alignment = Secret
#[Twilight Hermit Order].deity = "Adam"
#[Twilight Hermit Order].headquarters = %[Northern Continent]

#[Element Dawn]: "Secret organization founded by Queen Mystic Bernadette Gustav to oppose the Hidden Sage and protect Mystery Pryers."
#[Element Dawn].alignment = Independent
#[Element Dawn].deity = "Bernadette Gustav"
#[Element Dawn].headquarters = %[Fog Sea]

#[Iron and Blood Cross Order]: "Secret Red Priest Pathway society in Intis dedicated to war, conspiracy, and reviving the Red Priest legacy."
#[Iron and Blood Cross Order].alignment = Secret
#[Iron and Blood Cross Order].deity = "Red Priest"
#[Iron and Blood Cross Order].headquarters = %Trier

#[Devil Family]: "Bloodlines of the Abyss Pathway—including the Nois and Beria families—hunted as abominations by Orthodox Churches."
#[Devil Family].alignment = Evil
#[Devil Family].deity = "Abyss"
#[Devil Family].headquarters = %[Northern Continent]

#[Abraham Family]: "Fallen Fourth Epoch angel clan of the Door Pathway cursed by Mr. Door's full-moon ravings until Klein breaks the curse."
#[Abraham Family].alignment = "Ancient / Hidden"
#[Abraham Family].deity = "Bethel Abraham (Mr. Door)"
#[Abraham Family].headquarters = %Backlund

#[Zoroast Family]: "Ancient Fourth Epoch angel family of the Error Pathway hunted nearly to extinction by Amon."
#[Zoroast Family].alignment = "Ancient / Hidden"
#[Zoroast Family].deity = "Pallez Zoroast"
#[Zoroast Family].headquarters = %Backlund

#[Antigonus Family]: "Destroyed Fourth Epoch Fool Pathway noble family linked to Hornacis Peak and the Antigonus Notebook."
#[Antigonus Family].alignment = "Ancient / Hidden"
#[Antigonus Family].deity = "Antigonus"
#[Antigonus Family].headquarters = %[Hornacis Mountain Range]

#[Tamara Family]: "Fourth Epoch Door Pathway noble clan surviving in secrecy across the Northern Continent."
#[Tamara Family].alignment = "Ancient / Hidden"
#[Tamara Family].deity = "Tamara Lineage"
#[Tamara Family].headquarters = %[Northern Continent]

#[Jacob Family]: "Ancient Error Pathway noble clan whose demigod remnants hid inside Backlund's noble circles."
#[Jacob Family].alignment = "Ancient / Hidden"
#[Jacob Family].deity = "Jacob Lineage"
#[Jacob Family].headquarters = %Backlund

#Sanguine: "Ancient aristocratic Moon Pathway race worshipping Ancestor Lilith and quietly dwelling across Backlund and Feynapotter."
#Sanguine.alignment = "Ancient / Hidden"
#Sanguine.deity = "Ancestress Lilith"
#Sanguine.headquarters = %Backlund

#[City of Silver Council]: "Six-Member Council governing the City of Silver through centuries of monster hunts and darkness."
#[City of Silver Council].alignment = Independent
#[City of Silver Council].deity = "The Fool (formerly Creator)"
#[City of Silver Council].headquarters = %[City of Silver]

#[Moon City Survivors]: "Resilient survivor community of Moon City rescued by Gehrman Sparrow and resettled on Rorsted Archipelago."
#[Moon City Survivors].alignment = Independent
#[Moon City Survivors].deity = "The Fool"
#[Moon City Survivors].headquarters = %[Moon City]

#[The Future Crew]: "Scholarly pirate crew aboard the flagship The Future led by Admiral of Stars Cattleya."
#[The Future Crew].alignment = Pirate
#[The Future Crew].deity = "Bernadette / Cattleya"
#[The Future Crew].headquarters = %[Sonia Sea]

#[Golden Dream Crew]: "Disciplined pirate crew of Rear Admiral Iceberg Edwina Edwards patrolling the Sonia Sea."
#[Golden Dream Crew].alignment = Pirate
#[Golden Dream Crew].deity = "Edwina Edwards"
#[Golden Dream Crew].headquarters = %[Sonia Sea]

#[Black Emperor Fleet]: "Mighty pirate armada commanded by King of the Five Seas Nast Solomon aboard the Black Emperor."
#[Black Emperor Fleet].alignment = Pirate
#[Black Emperor Fleet].deity = "Nast Solomon"
#[Black Emperor Fleet].headquarters = %[Sonia Sea]

#[Black Death Crew]: "Demoness-backed pirate fleet aboard the Black Death commanded by Rear Admiral Ailment Tracy."
#[Black Death Crew].alignment = Pirate
#[Black Death Crew].deity = "Demoness Sect"
#[Black Death Crew].headquarters = %[Sonia Sea]

#[Black Tulip Crew]: "Notorious undead pirate fleet of Admiral of Hell Ludwell backed by the Numinous Episcopate."
#[Black Tulip Crew].alignment = Pirate
#[Black Tulip Crew].deity = "Numinous Episcopate"
#[Black Tulip Crew].headquarters = %[Berserk Sea]

#[Crimson Rose Fleet]: "Bloodthirsty Rose School pirate crew commanded by Admiral of Blood Senor."
#[Crimson Rose Fleet].alignment = Pirate
#[Crimson Rose Fleet].deity = "Rose School of Thought"
#[Crimson Rose Fleet].headquarters = %[Sonia Sea]

${buildPathwaysFormulaBlock()}

~[Acting Method]: "Core secret of potion digestion: treat the Sequence title as a role and act out its essence to assimilate the Beyonder characteristic safely."
~[Acting Method].category = Mysticism
~[Law of Beyonder Characteristics Conservation]: "Beyonder characteristics are never created nor destroyed; they only pass between hosts, sealed artifacts, and pathways."
~[Law of Beyonder Characteristics Conservation].category = Law
~[Law of Beyonder Characteristics Convergence]: "Beyonders and artifacts of the same or neighboring pathways naturally attract one another through fate."
~[Law of Beyonder Characteristics Convergence].category = Law
~[Anchors]: "Collective human faith and mental image stabilizing a Sequence 2 Angel or Sequence 0 True God against the awakening will of the Original Creator."
~[Anchors].category = Cosmology
~[Apotheosis Ritual]: "Monumental world-scale ritual required for a Sequence 1 Archangel holding the Uniqueness and three Seq 1 characteristics to ascend to Sequence 0."
~[Apotheosis Ritual].category = Ritual
~[First Epoch (Chaos)]: "Age of Chaos triggered when the Original Creator awakened on modern Earth, shattering civilization and scattering Beyonder characteristics."
~[First Epoch (Chaos)].category = History
~[Second Epoch (Dark)]: "Age of Ancient Gods—Flegrea, Aurmir, Gregrace, Soniathrym, Ankewelt, Farbauti, Lilith, Mutated Sun—ended by the Ancient Sun God."
~[Second Epoch (Dark)].category = History
~[Third Epoch (Cataclysm)]: "Golden reign of the Ancient Sun God and his Eight Kings of Angels, ending with his assassination and the birth of the Forsaken Land of the Gods."
~[Third Epoch (Cataclysm)].category = History
~[Fourth Epoch (Gods)]: "Epoch of Solomon, Tudor, and Trunsoest Empires, the War of the Four Emperors, Pale Disaster, and the Seven Orthodox Deities retiring to the Astral World."
~[Fourth Epoch (Gods)].category = History
~[Fifth Epoch (Iron)]: "Current steam-and-machinery era reshaped by Emperor Roselle Gustav and culminating in the World War and the approaching Apocalypse."
~[Fifth Epoch (Iron)].category = History
~[Blasphemy Slates]: "Two divine tablets formed from the Chaos Sea and Ancient Sun God's corpse inscribing all 22 Pathways and Above the Sequence formulas."
~[Blasphemy Slates].category = Cosmology
~[Above the Sequence]: "Cosmic existence surpassing Sequence 0 True Gods by accommodating a Sefirah and all neighboring pathway Uniquenesses—known as Great Old Ones."
~[Above the Sequence].category = Cosmology
~[Three Pillars]: "Supreme ceiling of the universe: Lord of the Mysteries, God Almighty, and Mother Goddess of Depravity (the highest tier of Great Old Ones)."
~[Three Pillars].category = Cosmology
~[The Apocalypse]: "Prophesied collapse of the Original Creator's weakening World Barrier around 1368, when Outer Deities will invade Earth for the Sefirot."
~[The Apocalypse].category = Cosmology
~[Fog of History]: "Historical void beneath the Spirit World storing fragments of all past eras, traversable by Scholars of Yore and higher Fool Beyonders."
~[Fog of History].category = Mysticism
~[World Barrier]: "Protective cosmic shell left by the Original Creator around Earth, rapidly cracking toward the Apocalypse."
~[World Barrier].category = Cosmology
~[Honorific Name]: "Three-line mystical invocation pointing precisely to an Angel, True God, or hidden existence through the Spirit World."
~[Honorific Name].category = Ritual
~[Grafting]: "Sequence 1 Attendant of Mysteries authority reconnecting unrelated concepts, environments, or forces into impossible combinations."
~[Grafting].category = Mysticism

$[Sefirah Castle (Sefirah)]: "One of the nine Sefirot, governing the Fool, Error, and Door Pathways; source of the Lord of the Mysteries Pillar."
$[Sefirah Castle (Sefirah)].grade = Sefirah
$[Sefirah Castle (Sefirah)].side_effect = "Awakens the lingering will of the Celestial Worthy of Heaven and Earth."
$[Sefirah Castle (Sefirah)].containment = "Accommodated progressively by Klein Moretti above the Gray Fog."

$[Chaos Sea]: "Sefirah governing the Visionary, Sun, Tyrant, White Tower, and Hanged Man Pathways; source of the God Almighty Pillar."
$[Chaos Sea].grade = Sefirah
$[Chaos Sea].side_effect = "Carries the terrifying residual will of Primordial God Almighty."
$[Chaos Sea].containment = "Beneath Chernobyl in the Forsaken Land of the Gods; claimed by Adam and True Creator."

$[River of Eternal Darkness]: "Sefirah governing the Darkness, Death, and Twilight Giant Pathways; source of Eternal Darkness."
$[River of Eternal Darkness].grade = Sefirah
$[River of Eternal Darkness].side_effect = "Drains vitality and drags souls toward ultimate silence and slumber."
$[River of Eternal Darkness].containment = "Sealed in the Western Continent; a tributary leaks into Calderon City and is claimed by Evernight."

$[City of Calamity]: "Sefirah governing the Demoness and Red Priest Pathways; source of Calamity of Destruction."
$[City of Calamity].grade = Sefirah
$[City of Calamity].side_effect = "Triggers apocalyptic wars, plagues, and catastrophic destruction."
$[City of Calamity].containment = "Sealed inside the Western Continent."

$[Knowledge Moor]: "Sefirah governing the Hermit and Paragon Pathways; source of Demon of Knowledge."
$[Knowledge Moor].grade = Sefirah
$[Knowledge Moor].side_effect = "Floods unprepared minds with mad, living arcane information."
$[Knowledge Moor].containment = "Sealed inside the Western Continent."

$[Key of Light]: "Sefirah governing the singular Wheel of Fortune Pathway; source of the Key of Light Great Old One."
$[Key of Light].grade = Sefirah
$[Key of Light].side_effect = "Unpredictable probability storms and chaotic fate loops."
$[Key of Light].containment = "Sealed inside the Western Continent."

$[Brood Hive]: "Sefirah governing the Mother and Moon Pathways; torn from Mother Goddess of Depravity."
$[Brood Hive].grade = Sefirah
$[Brood Hive].side_effect = "Uncontrolled mutation, aberrant fertility, and Outer Deity corruption."
$[Brood Hive].containment = "Sealed inside the Western Continent."

$[Tenebrous World]: "Sefirah governing the Abyss and Chained Pathways; torn from Mother Tree of Desire."
$[Tenebrous World].grade = Sefirah
$[Tenebrous World].side_effect = "Inflames maddening desires, curses, and abyssal depravity."
$[Tenebrous World].containment = "Sealed inside the Western Continent."

$[Nation of Disorder]: "Sefirah governing the Black Emperor and Justiciar Pathways; torn from Son of Chaos."
$[Nation of Disorder].grade = Sefirah
$[Nation of Disorder].side_effect = "Distorts laws and imposes paradoxical rules over reality."
$[Nation of Disorder].containment = "Sealed inside the Western Continent."
`;
