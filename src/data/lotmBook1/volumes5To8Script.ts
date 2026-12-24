/**
 * Lord of the Mysteries Book 1 — Volumes 5 to 8 (Chapters 947–1394).
 * Strictly Book 1 canon up to Chapter 1394. Zero Circle of Inevitability content.
 */

export const BOOK1_VOL5_TO_8_SCRIPT = `
Ch 955: "Shadows of Backlund — Red Angel, Demoness & Aurora"
CHAPTER("Underground Ruins of Backlund", summary: "As a newly minted Demigod, Klein confronts the three-in-one Red Angel Evil Spirit beneath Backlund, hunts Aurora Order and Psychology Alchemist saints, and unearths King George III's Black Emperor plot.")

@[Sauron-Einhorn-Medici]: "Three-in-one Red Angel Evil Spirit fusing King of Angels Medici with Sauron and Einhorn conquerors, scheming to reclaim the Red Priest throne."
ALIAS(@[Sauron-Einhorn-Medici], "Red Angel Medici")
ALIAS(@[Sauron-Einhorn-Medici], "Medici")
@[Sauron-Einhorn-Medici].status = Alive
@[Sauron-Einhorn-Medici].occupation = "Red Angel Evil Spirit"
@[Sauron-Einhorn-Medici].origin = "Third Epoch King of Angels"
@[Sauron-Einhorn-Medici] located in %Backlund
@[Sauron-Einhorn-Medici] walks ^[Red Priest Pathway] as "Seq 1: Conqueror"

$[Red Priest Card of Blasphemy]: "Roselle's Blasphemy Card recording the Red Priest Pathway Sequence 9–0 formulas, briefly sought by Medici."
$[Red Priest Card of Blasphemy].grade = 1
$[Red Priest Card of Blasphemy].side_effect = "Draws intense convergence from Red Priest Beyonders."
$[Red Priest Card of Blasphemy].containment = "Obtained by Klein in Backlund's Fourth Epoch ruins."
@[Klein Moretti] owns $[Red Priest Card of Blasphemy]

@[Katarina Pelle]: "Beguiling Demoness of Unaging and Saintess of White serving the Primordial Demoness and mentoring Trissy."
ALIAS(@[Katarina Pelle], "Saintess of White")
@[Katarina Pelle].status = Alive
@[Katarina Pelle].occupation = "Demoness Saintess of White"
@[Katarina Pelle] located in %Backlund
@[Katarina Pelle] member of #[Demoness Sect] as "Saint"
@[Katarina Pelle] walks ^[Demoness Pathway] as "Seq 3: Demoness of Unaging"

@Panatiya: "Sadistic Demoness of Despair operating in Backlund who is ambushed and slain by Klein."
@Panatiya.status = Dead
@Panatiya.occupation = "Demoness of Despair"
@Panatiya located in %Backlund
@Panatiya member of #[Demoness Sect] as "Saint"
@Panatiya walks ^[Demoness Pathway] as "Seq 4: Demoness of Despair"

@Botis: "Treacherous Secrets Sorcerer Saint of the Aurora Order who betrayed the Abraham family; slain by Klein and Fors."
@Botis.status = Dead
@Botis.occupation = "Aurora Order Saint"
@Botis located in %Backlund
@Botis member of #[Aurora Order] as "Saint"
@Botis walks ^[Door Pathway] as "Seq 4: Secrets Sorcerer"

@[Hvin Rambis]: "Manipulator Councilor of the Psychology Alchemists who attempts to control Audrey Hall and is outwitted and killed by Klein."
@[Hvin Rambis].status = Dead
@[Hvin Rambis].occupation = "Psychology Alchemists Councilor"
@[Hvin Rambis] located in %Backlund
@[Hvin Rambis] member of #[Psychology Alchemists] as "Saint"
@[Hvin Rambis] walks ^[Visionary Pathway] as "Seq 4: Manipulator"

@Hermes: "Ancient human mystic from the Third Epoch who founded the Psychology Alchemists and created the ancient Hermes language."
@Hermes.status = Alive
@Hermes.occupation = "Ancient Visionary Angel"
@Hermes located in %[Northern Continent]
@Hermes member of #[Psychology Alchemists] as "Founder"
@Hermes member of #[Twilight Hermit Order] as "Member"
@Hermes walks ^[Visionary Pathway] as "Seq 2: Discerner"

@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 5: Dreamwalker"
@[Leonard Mitchell] walks ^[Darkness Pathway] as "Seq 5: Spirit Warlock"
@[Fors Wall] walks ^[Door Pathway] as "Seq 6: Scribe"
@[Xio Derecha] walks ^[Justiciar Pathway] as "Seq 6: Judge"
@[Emlyn White] walks ^[Moon Pathway] as "Seq 5: Scarlet Scholar"
@[Derrick Berg] walks ^[Sun Pathway] as "Seq 5: Priest of Light"

!"Klein & Audrey Slay Hvin Rambis" @[Klein Moretti] @[Audrey Hall] @[Hvin Rambis] at %Backlund

Ch 1060: "The World War Erupts & Grade 0 Relics Surface"
CHAPTER("Guns Over Backlund", summary: "Feysac Empire and Intis Republic invade Loen Kingdom as the continent-wide World War erupts; Klein investigates King George III's nine secret mausoleums and acquires the Staff of the Stars.")

@[King George III]: "Calculating monarch of Loen Kingdom secretly orchestrating the Great Smog, slave trades, and World War to ascend as Sequence 0: Black Emperor."
@[King George III].status = Alive
@[King George III].occupation = "King of Loen"
@[King George III] located in %[Sovey Palace]
@[King George III] member of #[Loen Royal Family] as "Founder"
@[King George III] walks ^[Black Emperor Pathway] as "Seq 1: Prince of Abolition"
@[King George III] orchestrates ?[Backlund Smog Conspiracy] as "Black Emperor Ritual Prep"
@[King George III] enemy of @[Klein Moretti]

$[0-02]: "Trunsoest Brass Book, the living Justiciar Uniqueness capable of drafting inescapable absolute laws across an entire region."
ALIAS($[0-02], "Trunsoest Brass Book")
$[0-02].grade = 0
$[0-02].side_effect = "Continuously writes increasingly strict, self-contradictory rules punishing everyone nearby."
$[0-02].containment = "Later sealed by Klein and eventually taken to Backlund."

$[0-17]: "Angel of Concealment, a Grade 0 Evernight Sealed Artifact embodying the Servant of Concealment authority."
ALIAS($[0-17], "Angel of Concealment")
$[0-17].grade = 0
$[0-17].side_effect = "Erases memories, presence, and events around it without warning."
$[0-17].containment = "Held by the Church of the Evernight Goddess."
#[Church of the Evernight Goddess] owns $[0-17]

$[0-05]: "Magic Wishing Lamp, a golden Grade 0 artifact imprisoning the outer cosmic entity Son of Chaos (The Genie) who twists mortal wishes."
ALIAS($[0-05], "Magic Wishing Lamp")
$[0-05].grade = 0
$[0-05].side_effect = "Distorts three granted wishes to ruin the wisher; ten wishes free the Genie."
$[0-05].containment = "Passed from Bernadette Gustav to Klein Moretti."

$[Staff of the Stars]: "Grade 0-tier Door Pathway Planeswalker artifact capable of replicating any scene and teleporting across realms."
$[Staff of the Stars].grade = 0
$[Staff of the Stars].side_effect = "Teleports the bearer randomly to dangerous realms if mental focus slips."
$[Staff of the Stars].containment = "Claimed by Klein above the Gray Fog."
@[Klein Moretti] owns $[Staff of the Stars]

$[Box of the Great Old Ones]: "Three-tiered Grade 0 artifact sealing horrors from the Cosmos alongside Door Pathway spatial authorities."
$[Box of the Great Old Ones].grade = 0
$[Box of the Great Old Ones].side_effect = "Opening the lowest tier invites Outer Deity corruption instantly."
$[Box of the Great Old Ones].containment = "Kept sealed by Klein and later the Evernight Church."

$[Unshadowed Crucifix]: "Radiant Sun Pathway artifact capable of purging corruption and separating Beyonder characteristics from hosts."
$[Unshadowed Crucifix].grade = 1
$[Unshadowed Crucifix].side_effect = "Gradually strips Beyonder characteristics from its own wielder if held too long."
$[Unshadowed Crucifix].containment = "Passed via Klein to Derrick Berg."
@[Derrick Berg] owns $[Unshadowed Crucifix]

$[Pale Death]: "Death Pathway Grade 1 mask forged from an ancient Undying/Ferryman remnant radiating lethal pale decay."
$[Pale Death].grade = 1
$[Pale Death].side_effect = "Slowly petrifies the wearer into a lifeless corpse."
$[Pale Death].containment = "Held by the Numinous Episcopate and later captured."

@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 4: Manipulator"
@[Fors Wall] walks ^[Door Pathway] as "Seq 5: Traveler"
?[Backlund Smog Conspiracy].state = Solved

!"Outbreak of the Northern Continent World War" @[King George III] @[Audrey Hall] @[Klein Moretti] at %Backlund

Ch 1138: "Ruin of George III's Apotheosis & Amon Captures Klein"
CHAPTER("The Scholar of Yore & The Monocle", summary: "Klein, Bernadette, and Trissy's final vengeance destroy all nine Black Emperor mausoleums, killing King George III mid-apotheosis; Klein advances to Sequence 3 Scholar of Yore—only to be ambushed and dragged by Amon into the Forsaken Land of the Gods.")

@[King George III].status = Dead
@[Trissy Cheek].status = Dead
@[Klein Moretti] walks ^[Fool Pathway] as "Seq 3: Scholar of Yore"
@[Klein Moretti].abilities += "Historical Void Summoning"
@[Klein Moretti] located in %[Forsaken Land of the Gods]

!"Destruction of George III's Black Emperor Apotheosis" @[Klein Moretti] @[Bernadette Gustav] @[Trissy Cheek] @[King George III] at %Backlund
!"Klein Advances to Sequence 3 Scholar of Yore" @[Klein Moretti] at %Backlund
!"Amon Captures Klein into the Forsaken Land of the Gods" @Amon @[Klein Moretti] at %[Forsaken Land of the Gods]

Ch 1168: "Chernobyl — The Truth of the World"
CHAPTER("Earth", summary: "Escaping Amon across the lightning-riven Forsaken Land of the Gods, Klein enters the ruined First Epoch facility of Chernobyl and discovers the shattering truth: this world IS post-apocalyptic Earth.")

?[Transmigration Mystery].state = Solved
?[Forsaken Land Origin].state = Solved
@[Klein Moretti] located in %Chernobyl
@Cattleya walks ^[Hermit Pathway] as "Seq 4: Mysticologist"
@[Xio Derecha] walks ^[Justiciar Pathway] as "Seq 5: Disciplinary Paladin"
@[Alger Wilson] walks ^[Tyrant Pathway] as "Seq 4: Cataclysmic Interrer"

!"Klein Discovers Chernobyl & The Truth of Post-Apocalyptic Earth" @[Klein Moretti] @Amon at %Chernobyl

Ch 1215: "Moon City & The Giant King's Court Expedition"
CHAPTER("Lightseekers", summary: "Klein rescues Moon City as Gehrman Sparrow, reunites with Chief Colin Iliad, Elder Lovia, and Derrick Berg of the City of Silver, and leads them into the frozen sunset citadel of the Giant King's Court.")

@[Nimblewright Master]: "Deformed yet noble High Priest of Moon City who guides his people to faith in Mr. Fool and helps breach the Giant King's Court."
@[Nimblewright Master].status = Alive
@[Nimblewright Master].occupation = "High Priest of Moon City"
@[Nimblewright Master] located in %[Moon City]
@[Nimblewright Master] member of #[Moon City Survivors] as "Chief"
@[Nimblewright Master] walks ^[Twilight Giant Pathway] as "Seq 4: Demon Hunter"

@[Waite Chirmont]: "Veteran Guardian Elder of the City of Silver who succeeds Colin Iliad as leader of New City of Silver."
@[Waite Chirmont].status = Alive
@[Waite Chirmont].occupation = "Elder of City of Silver"
@[Waite Chirmont] located in %[City of Silver]
@[Waite Chirmont] member of #[City of Silver Council] as "Elder"
@[Waite Chirmont] walks ^[Twilight Giant Pathway] as "Seq 4: Demon Hunter"

@[Dark Angel Sasrir]: "Deputy of Heaven and leader of the Eight Kings of Angels; evil spirit bound to the First Blasphemy Slate inside the Giant King's Court."
ALIAS(@[Dark Angel Sasrir], "Sasrir")
@[Dark Angel Sasrir].status = Dead
@[Dark Angel Sasrir].occupation = "Deputy of Heaven (King of Angels)"
@[Dark Angel Sasrir].origin = "Third Epoch"
@[Dark Angel Sasrir] located in %[Giant King's Court]
@[Dark Angel Sasrir] walks ^[Hanged Man Pathway] as "Seq 1: Dark Angel"

$[First Blasphemy Slate]: "Primordial tablet born from the Chaos Sea detailing all 22 Pathways and the secrets of Above the Sequence."
$[First Blasphemy Slate].grade = 0
$[First Blasphemy Slate].side_effect = "Radiates unbearable primordial divinity."
$[First Blasphemy Slate].containment = "Guarded by Sasrir inside Giant King's Court; viewed by Klein."

$[Second Blasphemy Slate]: "Divine tablet condensed from the fallen Ancient Sun God's corpse inscribing the 22 Pathways and Above the Sequence formulas."
$[Second Blasphemy Slate].grade = 0
$[Second Blasphemy Slate].side_effect = "Sparks fierce convergence among high-sequence beings."
$[Second Blasphemy Slate].containment = "Held by Adam and the Twilight Hermit Order."
@Adam owns $[Second Blasphemy Slate]

@[Colin Iliad].status = Dead
@Lovia.status = Dead
@[Derrick Berg] located in %Bayam
@[Waite Chirmont] located in %Bayam
@[Nimblewright Master] located in %Bayam
@[Derrick Berg] member of #[Church of The Fool] as "Archbishop"
@[Waite Chirmont] member of #[Church of The Fool] as "Elder"
@[Nimblewright Master] member of #[Church of The Fool] as "Elder"

!"Battle Against Dark Angel Sasrir & Liberation of City of Silver" @[Klein Moretti] @[Colin Iliad] @Lovia @[Derrick Berg] @[Nimblewright Master] @[Dark Angel Sasrir] at %[Giant King's Court]

Ch 1255: "Fall of the God of Combat & Lilith's Revelation"
CHAPTER("The Night Claims Twilight", summary: "In the climax of the World War, the Evernight Goddess slays the God of Combat with Earth Mother's secret betrayal—revealing Earth Mother was Sanguine Ancestor Lilith all along!")

@[Evernight Goddess]: "True Deity of the Darkness Pathway, transmigrator Amanises from the First Epoch, and Klein's greatest divine ally."
ALIAS(@[Evernight Goddess], "Amanises")
@[Evernight Goddess].status = Ascended
@[Evernight Goddess].occupation = "True Deity (Darkness / Death / Twilight)"
@[Evernight Goddess].origin = "First Epoch (Modern Earth Transmigrator)"
@[Evernight Goddess] located in %[Astral World]
@[Evernight Goddess] walks ^[Darkness Pathway] as "Seq 0: Darkness"
@[Evernight Goddess] ally of @[Klein Moretti]

@[God of Combat]: "Badheil, son of Giant King Aurmir and True Deity of the Twilight Giant Pathway; slain by Evernight Goddess and Earth Mother during the World War."
ALIAS(@[God of Combat], "Badheil")
@[God of Combat].status = Dead
@[God of Combat].occupation = "Fallen True Deity (Twilight Giant)"
@[God of Combat] located in %[Astral World]
@[God of Combat] walks ^[Twilight Giant Pathway] as "Seq 0: Twilight Giant"

@[Earth Mother]: "True Deity of the Mother Pathway secretly revealed to be Second Epoch Sanguine Ancestor Lilith reclaiming the Moon and Mother authorities."
ALIAS(@[Earth Mother], "Lilith")
@[Earth Mother].status = Ascended
@[Earth Mother].occupation = "True Deity (Mother / Moon)"
@[Earth Mother] located in %[Astral World]
@[Earth Mother] walks ^[Mother Pathway] as "Seq 0: Mother"
@[Earth Mother] ally of @[Evernight Goddess]

@[Eternal Blazing Sun]: "Aucuses, former King of Angels who betrayed the Ancient Sun God to ascend as True Deity of the Sun Pathway."
ALIAS(@[Eternal Blazing Sun], "Aucuses")
@[Eternal Blazing Sun].status = Ascended
@[Eternal Blazing Sun].occupation = "True Deity (Sun)"
@[Eternal Blazing Sun] located in %[Astral World]
@[Eternal Blazing Sun] walks ^[Sun Pathway] as "Seq 0: Sun"

@[Lord of Storms]: "Leodero, tempestuous former King of Angels who betrayed the Ancient Sun God to ascend as True Deity of the Tyrant Pathway."
ALIAS(@[Lord of Storms], "Leodero")
@[Lord of Storms].status = Ascended
@[Lord of Storms].occupation = "True Deity (Tyrant)"
@[Lord of Storms] located in %[Astral World]
@[Lord of Storms] walks ^[Tyrant Pathway] as "Seq 0: Tyrant"

@[God of Knowledge and Wisdom]: "Herabergen, Dragon of Wisdom and former King of Angels who ascended as True Deity of the White Tower Pathway."
ALIAS(@[God of Knowledge and Wisdom], "Herabergen")
@[God of Knowledge and Wisdom].status = Ascended
@[God of Knowledge and Wisdom].occupation = "True Deity (White Tower)"
@[God of Knowledge and Wisdom] located in %[Astral World]
@[God of Knowledge and Wisdom] walks ^[White Tower Pathway] as "Seq 0: White Tower"

@[God of Steam and Machinery]: "Stiano, True Deity of the Paragon Pathway who rose to full prominence during Emperor Roselle's industrial revolution."
ALIAS(@[God of Steam and Machinery], "Stiano")
@[God of Steam and Machinery].status = Ascended
@[God of Steam and Machinery].occupation = "True Deity (Paragon)"
@[God of Steam and Machinery] located in %[Astral World]
@[God of Steam and Machinery] walks ^[Paragon Pathway] as "Seq 0: Paragon"

@[True Creator]: "Maddened, bleeding deity of the Hanged Man Pathway born from the Ancient Sun God's humanity and resentment."
@[True Creator].status = Ascended
@[True Creator].occupation = "True Deity (Hanged Man)"
@[True Creator] located in %[Forsaken Land of the Gods]
@[True Creator] walks ^[Hanged Man Pathway] as "Seq 0: Hanged Man"

@[Primordial Demoness]: "Cheek, hidden evil True Deity of the Demoness Pathway ruling the Demoness Sect from the mirror world."
ALIAS(@[Primordial Demoness], "Cheek")
@[Primordial Demoness].status = Ascended
@[Primordial Demoness].occupation = "True Deity (Demoness)"
@[Primordial Demoness] located in %[Astral World]
@[Primordial Demoness] walks ^[Demoness Pathway] as "Seq 0: Demoness"

@[Hidden Sage]: "Sentient, maddening living Uniqueness of the Hermit Pathway corrupting the Moses Ascetic Order."
@[Hidden Sage].status = Ascended
@[Hidden Sage].occupation = "Living Uniqueness (Hermit)"
@[Hidden Sage] located in %[Astral World]
@[Hidden Sage] walks ^[Hermit Pathway] as "Seq 0: Hermit"

$[Death Uniqueness]: "Uniqueness of the Death Pathway reclaimed by the Evernight Goddess after the Artificial Death conflict."
$[Death Uniqueness].grade = Uniqueness
$[Death Uniqueness].side_effect = "Draws Eternal Darkness convergence."
$[Death Uniqueness].containment = "Accommodated by Evernight Goddess."
@[Evernight Goddess] owns $[Death Uniqueness]

$[Twilight Giant Uniqueness]: "Uniqueness of the Twilight Giant Pathway seized by Evernight Goddess upon Badheil's fall."
$[Twilight Giant Uniqueness].grade = Uniqueness
$[Twilight Giant Uniqueness].side_effect = "Radiates decaying orange twilight."
$[Twilight Giant Uniqueness].containment = "Held by Evernight Goddess."
@[Evernight Goddess] owns $[Twilight Giant Uniqueness]

@[Leonard Mitchell] walks ^[Darkness Pathway] as "Seq 4: Nightwatcher"

!"Evernight Goddess Slays God of Combat & Earth Mother Reveals Lilith" @[Evernight Goddess] @[Earth Mother] @[God of Combat] at %[Astral World]

Ch 1264: "Kotar & Klein Ascends to Angel (Miracle Invoker)"
CHAPTER("Returning to the World", summary: "Klein escapes the Forsaken Land of the Gods, claims the Sequence 2 characteristic of Demonic Wolf of Fog Kotar, and becomes a Sequence 2 Miracle Invoker Angel.")

@Kotar: "Cautious Sequence 2 Miracle Invoker known as the Demonic Wolf of Fog who flees Klein across the Forsaken Land before losing his extra characteristic."
@Kotar.status = Alive
@Kotar.occupation = "Demonic Wolf of Fog"
@Kotar located in %[Forsaken Land of the Gods]
@Kotar walks ^[Fool Pathway] as "Seq 2: Miracle Invoker"

@[Klein Moretti] walks ^[Fool Pathway] as "Seq 2: Miracle Invoker"
@[Klein Moretti].occupation = "Angel / Miracle Invoker"
@[Klein Moretti].abilities += "Wishes & Miracles"
@[Klein Moretti].abilities += "Resurrection"
@[Klein Moretti] located in %[Loen Kingdom]
@[Derrick Berg] walks ^[Sun Pathway] as "Seq 4: Unshadowed"

!"Klein Ascends to Angel (Sequence 2 Miracle Invoker)" @[Klein Moretti] @Kotar at %[Loen Kingdom]

Ch 1280: "Merlin Hermes, Utopia & The Seven Lights"
CHAPTER("The Wandering Magician", summary: "Klein wanders the Northern Continent as gentle wish-granter Merlin Hermes, constructs the marionette city of Utopia, and learns the cosmic truth of the Apocalypse and Outer Deities from the Seven Lights.")

@[Merlin Hermes]: "Klein Moretti's warm, eccentric wandering magician persona granting mortal wishes across railways to digest Miracle Invoker."
@[Merlin Hermes].status = Alive
@[Merlin Hermes].occupation = "Wandering Magician"
@[Merlin Hermes] persona of @[Klein Moretti] as "Miracle Invoker Persona"
@[Merlin Hermes] located in %Utopia
@[Klein Moretti] located in %Utopia

@[Seven Lights]: "Seven ancient symbolic rulers of the Spirit World—including Orange Light Hilarion—who reveal the Nine Sefirot, Three Pillars, and impending Apocalypse to Klein."
@[Seven Lights].status = Alive
@[Seven Lights].occupation = "Rulers of the Spirit World"
@[Seven Lights] located in %[Spirit World]
@[Seven Lights] ally of @[Klein Moretti]

@[Celestial Worthy of Heaven and Earth]: "Primordial Lord of the Mysteries Pillar from the First Epoch whose lingering will inside Sefirah Castle threatens to overwrite Klein."
ALIAS(@[Celestial Worthy of Heaven and Earth], "Celestial Worthy")
@[Celestial Worthy of Heaven and Earth].status = Slumbering
@[Celestial Worthy of Heaven and Earth].occupation = "Former Lord of the Mysteries Pillar"
@[Celestial Worthy of Heaven and Earth].origin = "First Epoch"
@[Celestial Worthy of Heaven and Earth] located in %[Sefirah Castle]
@[Celestial Worthy of Heaven and Earth] enemy of @[Klein Moretti]

@[Ancient Sun God]: "First Epoch transmigrator who emerged from Chernobyl with the Chaos Sea, forged the Third Epoch golden age, and split into Adam and True Creator."
@[Ancient Sun God].status = Dead
@[Ancient Sun God].occupation = "Third Epoch Omnipotent Creator"
@[Ancient Sun God].origin = "First Epoch (Chernobyl)"
@[Ancient Sun God] located in %Chernobyl

@[Mother Goddess of Depravity]: "Supreme Outer Deity Pillar awaiting the World Barrier's collapse to reclaim the Brood Hive and Moon/Mother authorities."
@[Mother Goddess of Depravity].status = Ascended
@[Mother Goddess of Depravity].occupation = "Outer Deity Pillar"
@[Mother Goddess of Depravity].origin = "Cosmos"
@[Mother Goddess of Depravity] located in %[Astral World]

@[Mother Tree of Desire]: "Sinister Outer Deity corrupting the Rose School of Thought and seeking to reclaim the Tenebrous World."
@[Mother Tree of Desire].status = Ascended
@[Mother Tree of Desire].occupation = "Outer Deity"
@[Mother Tree of Desire].origin = "Cosmos"
@[Mother Tree of Desire] located in %[Astral World]

@[Son of Chaos]: "Outer Deity whose partial consciousness was sealed inside the 0-05 Magic Wishing Lamp as the Genie by the Celestial Worthy."
ALIAS(@[Son of Chaos], "The Genie")
@[Son of Chaos].status = Sealed
@[Son of Chaos].occupation = "Outer Deity (Sealed in 0-05)"
@[Son of Chaos].origin = "Cosmos"
@[Son of Chaos] located in %[Sefirah Castle]
@[Klein Moretti] owns $[0-05]

?[Apocalypse Countdown]: "Can Earth produce new Pillars—Lord of the Mysteries and God Almighty—before the World Barrier collapses?"
?[Apocalypse Countdown].state = Open

!"Merlin Hermes Builds the Marionette City of Utopia" @[Merlin Hermes] @[Klein Moretti] at %Utopia
!"The Seven Lights Reveal the Apocalypse & Nine Sefirot" @[Klein Moretti] @[Seven Lights] at %[Spirit World]

Ch 1315: "Emperor Roselle's Mausoleum on Primitive Island"
CHAPTER("Two Transmigrators Meet", summary: "Guided by Bernadette, Klein visits Primitive Island and speaks directly with Emperor Roselle Gustav—corrupted by the Mother Goddess of Depravity after landing on the Moon—vowing to save him once he ascends.")

@[Roselle Gustav]: "Brilliant Fifth Epoch transmigrator Huang Tao who invented steam modernity, authored the Cards of Blasphemy, ascended as Black Emperor, and was corrupted by the cosmos."
ALIAS(@[Roselle Gustav], "Emperor Roselle")
ALIAS(@[Roselle Gustav], "Huang Tao")
@[Roselle Gustav].status = Sealed
@[Roselle Gustav].occupation = "Black Emperor (Corrupted / Sealed)"
@[Roselle Gustav].origin = "Modern Earth Transmigrator"
@[Roselle Gustav] located in %[Primitive Island]
@[Roselle Gustav] walks ^[Black Emperor Pathway] as "Seq 0: Black Emperor"
@[Roselle Gustav] family of @[Bernadette Gustav] as "Father"
@[Roselle Gustav] ally of @[Klein Moretti]

?[Emperor Roselle's Secret].state = Solved
@[Emlyn White] walks ^[Moon Pathway] as "Seq 4: Shaman King"

!"Klein Meets Corrupted Emperor Roselle on Primitive Island" @[Klein Moretti] @[Roselle Gustav] @[Bernadette Gustav] at %[Primitive Island]

Ch 1335: "Zaratul, Suah & Mr. Door's Return"
CHAPTER("The Dual-Pathway God", summary: "Klein defeats Secret Order leader Zaratul and Rose School Abomination Suah to claim Sequence 1 Attendant of Mysteries; meanwhile Amon hijacks Bethel Abraham's return to become a Dual-Pathway True God of Error and Door, while Adam merges with the True Creator!")

@Zaratul: "Ancient Sequence 1 Attendant of Mysteries and leader of the Secret Order who seeks to become The Fool before being outmaneuvered and slain by Klein."
@Zaratul.status = Dead
@Zaratul.occupation = "Leader of the Secret Order"
@Zaratul located in %[Northern Continent]
@Zaratul member of #[Secret Order] as "Founder"
@Zaratul walks ^[Fool Pathway] as "Seq 1: Attendant of Mysteries"
@Zaratul enemy of @[Klein Moretti]

@Suah: "Monstrous Sequence 1 Abomination leading the Rose School's Indulgence faction under the Mother Tree of Desire."
@Suah.status = Alive
@Suah.occupation = "Abomination of Rose School"
@Suah located in %[East Balam]
@Suah member of #[Rose School of Thought] as "Angel"
@Suah walks ^[Chained Pathway] as "Seq 1: Abomination"
@Suah enemy of @[Klein Moretti]

@[Bethel Abraham]: "Mr. Door—legendary Fourth Epoch King of Angels of the Door Pathway who voluntarily sealed himself in the astral storm to protect Earth from Outer Deity corruption, choosing death so Amon's hijack spares his family."
ALIAS(@[Bethel Abraham], "Mr. Door")
@[Bethel Abraham].status = Dead
@[Bethel Abraham].occupation = "King of Angels (Door)"
@[Bethel Abraham].origin = "Fourth Epoch"
@[Bethel Abraham] located in %[Astral World]
@[Bethel Abraham] member of #[Abraham Family] as "Founder"
@[Bethel Abraham] walks ^[Door Pathway] as "Seq 1: Key of Stars"

@Solomon: "Fourth Epoch Black Emperor of the Solomon Empire slain in the War of the Four Emperors."
@Solomon.status = Dead
@Solomon.occupation = "Fourth Epoch Black Emperor"
@Solomon.origin = "Fourth Epoch"
@Solomon walks ^[Black Emperor Pathway] as "Seq 0: Black Emperor"

@[Alista Tudor]: "Blood Emperor of the Fourth Epoch Tudor Empire who forcibly switched to Red Priest and went mad before falling in the War of the Four Emperors."
@[Alista Tudor].status = Dead
@[Alista Tudor].occupation = "Blood Emperor (Red Priest)"
@[Alista Tudor].origin = "Fourth Epoch"
@[Alista Tudor] walks ^[Red Priest Pathway] as "Seq 0: Red Priest"

@Trunsoest: "Night Emperor of the Fourth Epoch Trunsoest Empire and Sequence 0 Justiciar whose Uniqueness became 0-02."
@Trunsoest.status = Dead
@Trunsoest.occupation = "Night Emperor (Justiciar)"
@Trunsoest.origin = "Fourth Epoch"
@Trunsoest walks ^[Justiciar Pathway] as "Seq 0: Justiciar"

@Salinger: "Ancient Death of the Fourth Epoch Balam Empire whose rampage caused the Pale Disaster and whose son is Azik Eggers."
@Salinger.status = Dead
@Salinger.occupation = "Ancient Death (Underworld Emperor)"
@Salinger.origin = "Fourth Epoch"
@Salinger walks ^[Death Pathway] as "Seq 0: Death"
@Salinger family of @[Azik Eggers] as "Father"

@Antigonus: "Half-Fool King of Angels trapped in eternal madness atop Hornacis Peak; freed into gentle slumber by Klein and Evernight Goddess."
@Antigonus.status = Slumbering
@Antigonus.occupation = "Half-Fool (Antigonus Ancestor)"
@Antigonus.origin = "Second Epoch Demonic Wolf"
@Antigonus located in %[Nation of the Evernight]
@Antigonus member of #[Antigonus Family] as "Founder"
@Antigonus walks ^[Fool Pathway] as "Seq 1: Attendant of Mysteries"

?[Antigonus Family Secret].state = Solved
?[Azik's Lost Past].state = Solved

@[Klein Moretti] walks ^[Fool Pathway] as "Seq 1: Attendant of Mysteries"
@[Klein Moretti].abilities += "Grafting"
@Amon walks ^[Error Pathway] as "Seq 0: Error"
@Amon.status = Ascended
@Amon.occupation = "Dual-Pathway True God (Error & Door)"
@Adam walks ^[Visionary Pathway] as "Seq 0: Visionary"
@Adam.status = Ascended
@Adam.occupation = "Half-God Almighty (Merged with True Creator)"
@[True Creator].status = Ascended

!"Mr. Door Returns & Amon Ascends as Dual-Pathway God (Error + Door)" @[Bethel Abraham] @Amon @[Fors Wall] at %[Astral World]
!"Adam Merges with True Creator as Half-God Almighty" @Adam @[True Creator] at %[Forsaken Land of the Gods]
!"Klein Slays Zaratul & Becomes Seq 1 Attendant of Mysteries" @[Klein Moretti] @Zaratul at %[Loen Kingdom]

Ch 1372: "The Fool's Apotheosis Ritual Atop Hornacis"
CHAPTER("Fooling History and Fate", summary: "With the Evernight Goddess's concealment and allies holding back Adam and Amon, Klein replaces Antigonus atop Hornacis Peak to fool Fate and History—ascending to Sequence 0: The Fool!")

$[Fool Uniqueness]: "Antigonus's translucent Fool Uniqueness accommodated by Klein Moretti during his Apotheosis Ritual."
$[Fool Uniqueness].grade = Uniqueness
$[Fool Uniqueness].side_effect = "Intensifies Celestial Worthy's awakening inside Sefirah Castle."
$[Fool Uniqueness].containment = "Accommodated by Klein Moretti (The Fool)."
@[Klein Moretti] owns $[Fool Uniqueness]

@[Klein Moretti] walks ^[Fool Pathway] as "Seq 0: Fool"
@[Klein Moretti].status = Ascended
@[Klein Moretti].occupation = "Sequence 0: The Fool"
@[Klein Moretti] located in %[Nation of the Evernight]
@[Fors Wall] walks ^[Door Pathway] as "Seq 4: Secrets Sorcerer"

!"The Fool's Apotheosis Ritual on Hornacis Peak" @[Klein Moretti] @[Evernight Goddess] @Antigonus @Amon @Adam at %[Nation of the Evernight]

Ch 1388: "The Fool's Gambit — Death of Amon's Main Body"
CHAPTER("Are You Afraid of Madness?", summary: "Amon breaches Sefirah Castle for the final duel for Lord of the Mysteries. Klein willingly lets the Celestial Worthy's will awaken, forcing the self-preserving Amon to falter, and grafts a Supernova to destroy Amon's main body and claim the Error and Door Uniquenesses!")

$[Error Uniqueness]: "Crystal monocle embodying the Error Pathway Uniqueness, seized by Klein upon Amon's defeat."
$[Error Uniqueness].grade = Uniqueness
$[Error Uniqueness].side_effect = "Carries Amon's residual deceitful aura."
$[Error Uniqueness].containment = "Held inside Sefirah Castle by Klein."
@[Klein Moretti] owns $[Error Uniqueness]

$[Door Uniqueness]: "Starlight Uniqueness of the Door Pathway seized by Klein upon Amon's defeat."
$[Door Uniqueness].grade = Uniqueness
$[Door Uniqueness].side_effect = "Resonates with astral spatial rifts."
$[Door Uniqueness].containment = "Held inside Sefirah Castle by Klein."
@[Klein Moretti] owns $[Door Uniqueness]

@Amon.status = Missing
@Amon.occupation = "Defeated Angel (Fled to Cosmos)"
@[Klein Moretti] walks ^[Fool Pathway] as "Half-ATS"
@[Klein Moretti].occupation = "Half-Lord of the Mysteries"
@[Klein Moretti] located in %[Sefirah Castle]
@[Xio Derecha] walks ^[Justiciar Pathway] as "Seq 4: Imperative Mage"
@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 3: Dream Weaver"

!"The Fool's Gambit & Defeat of Amon Inside Sefirah Castle" @[Klein Moretti] @Amon @[Celestial Worthy of Heaven and Earth] at %[Sefirah Castle]

Ch 1394: "The Final Tarot Club Gathering & The Fool's Slumber"
CHAPTER("Fool", summary: "Before entering slumber inside Sefirah Castle to wage a silent mental war against the Celestial Worthy, Mr. Fool convenes the final Book 1 Tarot Club gathering, grants every member their farewell blessings and missions, and leaves hope for the coming dawn.")

$[Book of Calamity]: "Cohinem's storm-and-calamity relic entrusted by Mr. Fool to Alger Wilson as he sails toward the Western Continent."
$[Book of Calamity].grade = 1
$[Book of Calamity].side_effect = "Radiates intense maritime calamity aura."
$[Book of Calamity].containment = "Carried by Alger Wilson."
@[Alger Wilson] owns $[Book of Calamity]

@[Klein Moretti].status = Slumbering
@[The Fool].status = Slumbering
@[Audrey Hall].occupation = "Dream Weaver / Psychological Anchor"
@[Alger Wilson].occupation = "Cataclysmic Interrer / Western Continent Envoy"
@[Derrick Berg].occupation = "Unshadowed / Head of Church of The Fool"
@[Fors Wall].occupation = "Secrets Sorcerer / Door Pathway Guardian"
@[Emlyn White].occupation = "Shaman King / Sanguine Earl"
@Cattleya.occupation = "Mysticologist / Queen of Stars"
@[Leonard Mitchell].occupation = "Nightwatcher / Red Gloves Captain"
@[Xio Derecha].occupation = "Imperative Mage / MI9 Demigod"

!"Final Tarot Club Gathering & Mr. Fool's Slumber" @[The Fool] @[Audrey Hall] @[Alger Wilson] @[Derrick Berg] @[Fors Wall] @[Emlyn White] @Cattleya @[Leonard Mitchell] @[Xio Derecha] at %[Sefirah Castle]
`;
