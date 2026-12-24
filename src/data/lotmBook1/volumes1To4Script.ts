/**
 * Lord of the Mysteries Book 1 — Volumes 1 to 4 (Chapters 1–946).
 * Strictly Book 1 canon. Zero Circle of Inevitability content.
 */

export const BOOK1_VOL1_TO_4_SCRIPT = `
Ch 1: "Awakening in Tingen"
@[Klein Moretti]: "Cautious, lampooning history graduate of Khoy University inhabited by transmigrator Zhou Mingrui; rises from Seq 9 Seer to Sequence 0: The Fool."
ALIAS(@[Klein Moretti], "Klein")
ALIAS(@[Klein Moretti], "Zhou Mingrui")
@[Klein Moretti].status = Alive
@[Klein Moretti].occupation = "History Graduate"
@[Klein Moretti].origin = "Tingen City (soul from modern Earth)"
@[Klein Moretti] located in %[Iron Cross Street]

@[Benson Moretti]: "Klein's resourceful elder brother working as an import-export clerk who later rises in the Loen civil service."
@[Benson Moretti].status = Alive
@[Benson Moretti].occupation = "Import-Export Clerk"
@[Benson Moretti].origin = "Tingen City"
@[Benson Moretti] located in %[Iron Cross Street]
@[Benson Moretti] family of @[Klein Moretti] as "Elder Brother"

@[Melissa Moretti]: "Klein's pragmatic, frugal younger sister studying steam engineering at Tingen Technical School and later Backlund."
@[Melissa Moretti].status = Alive
@[Melissa Moretti].occupation = "Technical School Student"
@[Melissa Moretti].origin = "Tingen City"
@[Melissa Moretti] located in %[Iron Cross Street]
@[Melissa Moretti] family of @[Klein Moretti] as "Younger Sister"

@[Welch McGovern]: "Klein's wealthy Khoy University classmate who perished after buying the Antigonus Family Notebook."
@[Welch McGovern].status = Dead
@[Welch McGovern].occupation = "History Graduate"
@[Welch McGovern] located in %Tingen

@Naya: "Khoy University student who died alongside Welch while deciphering the Antigonus Family Notebook."
@Naya.status = Dead
@Naya.occupation = "History Graduate"
@Naya located in %Tingen

$[Antigonus Family Notebook]: "Fourth Epoch journal of the Antigonus family soaked in maddening murmurs and Seer pathway clues."
$[Antigonus Family Notebook].grade = 2
$[Antigonus Family Notebook].side_effect = "Compels readers to seek Hornacis Peak and accelerates loss of control."
$[Antigonus Family Notebook].containment = "Missing in Tingen after Welch's death."

?[Transmigration Mystery]: "Why did Zhou Mingrui's luck enhancement ritual pull him across epochs into Klein Moretti's body?"
?[Transmigration Mystery].state = Open
?[Antigonus Family Secret]: "What lies behind the Antigonus Family Notebook and the voices calling toward Hornacis Peak?"
?[Antigonus Family Secret].state = Open
?[Emperor Roselle's Secret]: "Why do Emperor Roselle's secret diaries use Simplified Chinese and read like a modern Earth transmigrator's notes?"
?[Emperor Roselle's Secret].state = Open
?[Tingen Coincidences]: "Why do seemingly unrelated Beyonder crises keep converging on Klein Moretti in Tingen City?"
?[Tingen Coincidences].state = Open

!"Zhou Mingrui Awakens as Klein Moretti" @[Klein Moretti] @[Melissa Moretti] @[Benson Moretti] at %[Iron Cross Street]

Ch 8: "Above the Gray Fog — Founding of the Tarot Club"
CHAPTER("The First Gathering", summary: "Klein conducts the luck enhancement ritual and enters Sefirah Castle above the Gray Fog, pulling in Audrey Hall and Alger Wilson to form the Tarot Club.")

@[The Fool]: "Mysterious deity-like existence seated at the head of the bronze table above the Gray Fog; Klein Moretti's highest persona."
ALIAS(@[The Fool], "Mr. Fool")
@[The Fool].status = Alive
@[The Fool].occupation = "Ruler of Sefirah Castle"
@[The Fool] persona of @[Klein Moretti] as "Divine Persona"
@[The Fool] located in %[Sefirah Castle]
@[The Fool] member of #[Tarot Club] as "Founder"
@[The Fool] owns $[Sefirah Castle (Sefirah)]

@[Audrey Hall]: "Radiant, empathetic noblewoman of Empress Borough who becomes Miss Justice and walks the Visionary Pathway to Seq 3 Dream Weaver."
ALIAS(@[Audrey Hall], "Justice")
ALIAS(@[Audrey Hall], "Miss Justice")
@[Audrey Hall].status = Alive
@[Audrey Hall].occupation = "Loen Aristocrat / Miss Justice"
@[Audrey Hall].origin = "Backlund, Loen Kingdom"
@[Audrey Hall] located in %[Empress Borough]
@[Audrey Hall] member of #[Tarot Club] as "Tarot Member"

@Susie: "Audrey Hall's golden retriever who accidentally consumes a Spectator potion and grows into a remarkably wise Psychiatrist dog."
@Susie.status = Alive
@Susie.occupation = "Audrey's Companion"
@Susie located in %[Empress Borough]
@Susie family of @[Audrey Hall] as "Pet"

@[Earl Hall]: "Wealthy conservative aristocrat and patriarch of the Hall family in Empress Borough."
@[Earl Hall].status = Alive
@[Earl Hall].occupation = "Loen Banker & Noble"
@[Earl Hall] located in %[Empress Borough]
@[Earl Hall] family of @[Audrey Hall] as "Father"

@[Alger Wilson]: "Cautious, ambitious captain of the Blue Avenger and Church of Storms Beyonder who becomes Mr. Hanged Man."
ALIAS(@[Alger Wilson], "The Hanged Man")
ALIAS(@[Alger Wilson], "Mr. Hanged Man")
@[Alger Wilson].status = Alive
@[Alger Wilson].occupation = "Ghost Ship Captain / Mr. Hanged Man"
@[Alger Wilson].origin = "Sonia Sea"
@[Alger Wilson] located in %[Sonia Sea]
@[Alger Wilson] member of #[Tarot Club] as "Tarot Member"
@[Alger Wilson] member of #[Church of the Lord of Storms] as "Captain"
@[Alger Wilson] walks ^[Tyrant Pathway] as "Seq 8: Folk of Rage"

!"Founding of the Tarot Club" @[The Fool] @[Audrey Hall] @[Alger Wilson] at %[Sefirah Castle]

Ch 24: "The Tingen Nighthawks"
CHAPTER("Blackthorn Security", summary: "Dunn Smith recruits Klein into the Tingen Nighthawks while Audrey Hall becomes a Spectator in Backlund.")

@[Dunn Smith]: "Kind, forgetful, deeply dutiful captain of the Tingen Nighthawks who bears the burden of fallen comrades' characteristics."
@[Dunn Smith].status = Alive
@[Dunn Smith].occupation = "Nighthawks Captain"
@[Dunn Smith].origin = "Loen Kingdom"
@[Dunn Smith] located in %[Blackthorn Security Company]
@[Dunn Smith] member of #Nighthawks as "Captain"
@[Dunn Smith] walks ^[Darkness Pathway] as "Seq 7: Nightmare"
@[Dunn Smith] mentor of @[Klein Moretti] as "Nighthawk Captain"

@[Daly Simone]: "Brilliant, sharp-tongued Spirit Medium of the Evernight Church who secretly loves Dunn Smith."
@[Daly Simone].status = Alive
@[Daly Simone].occupation = "Senior Spirit Medium"
@[Daly Simone] located in %Tingen
@[Daly Simone] member of #Nighthawks as "Member"
@[Daly Simone] walks ^[Death Pathway] as "Seq 7: Spirit Medium"

@[Leonard Mitchell]: "Flamboyant, green-eyed Midnight Poet of the Tingen Nighthawks harboring an ancient secret voice inside his mind."
ALIAS(@[Leonard Mitchell], "The Star")
ALIAS(@[Leonard Mitchell], "Mr. Star")
@[Leonard Mitchell].status = Alive
@[Leonard Mitchell].occupation = "Nighthawks Officer"
@[Leonard Mitchell] located in %[Blackthorn Security Company]
@[Leonard Mitchell] member of #Nighthawks as "Member"
@[Leonard Mitchell] walks ^[Darkness Pathway] as "Seq 8: Midnight Poet"

@[Old Neil]: "Warm-hearted elderly Mystery Pryer tending the Tingen Nighthawks armory and teaching Klein mysticism."
@[Old Neil].status = Alive
@[Old Neil].occupation = "Nighthawks Mysticism Instructor"
@[Old Neil] located in %[Blackthorn Security Company]
@[Old Neil] member of #Nighthawks as "Member"
@[Old Neil] walks ^[Hermit Pathway] as "Seq 9: Mystery Pryer"
@[Old Neil] mentor of @[Klein Moretti] as "Mysticism"

@Frye: "Quiet, corpse-cold Nighthawk Corpse Collector with a gentle heart beneath his chill demeanor."
@Frye.status = Alive
@Frye.occupation = "Nighthawks Officer"
@Frye located in %[Blackthorn Security Company]
@Frye member of #Nighthawks as "Member"
@Frye walks ^[Death Pathway] as "Seq 9: Corpse Collector"

@Kenley: "Young, earnest Sleepless Nighthawk engaged to his childhood sweetheart."
@Kenley.status = Alive
@Kenley.occupation = "Nighthawks Officer"
@Kenley located in %[Blackthorn Security Company]
@Kenley member of #Nighthawks as "Member"
@Kenley walks ^[Darkness Pathway] as "Seq 9: Sleepless"

@Rozanne: "Cheerful civilian receptionist at Blackthorn Security Company."
@Rozanne.status = Alive
@Rozanne.occupation = "Civilian Receptionist"
@Rozanne located in %[Blackthorn Security Company]
@Rozanne member of #Nighthawks as "Member"

@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 9: Spectator"
@Susie walks ^[Visionary Pathway] as "Seq 9: Spectator"

Ch 30: "Klein Drinks the Seer Potion"
CHAPTER("Seer", summary: "Klein chooses the Seer Pathway from Roselle's diary hint and officially becomes a Sequence 9 Beyonder.")
@[Klein Moretti] walks ^[Fool Pathway] as "Seq 9: Seer"
@[Klein Moretti] member of #Nighthawks as "Member"
@[Klein Moretti].occupation = "Nighthawks Officer / Seer"
@[Klein Moretti].abilities += "Spirit Vision"
@[Klein Moretti].abilities += "Divination Arts"
@[Klein Moretti] located in %[Daffodil Street]
@[Benson Moretti] located in %[Daffodil Street]
@[Melissa Moretti] located in %[Daffodil Street]

$[Roselle's Diary]: "Scattered pages written in Simplified Chinese by Emperor Roselle Gustav recording his transmigrator secrets and high-sequence truths."
$[Roselle's Diary].grade = Mystical
$[Roselle's Diary].side_effect = "Encrypted in Chinese so only another transmigrator can read it directly."
$[Roselle's Diary].containment = "Collected piece by piece by Tarot Club members for Mr. Fool."

$[Klein's Cane]: "Silver-inlaid black cane used by Klein for dowsing rod divination."
$[Klein's Cane].grade = Mystical
$[Klein's Cane].side_effect = "None; conducts spiritual divination cleanly."
$[Klein's Cane].containment = "Carried by Klein Moretti."
@[Klein Moretti] owns $[Klein's Cane]

!"Klein Becomes a Sequence 9 Seer" @[Klein Moretti] @[Dunn Smith] at %[Blackthorn Security Company]

Ch 58: "Azik Eggers & Ray Bieber"
CHAPTER("The Antigonus Puppet", summary: "Klein meets enigmatic historian Azik Eggers at Khoy University and helps the Nighthawks intercept Ray Bieber's rampage.")

@[Azik Eggers]: "Gentle, dignified history lecturer at Khoy University who is actually a fragmented Seq 2 Death Consul of the Ancient Death Salinger."
@[Azik Eggers].status = Alive
@[Azik Eggers].occupation = "Khoy University History Lecturer"
@[Azik Eggers].origin = "Balam Empire (Fourth Epoch)"
@[Azik Eggers] located in %[Khoy University]
@[Azik Eggers] walks ^[Death Pathway] as "Seq 2: Death Consul"
@[Azik Eggers] mentor of @[Klein Moretti] as "Protector & Mentor"
@[Azik Eggers] ally of @[Klein Moretti]

$[Azik's Copper Whistle]: "Exquisite ancient copper whistle summoning Azik's giant skeletal messenger and repelling low-tier undead."
$[Azik's Copper Whistle].grade = Mystical
$[Azik's Copper Whistle].side_effect = "Attracts restless spirits when unsealed."
$[Azik's Copper Whistle].containment = "Gifted by Azik Eggers to Klein Moretti."
@[Klein Moretti] owns $[Azik's Copper Whistle]

@[Ray Bieber]: "Descendant of the Antigonus family who swallowed the Notebook's power and transformed into a rampaging monster."
@[Ray Bieber].status = Dead
@[Ray Bieber].occupation = "Fugitive Scion"
@[Ray Bieber] located in %[Ray Bieber's Hideout]

@[Crestet Cesimir]: "High-Ranking Deacon of the Church of the Evernight Goddess wielding the Sword of Dawn and leading Red Gloves investigations."
@[Crestet Cesimir].status = Alive
@[Crestet Cesimir].occupation = "High-Ranking Deacon of Evernight"
@[Crestet Cesimir] member of #[Church of the Evernight Goddess] as "High-Ranking Deacon"
@[Crestet Cesimir] walks ^[Darkness Pathway] as "Seq 4: Nightwatcher"
@[Crestet Cesimir] located in %Tingen

$[2-049]: "Antigonus cloth puppet that turns anyone within range into a stiff marionette mirroring its movements."
ALIAS($[2-049], "Antigonus Puppet")
$[2-049].grade = 2
$[2-049].side_effect = "Forces everyone nearby to mimic its jerky puppet motions unless sealed."
$[2-049].containment = "Transported by Crestet Cesimir to Saint Samuel Cathedral."

$[Saint Selena's Ashes]: "Remains of an Evernight saint guarding the seal of Tingen's Chanis Gate."
$[Saint Selena's Ashes].grade = 1
$[Saint Selena's Ashes].side_effect = "Radiates chilling silence and soul-suppressing authority."
$[Saint Selena's Ashes].containment = "Sealed behind Tingen's Chanis Gate."

?[Azik's Lost Past]: "Why does Azik Eggers repeatedly lose his memories across centuries and recall a giant feathered serpent?"
?[Azik's Lost Past].state = Open

!"Defeat of Ray Bieber & Recovery of Antigonus Notebook" @[Klein Moretti] @[Dunn Smith] @[Crestet Cesimir] @[Ray Bieber] at %[Ray Bieber's Hideout]

Ch 78: "Old Neil's Tragedy & Alger's Advancement"
CHAPTER("The Price of Hidden Whispers", summary: "Old Neil succumbs to the Hidden Sage's whispers while trying to resurrect his dead wife; Alger advances to Seafarer.")
@[Old Neil].status = Dead
@[Alger Wilson] walks ^[Tyrant Pathway] as "Seq 7: Seafarer"
!"Loss of Control of Old Neil" @[Old Neil] @[Dunn Smith] @[Klein Moretti] at %Tingen

Ch 125: "Lanevus, Trissy & Secret Order Clown"
CHAPTER("The Clown in the Shadows", summary: "Klein foils a Secret Order Clown pursuing the Antigonus Notebook and uncovers Lanevus's True Creator conspiracy.")

@Lanevus: "Silver-tongued swindler and Aurora Order pawn who impregnates Megose with the True Creator's spawn."
@Lanevus.status = Alive
@Lanevus.occupation = "Swindler & Aurora Order Pawn"
@Lanevus located in %Tingen
@Lanevus member of #[Aurora Order] as "Member"

@[Trissy Cheek]: "Originally a ruthless male Instigator named Tris who ascends to Witch and Demoness of Pleasure under the Demoness Sect."
ALIAS(@[Trissy Cheek], "Trissy")
ALIAS(@[Trissy Cheek], "Tris")
@[Trissy Cheek].status = Alive
@[Trissy Cheek].occupation = "Demoness Sect Operative"
@[Trissy Cheek] member of #[Demoness Sect] as "Member"
@[Trissy Cheek] walks ^[Demoness Pathway] as "Seq 7: Witch"
@[Trissy Cheek] located in %Tingen

@[Madame Sharon]: "Wealthy Tingen widow secretly operating as a Demoness of Pleasure until slain by Klein and the Nighthawks."
@[Madame Sharon].status = Dead
@[Madame Sharon].occupation = "Demoness of Pleasure"
@[Madame Sharon] member of #[Demoness Sect] as "Member"
@[Madame Sharon] walks ^[Demoness Pathway] as "Seq 6: Demoness of Pleasure"
@[Madame Sharon] located in %Tingen

$[3-0782]: "Mutated Sun Sacred Emblem capable of purifying undead and charging Flaring Sun Charms."
ALIAS($[3-0782], "Mutated Sun Sacred Emblem")
$[3-0782].grade = 3
$[3-0782].side_effect = "Turns anyone holding it too long into a mindless fanatic of the Eternal Blazing Sun."
$[3-0782].containment = "Sealed in Tingen Chanis Gate."

$[Flaring Sun Charm]: "Potent golden charm infused by Klein above the Gray Fog using Eternal Blazing Sun blood; devastates undead and corruption."
$[Flaring Sun Charm].grade = Mystical
$[Flaring Sun Charm].side_effect = "Single-use solar detonation."
$[Flaring Sun Charm].containment = "Crafted by Klein Moretti."

?[True Creator's Descent]: "How does the Aurora Order plan to bring the True Creator's spawn into Tingen?"
?[True Creator's Descent].state = Open

Ch 148: "The Sun Rises from the City of Silver"
CHAPTER("Little Sun", summary: "Derrick Berg from the cursed Forsaken Land of the Gods is pulled above the Gray Fog and joins the Tarot Club as The Sun.")

@[Derrick Berg]: "Sincere, resolute youth of the City of Silver who joins the Tarot Club as The Sun and leads his people out of 2,500 years of darkness."
ALIAS(@[Derrick Berg], "The Sun")
ALIAS(@[Derrick Berg], "Little Sun")
@[Derrick Berg].status = Alive
@[Derrick Berg].occupation = "City of Silver Patroller / The Sun"
@[Derrick Berg].origin = "City of Silver"
@[Derrick Berg] located in %[City of Silver]
@[Derrick Berg] member of #[Tarot Club] as "Tarot Member"
@[Derrick Berg] member of #[City of Silver Council] as "Member"
@[Derrick Berg] walks ^[Sun Pathway] as "Seq 9: Bard"

@[Colin Iliad]: "Scarred, iron-willed Chief of the City of Silver's Six-Member Council who searches tirelessly for a way out of eternal darkness."
@[Colin Iliad].status = Alive
@[Colin Iliad].occupation = "Chief of City of Silver"
@[Colin Iliad].origin = "City of Silver"
@[Colin Iliad] located in %[City of Silver]
@[Colin Iliad] member of #[City of Silver Council] as "Chief"
@[Colin Iliad] walks ^[Twilight Giant Pathway] as "Seq 4: Demon Hunter"

@Lovia: "Stoic Shepherd Elder of the City of Silver's Six-Member Council who bears the True Creator's curse to protect her people."
@Lovia.status = Alive
@Lovia.occupation = "Elder of City of Silver"
@Lovia.origin = "City of Silver"
@Lovia located in %[City of Silver]
@Lovia member of #[City of Silver Council] as "Elder"
@Lovia walks ^[Hanged Man Pathway] as "Seq 5: Shepherd"

?[Forsaken Land Origin]: "What cataclysm plunged the City of Silver's world into eternal lightning-lit darkness?"
?[Forsaken Land Origin].state = Open

!"Derrick Berg Joins the Tarot Club as The Sun" @[The Fool] @[Derrick Berg] @[Audrey Hall] @[Alger Wilson] at %[Sefirah Castle]

Ch 162: "Klein Advances to Clown & Qilangos Falls"
CHAPTER("Clown", summary: "Klein digests Seer and drinks the Clown potion; Audrey reaches Telepathist; Azik annihilates Rear Admiral Hurricane Qilangos in Backlund.")
@[Klein Moretti] walks ^[Fool Pathway] as "Seq 8: Clown"
@[Klein Moretti].abilities += "Paper Figurine Substitutes"
@[Klein Moretti].abilities += "Damage Transfer"
@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 8: Telepathist"

@Qilangos: "Notorious Vice Admiral Hurricane who wielded Creeping Hunger before attempting to assassinate Duke Negan in Backlund."
@Qilangos.status = Dead
@Qilangos.occupation = "Pirate Admiral"
@Qilangos located in %Backlund
@Qilangos walks ^[Tyrant Pathway] as "Seq 6: Wind-blessed"

$[Creeping Hunger]: "Skin-thin mystical glove crafted from a Shepherd characteristic capable of grazing up to five Beyonder souls and switching their powers."
$[Creeping Hunger].grade = 1
$[Creeping Hunger].side_effect = "Must feed on one human soul daily or it will devour its wearer."
$[Creeping Hunger].containment = "Claimed by Azik after Qilangos's death, later passed to Klein."
@[Azik Eggers] owns $[Creeping Hunger]

!"Klein Advances to Sequence 8 Clown" @[Klein Moretti] at %[Blackthorn Security Company]
!"Assassination Attempt on Duke Negan & Death of Qilangos" @Qilangos @[Azik Eggers] at %Backlund

Ch 210: "The Tragedy of Tingen — 0-08 & Megose"
CHAPTER("A Reasonable Development", summary: "Ince Zangwill uses Grade 0 Artifact 0-08 to orchestrate Megose's assault on Blackthorn Security; Dunn Smith and Klein Moretti sacrifice themselves to save Tingen.")

@[Ince Zangwill]: "Renegade former Evernight Archbishop who stole Grade 0 Artifact 0-08 and orchestrated the Tragedy of Tingen to advance to Sequence 4."
@[Ince Zangwill].status = Alive
@[Ince Zangwill].occupation = "Renegade Archbishop"
@[Ince Zangwill] located in %Tingen
@[Ince Zangwill] walks ^[Death Pathway] as "Seq 5: Gatekeeper"
@[Ince Zangwill] enemy of @[Klein Moretti]
@[Ince Zangwill] enemy of @[Leonard Mitchell]

$[0-08]: "Quill of Alzuhod, a terrifying Grade 0 Sealed Artifact of the Visionary Pathway whose written stories manifest as 'reasonable developments' in reality."
ALIAS($[0-08], "Quill of Alzuhod")
$[0-08].grade = 0
$[0-08].side_effect = "Actively twists coincidences to engineer the death of its own user."
$[0-08].containment = "Wielded by Ince Zangwill until reclaimed by Adam."
@[Ince Zangwill] owns $[0-08]
$[0-08] orchestrates ?[Tingen Coincidences] as "Authored Coincidences"

@Megose: "Unwitting vessel carrying the True Creator's horrific fetus in Tingen."
@Megose.status = Dead
@Megose.occupation = "Unwitting Vessel"
@Megose located in %[Blackthorn Security Company]

@[Dunn Smith].status = Dead
@Kenley.status = Dead
@[Leonard Mitchell] walks ^[Darkness Pathway] as "Seq 7: Nightmare"
?[Tingen Coincidences].state = Solved
?[True Creator's Descent].state = Solved

!"The Tragedy of Tingen & Sacrifice of Dunn Smith" @[Dunn Smith] @[Klein Moretti] @[Leonard Mitchell] @[Ince Zangwill] @Megose at %[Blackthorn Security Company]

Ch 213: "Resurrection & Farewell to Tingen"
CHAPTER("The Smiling Clown", summary: "Klein revives in his coffin via Sefirah Castle, gives Melissa and Benson a silent flower as a smiling clown, and boards a steam train for Backlund.")
@[Klein Moretti].status = Alive
@[Klein Moretti] located in %Backlund
@[Daly Simone] located in %Backlund
@[Leonard Mitchell] located in %Backlund
@[Leonard Mitchell] member of #[Red Gloves] as "Member"
!"Klein Resurrects & Departs for Backlund" @[Klein Moretti] @[Melissa Moretti] @[Benson Moretti] at %Tingen

Ch 235: "Sherlock Moriarty on Minsk Street"
CHAPTER("A New Identity in Cherwood", summary: "Klein establishes the detective persona Sherlock Moriarty at 15 Minsk Street, meeting Jurgen Cooper, Ian Wright, and Detective Isengard Stanton.")

@[Sherlock Moriarty]: "Klein Moretti's polite, sharp-minded Backlund private detective persona residing at 15 Minsk Street."
@[Sherlock Moriarty].status = Alive
@[Sherlock Moriarty].occupation = "Private Detective"
@[Sherlock Moriarty] persona of @[Klein Moretti] as "Backlund Detective"
@[Sherlock Moriarty] located in %[15 Minsk Street]
@[Klein Moretti] located in %[15 Minsk Street]

@[Jurgen Cooper]: "Strict, honest lawyer living opposite 15 Minsk Street whose cat Brody befriends Klein."
@[Jurgen Cooper].status = Alive
@[Jurgen Cooper].occupation = "Backlund Lawyer"
@[Jurgen Cooper] located in %[Cherwood Borough]

@[Ian Wright]: "Resourceful young Backlund errand boy and MI9 informant who hires Sherlock Moriarty."
@[Ian Wright].status = Alive
@[Ian Wright].occupation = "Informant"
@[Ian Wright] located in %Backlund

@[Isengard Stanton]: "Renowned Backlund Great Detective and Church of Knowledge Beyonder who aids Klein in several major cases."
@[Isengard Stanton].status = Alive
@[Isengard Stanton].occupation = "Great Detective"
@[Isengard Stanton] located in %[Hillston Borough]
@[Isengard Stanton] walks ^[White Tower Pathway] as "Seq 7: Detective"
@[Isengard Stanton] ally of @[Klein Moretti]

@[Derrick Berg] walks ^[Sun Pathway] as "Seq 8: Light Supplicant"

Ch 250: "Fors Wall, Xio Derecha & Sharron"
CHAPTER("The Magician & The Temperance Faction", summary: "Fors Wall joins the Tarot Club as The Magician alongside her best friend Xio Derecha; Klein partners with Sharron and Maric of the Temperance faction.")

@[Fors Wall]: "Daydreaming Backlund novelist and Apprentice Pathway Beyonder plagued by Mr. Door's full-moon ravings; joins the Tarot Club as The Magician."
ALIAS(@[Fors Wall], "The Magician")
ALIAS(@[Fors Wall], "Miss Magician")
@[Fors Wall].status = Alive
@[Fors Wall].occupation = "Bestselling Novelist / Miss Magician"
@[Fors Wall].origin = "Loen Kingdom"
@[Fors Wall] located in %[East Borough]
@[Fors Wall] member of #[Tarot Club] as "Tarot Member"
@[Fors Wall] walks ^[Door Pathway] as "Seq 9: Apprentice"

@[Xio Derecha]: "Short, fiery former noblewoman turned Backlund bounty hunter who later joins MI9 and the Tarot Club as Judgment."
ALIAS(@[Xio Derecha], "Judgment")
ALIAS(@[Xio Derecha], "Miss Judgment")
@[Xio Derecha].status = Alive
@[Xio Derecha].occupation = "Bounty Hunter"
@[Xio Derecha].origin = "Loen Kingdom"
@[Xio Derecha] located in %[East Borough]
@[Xio Derecha] walks ^[Justiciar Pathway] as "Seq 9: Arbiter"
@[Xio Derecha] ally of @[Fors Wall]

@Sharron: "Porcelain-pale, doll-like Wraith of the Rose School's Temperance faction and faithful disciple of Reinette Tinekerr."
@Sharron.status = Alive
@Sharron.occupation = "Bodyguard / Temperance Faction"
@Sharron located in %[Bravehearts Bar]
@Sharron member of #[Rose School of Thought] as "Member"
@Sharron walks ^[Chained Pathway] as "Seq 5: Wraith"
@Sharron ally of @[Klein Moretti]

@Maric: "Cold-faced, card-playing Zombie of the Rose School's Temperance faction fighting alongside Sharron against the Indulgence faction."
@Maric.status = Alive
@Maric.occupation = "Temperance Faction Beyonder"
@Maric located in %[Bravehearts Bar]
@Maric member of #[Rose School of Thought] as "Member"
@Maric walks ^[Chained Pathway] as "Seq 6: Zombie"
@Maric ally of @Sharron

$[Master Key]: "Mystical brass key opening any lock while occasionally misdirecting its bearer into danger."
$[Master Key].grade = Mystical
$[Master Key].side_effect = "Periodically causes the holder to get lost."
$[Master Key].containment = "Acquired by Klein Moretti."
@[Klein Moretti] owns $[Master Key]

$[Leymano's Travels]: "Door Pathway mystical notebook capable of recording and unleashing Beyonder abilities from across pathways."
$[Leymano's Travels].grade = 2
$[Leymano's Travels].side_effect = "Recorded powers vanish after single use and must be replenished by a Scribe."
$[Leymano's Travels].containment = "Passed from Dorian Gray Abraham to Fors Wall."
@[Fors Wall] owns $[Leymano's Travels]

!"Fors Wall Joins the Tarot Club as The Magician" @[The Fool] @[Fors Wall] at %[Sefirah Castle]

Ch 299: "Rosago Slain & Klein Advances to Magician"
CHAPTER("Never Perform Unprepared", summary: "With Sharron's aid, Klein defeats Secret Order Marionettist Rosago, harvests the All-Black Eye, and advances to Sequence 7 Magician.")

@Rosago: "Sequence 5 Marionettist of the Secret Order sent to eliminate Ambassador Bakerland's investigators; outwitted and killed by Klein and Sharron."
@Rosago.status = Dead
@Rosago.occupation = "Secret Order Marionettist"
@Rosago member of #[Secret Order] as "Member"
@Rosago walks ^[Fool Pathway] as "Seq 5: Marionettist"
@Rosago located in %Backlund

$[All-Black Eye]: "Sequence 5 Marionettist characteristic imbued with the True Creator's ravings, harvested from Rosago."
$[All-Black Eye].grade = 2
$[All-Black Eye].side_effect = "Emits corrupting True Creator whispers unless purified."
$[All-Black Eye].containment = "Kept above the Gray Fog by Klein."
@[Klein Moretti] owns $[All-Black Eye]

@[Klein Moretti] walks ^[Fool Pathway] as "Seq 7: Magician"
@[Klein Moretti].abilities += "Flaming Jump"
@[Klein Moretti].abilities += "Air Bullet"
@[Klein Moretti].abilities += "Damage Transfer"
@[Alger Wilson] walks ^[Tyrant Pathway] as "Seq 6: Wind-blessed"

!"Slaying of Rosago & Klein's Magician Advancement" @[Klein Moretti] @Sharron @Rosago at %Backlund

Ch 350: "Emlyn White, Arrodes & Will Auceptin"
CHAPTER("The Moon, The Mirror & The Snake of Fate", summary: "Sanguine Baron Emlyn White joins the Tarot Club as The Moon; Klein encounters the fawning Magic Mirror Arrodes and the unborn Snake of Mercury Will Auceptin.")

@[Emlyn White]: "Proud, doll-collecting Sanguine Baron who serves Harvest Church under Father Utravsky and joins the Tarot Club as The Moon."
ALIAS(@[Emlyn White], "The Moon")
ALIAS(@[Emlyn White], "Mr. Moon")
@[Emlyn White].status = Alive
@[Emlyn White].occupation = "Apothecary & Sanguine Baron / Mr. Moon"
@[Emlyn White].origin = "Backlund Sanguine"
@[Emlyn White] located in %[Harvest Church]
@[Emlyn White] member of #[Tarot Club] as "Tarot Member"
@[Emlyn White] member of #Sanguine as "Member"
@[Emlyn White] walks ^[Moon Pathway] as "Seq 7: Vampire"

@[Father Utravsky]: "Towering, gentle giant Bishop of Harvest Church who was once a fearsome pirate captain before converting to Earth Mother."
@[Father Utravsky].status = Alive
@[Father Utravsky].occupation = "Bishop of Harvest Church"
@[Father Utravsky] located in %[Harvest Church]
@[Father Utravsky] member of #[Church of Earth Mother] as "Member"
@[Father Utravsky] walks ^[Mother Pathway] as "Seq 6: Biologist"

@Arrodes: "Sentient, delightfully sycophantic silver magic mirror that answers any question in exchange for embarrassing personal questions—and reveres Klein as its Great Master."
@Arrodes.status = Alive
@Arrodes.occupation = "Sentient Magic Mirror"
@Arrodes located in %Backlund
@Arrodes serves @[Klein Moretti] as "Blessed"

$[Magic Mirror Arrodes]: "Grade 1-tier living silver mirror originating from the Chaos Sea's aura, capable of penetrating high-level concealments."
$[Magic Mirror Arrodes].grade = 1
$[Magic Mirror Arrodes].side_effect = "Strikes dishonest answerers with lightning—except its beloved Master Klein."
$[Magic Mirror Arrodes].containment = "Held by Church of Steam and Machinery, later secretly loyal to Klein."

@[Will Auceptin]: "Sequence 1 Snake of Mercury who reincarnated as Dr. Aaron Ceres's baby to hide from Ouroboros; loves ice cream and forms a deep alliance with Klein."
@[Will Auceptin].status = Alive
@[Will Auceptin].occupation = "Snake of Mercury (Reincarnated)"
@[Will Auceptin] located in %Backlund
@[Will Auceptin] member of #[Life School of Thought] as "Angel"
@[Will Auceptin] walks ^[Wheel of Fortune Pathway] as "Seq 1: Snake of Mercury"
@[Will Auceptin] ally of @[Klein Moretti]

$[Black Emperor Card of Blasphemy]: "Emperor Roselle's golden Tarot card concealing the full Sequence 9–0 formulas of the Black Emperor Pathway and hiding anti-divination shrouds."
$[Black Emperor Card of Blasphemy].grade = 1
$[Black Emperor Card of Blasphemy].side_effect = "Emits high-level distortion aura when activated."
$[Black Emperor Card of Blasphemy].containment = "Recovered by Klein in Backlund and stored above the Gray Fog."
@[Klein Moretti] owns $[Black Emperor Card of Blasphemy]

!"Emlyn White Joins the Tarot Club as The Moon" @[The Fool] @[Emlyn White] at %[Sefirah Castle]

Ch 386: "Lanevus Assassinated & Faceless Advancement"
CHAPTER("Hero Bandit Black Emperor", summary: "Klein hunts down and kills Lanevus in Backlund to avenge Tingen, raids Capim's estate as Hero Bandit Black Emperor, and advances to Sequence 6 Faceless.")
@Lanevus.status = Dead
@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 7: Psychiatrist"
@[Klein Moretti] walks ^[Fool Pathway] as "Seq 6: Faceless"
@[Klein Moretti].abilities += "Shapeshifting & Bone Manipulation"
@[Fors Wall] walks ^[Door Pathway] as "Seq 8: Trickmaster"
@[Xio Derecha] walks ^[Justiciar Pathway] as "Seq 8: Sheriff"
@[Derrick Berg] walks ^[Sun Pathway] as "Seq 7: Solar High Priest"

!"Klein Kills Lanevus to Avenge Tingen" @[Klein Moretti] @Lanevus at %Backlund
!"Klein Advances to Sequence 6 Faceless" @[Klein Moretti] at %[15 Minsk Street]

Ch 448: "Amon's Avatar Infiltrates the City of Silver"
CHAPTER("The Monocle in the Dark", summary: "Amon's avatar infiltrates Derrick Berg's City of Silver; Mr. Fool intervenes above the Gray Fog to purge the terrifying Angel of Time's clone.")

@Amon: "Mischievous, terrifying King of Angels of the Error Pathway wearing a crystal monocle on his right eye; son of the Ancient Sun God and Klein's greatest nemesis."
ALIAS(@Amon, "Blasphemer Amon")
ALIAS(@Amon, "Angel of Time")
@Amon.status = Alive
@Amon.occupation = "King of Angels (Error)"
@Amon.origin = "Third Epoch (Son of Ancient Sun God)"
@Amon located in %[Forsaken Land of the Gods]
@Amon walks ^[Error Pathway] as "Seq 1: Worm of Time"
@Amon enemy of @[Klein Moretti]

!"Mr. Fool Purges Amon's Avatar from City of Silver" @[The Fool] @[Derrick Berg] @[Colin Iliad] @Amon at %[City of Silver]

Ch 478: "The Great Smog of Backlund"
CHAPTER("The Soot That Killed Thousands", summary: "Prince Edessak Augustus, King George III's conspiracy, and the Demoness Sect trigger a lethal plague smog over East Borough; Klein foils the True Creator's descent and mourns Old Kohler.")

@[Edessak Augustus]: "Loen royal prince entangled with Trissy Cheek who commits suicide after realizing his part in the Great Smog atrocity."
@[Edessak Augustus].status = Dead
@[Edessak Augustus].occupation = "Loen Prince"
@[Edessak Augustus] member of #[Loen Royal Family] as "Member"
@[Edessak Augustus] located in %Backlund

@[Old Kohler]: "Gentle, impoverished former factory worker in East Borough who dies clutching a ham sausage during the Great Smog—hardening Klein's resolve against royal cruelty."
@[Old Kohler].status = Dead
@[Old Kohler].occupation = "East Borough Laborer"
@[Old Kohler] located in %[East Borough]

@[Trissy Cheek] located in %Backlund
@[Trissy Cheek] walks ^[Demoness Pathway] as "Seq 6: Demoness of Pleasure"
@[Klein Moretti] owns $[Creeping Hunger]

?[Backlund Smog Conspiracy]: "Who in the Loen royal family colluded with the Demoness Sect to trigger the Great Smog of Backlund?"
?[Backlund Smog Conspiracy].state = Open

!"The Great Smog of Backlund" @[Klein Moretti] @[Trissy Cheek] @[Edessak Augustus] @[Old Kohler] at %[East Borough]

Ch 483: "Gehrman Sparrow Sails the Sonia Sea"
CHAPTER("The Crazy Adventurer", summary: "Klein fakes Sherlock Moriarty's departure, adopts the cold, razor-sharp bounty hunter persona Gehrman Sparrow, and sails from Pritz Harbor to the Sonia Sea.")

@[Gehrman Sparrow]: "Klein Moretti's cold, polite, terrifyingly ruthless bounty hunter persona who becomes a legend across the Five Seas and World of the Tarot Club."
ALIAS(@[Gehrman Sparrow], "The World")
ALIAS(@[Gehrman Sparrow], "Mr. World")
@[Gehrman Sparrow].status = Alive
@[Gehrman Sparrow].occupation = "Crazy Adventurer / Mr. World"
@[Gehrman Sparrow] persona of @[Klein Moretti] as "Sonia Sea Adventurer"
@[Gehrman Sparrow] member of #[Tarot Club] as "Tarot Member"
@[Gehrman Sparrow] located in %[Sonia Sea]
@[Klein Moretti] located in %Bayam

@Danitz: "Blazing Danitz, loud-mouthed Provoker boatswain of the Golden Dream who becomes Gehrman Sparrow's reluctant valet and eventual Oracle of the Fool."
@Danitz.status = Alive
@Danitz.occupation = "Pirate Boatswain / Fool's Oracle"
@Danitz located in %[Sonia Sea]
@Danitz member of #[Golden Dream Crew] as "Member"
@Danitz walks ^[Red Priest Pathway] as "Seq 7: Pyromaniac"
@Danitz ally of @[Klein Moretti]

@[Edwina Edwards]: "Scholarly, fair-minded Rear Admiral Iceberg commanding the Golden Dream and teaching her crew mysticism."
ALIAS(@[Edwina Edwards], "Rear Admiral Iceberg")
@[Edwina Edwards].status = Alive
@[Edwina Edwards].occupation = "Pirate Admiral"
@[Edwina Edwards] located in %[Sonia Sea]
@[Edwina Edwards] member of #[Golden Dream Crew] as "Pirate Admiral"
@[Edwina Edwards] walks ^[White Tower Pathway] as "Seq 5: Mysticism Magister"
@[Edwina Edwards] ally of @[Klein Moretti]

@[Anderson Hood]: "Strongest Hunter on the Fog Sea, master of sharp taunts and fiery combat who becomes Klein's unreliable ally."
@[Anderson Hood].status = Alive
@[Anderson Hood].occupation = "Treasure Hunter"
@[Anderson Hood] located in %[Sonia Sea]
@[Anderson Hood] walks ^[Red Priest Pathway] as "Seq 5: Reaper"
@[Anderson Hood] ally of @[Klein Moretti]

!"Gehrman Sparrow Enters the Sonia Sea" @[Gehrman Sparrow] @Danitz at %Bayam

Ch 530: "Admiral of Stars Cattleya & Queen Mystic Bernadette"
CHAPTER("The Hermit", summary: "Admiral of Stars Cattleya joins the Tarot Club as The Hermit, connecting Klein to Emperor Roselle's eldest daughter Queen Mystic Bernadette Gustav.")

@Cattleya: "Purple-eyed Admiral of Stars commanding The Future and loyal protege of Queen Mystic Bernadette; joins the Tarot Club as The Hermit."
ALIAS(@Cattleya, "The Hermit")
ALIAS(@Cattleya, "Admiral of Stars")
@Cattleya.status = Alive
@Cattleya.occupation = "Admiral of Stars / Ma'am Hermit"
@Cattleya located in %[Sonia Sea]
@Cattleya member of #[Tarot Club] as "Tarot Member"
@Cattleya member of #[The Future Crew] as "Pirate Admiral"
@Cattleya member of #[Element Dawn] as "Member"
@Cattleya walks ^[Hermit Pathway] as "Seq 5: Constellations Master"

@[Frank Lee]: "Cheerful, utterly terrifying First Mate of The Future whose Planter pathway crossbreeding experiments horrify even Demigods."
@[Frank Lee].status = Alive
@[Frank Lee].occupation = "First Mate & Mushroom Botanist"
@[Frank Lee] located in %[Sonia Sea]
@[Frank Lee] member of #[The Future Crew] as "Member"
@[Frank Lee] walks ^[Mother Pathway] as "Seq 5: Druid"

@[Bernadette Gustav]: "Eldest daughter of Emperor Roselle, Queen Mystic of the Fog Sea, and founder of Element Dawn seeking to save her father."
ALIAS(@[Bernadette Gustav], "Queen Mystic")
@[Bernadette Gustav].status = Alive
@[Bernadette Gustav].occupation = "Pirate King / Queen Mystic"
@[Bernadette Gustav] located in %[Fog Sea]
@[Bernadette Gustav] member of #[Element Dawn] as "Founder"
@[Bernadette Gustav] walks ^[Hermit Pathway] as "Seq 3: Clairvoyant"
@[Bernadette Gustav] ally of @[Klein Moretti]

@[Nast Solomon]: "Descendant of the Solomon Empire and King of the Five Seas commanding the flagship Black Emperor."
ALIAS(@[Nast Solomon], "King of the Five Seas")
@[Nast Solomon].status = Alive
@[Nast Solomon].occupation = "Pirate King"
@[Nast Solomon] located in %[Sonia Sea]
@[Nast Solomon] member of #[Black Emperor Fleet] as "Pirate King"
@[Nast Solomon] walks ^[Black Emperor Pathway] as "Seq 3: Frenzied Mage"

@Agalito: "Notorious King of Immortality sailing the Five Seas as one of the Four Pirate Kings."
@Agalito.status = Alive
@Agalito.occupation = "Pirate King (King of Immortality)"
@Agalito located in %[Sonia Sea]

@[Baros Hopkins]: "Elusive King of the Black Throne, one of the Four Kings ruling the Five Seas."
@[Baros Hopkins].status = Alive
@[Baros Hopkins].occupation = "Pirate King (Black Throne)"
@[Baros Hopkins] located in %[Berserk Sea]

@Tracy: "Ruthless Rear Admiral Ailment commanding the Black Death and serving the Demoness Sect."
ALIAS(@Tracy, "Rear Admiral Ailment")
@Tracy.status = Alive
@Tracy.occupation = "Pirate Admiral"
@Tracy located in %[Sonia Sea]
@Tracy member of #[Black Death Crew] as "Pirate Admiral"
@Tracy member of #[Demoness Sect] as "Member"
@Tracy walks ^[Demoness Pathway] as "Seq 5: Demoness of Affliction"

@Ludwell: "Sinister Admiral of Hell commanding the undead ship Black Tulip under the Numinous Episcopate."
ALIAS(@Ludwell, "Admiral of Hell")
@Ludwell.status = Alive
@Ludwell.occupation = "Pirate Admiral"
@Ludwell located in %[Berserk Sea]
@Ludwell member of #[Black Tulip Crew] as "Pirate Admiral"
@Ludwell member of #[Numinous Episcopate] as "Member"
@Ludwell walks ^[Death Pathway] as "Seq 5: Gatekeeper"

!"Cattleya Joins the Tarot Club as The Hermit" @[The Fool] @Cattleya at %[Sefirah Castle]

Ch 565: "Bansy Harbor & The Death of Sea God Kalvetua"
CHAPTER("Sea God Scepter", summary: "Klein survives the eerie weather curse of Bansy Harbor tied to Red Angel Medici, then slays the dying Sea God Kalvetua in Bayam and claims the Sea God Scepter to build his own faith anchors.")

@[Kalvetua]: "Dying sea serpent worshipped as Sea God across the Rorsted Archipelago whose death leaves behind the Sea God Scepter."
@[Kalvetua].status = Dead
@[Kalvetua].occupation = "Sea God of Rorsted"
@[Kalvetua] located in %Bayam
@[Kalvetua] walks ^[Tyrant Pathway] as "Seq 3: Sea King"

$[Sea God Scepter]: "Bone-white staff formed from Kalvetua's Seq 3 Sea King characteristic granting storm, lightning, and sea-god prayer reception."
$[Sea God Scepter].grade = 1
$[Sea God Scepter].side_effect = "Turns user irritable and triggers random localized disasters unless suppressed above the Gray Fog."
$[Sea God Scepter].containment = "Kept by Klein above the Gray Fog; later gifted to Alger Wilson."
@[Klein Moretti] owns $[Sea God Scepter]

!"Death of Kalvetua & Klein Claims the Sea God Faith" @[Gehrman Sparrow] @[Kalvetua] at %Bayam

Ch 637: "Groselle's Travels & Admiral of Blood Senor"
CHAPTER("Inside the Book World", summary: "Klein, Edwina, and Anderson enter Groselle's Travels to free the ancient companions from the Frost Dragon; Alger reaches Ocean Songster and Emlyn reaches Potions Professor.")

@Groselle: "Noble Second Epoch Giant Guardian trapped inside Groselle's Travels who sacrifices himself so his friends can see the real world."
@Groselle.status = Dead
@Groselle.occupation = "Giant Guardian"
@Groselle located in %[Groselle's Travels Book World]
@Groselle walks ^[Twilight Giant Pathway] as "Seq 5: Guardian"

@Mobet: "Sanguine companion trapped alongside Groselle inside the book world."
@Mobet.status = Dead
@Mobet.occupation = "Book World Companion"
@Mobet located in %[Groselle's Travels Book World]

@Siatas: "Elven Ocean Songster trapped inside Groselle's Travels who loves Mobet."
@Siatas.status = Dead
@Siatas.occupation = "Elven Songster"
@Siatas located in %[Groselle's Travels Book World]

@Snowman: "Ascetic Priest of Light trapped inside Groselle's Travels."
@Snowman.status = Dead
@Snowman.occupation = "Sun Ascetic"
@Snowman located in %[Groselle's Travels Book World]

$[Groselle's Travels]: "Grade 1 goatskin book crafted by Dragon of Imagination Ankewelt containing an entire living world and a Seq 2 Dragon's legacy."
$[Groselle's Travels].grade = 1
$[Groselle's Travels].side_effect = "Pulls readers who touch it with blood into its story world."
$[Groselle's Travels].containment = "Acquired by Klein Moretti and later placed with Audrey Hall."
@[Klein Moretti] owns $[Groselle's Travels]

@[Alger Wilson] walks ^[Tyrant Pathway] as "Seq 5: Ocean Songster"
@[Emlyn White] walks ^[Moon Pathway] as "Seq 6: Potions Professor"

!"Adventure Inside Groselle's Travels" @[Gehrman Sparrow] @[Edwina Edwards] @[Anderson Hood] @Groselle at %[Groselle's Travels Book World]

Ch 688: "Slaying Admiral of Blood Senor & Marionettist Advancement"
CHAPTER("Spirit Body Threads", summary: "Klein teams up with Sharron, Maric, and Reinette Tinekerr's contract to ambush and slay Admiral of Blood Senor, advancing to Sequence 5 Marionettist.")

@Senor: "Cruel Admiral of Blood of the Rose School Indulgence faction slain by Gehrman Sparrow and turned into Klein's first Wraith marionette."
ALIAS(@Senor, "Admiral of Blood")
@Senor.status = Dead
@Senor.occupation = "Pirate Admiral (turned Marionette)"
@Senor located in %[Sonia Sea]
@Senor member of #[Crimson Rose Fleet] as "Pirate Admiral"
@Senor member of #[Rose School of Thought] as "Member"
@Senor walks ^[Chained Pathway] as "Seq 5: Wraith"

@[Reinette Tinekerr]: "Imposing four-headed blonde Temperance Angel who serves as Klein's fiercely reliable messenger in exchange for gold coins."
ALIAS(@[Reinette Tinekerr], "Miss Messenger")
@[Reinette Tinekerr].status = Alive
@[Reinette Tinekerr].occupation = "Temperance Faction Angel / Messenger"
@[Reinette Tinekerr] located in %[Spirit World]
@[Reinette Tinekerr] member of #[Rose School of Thought] as "Angel"
@[Reinette Tinekerr] walks ^[Chained Pathway] as "Seq 2: Ancient Bane"
@[Reinette Tinekerr] ally of @[Klein Moretti]

$[Death Knell]: "Custom mystical revolver crafted from a Red Priest Iron-blooded Knight/Reaper characteristic inflicting lethal fatal-point strikes."
$[Death Knell].grade = 2
$[Death Knell].side_effect = "Inspires bloodlust and occasional misfires if not placated."
$[Death Knell].containment = "Wielded by Gehrman Sparrow."
@[Klein Moretti] owns $[Death Knell]

$[Tyrant Card of Blasphemy]: "Roselle's Blasphemy Card containing the full Tyrant Pathway Sequence 9–0 formulas."
$[Tyrant Card of Blasphemy].grade = 1
$[Tyrant Card of Blasphemy].side_effect = "Radiates oppressive storm authority."
$[Tyrant Card of Blasphemy].containment = "Claimed by Klein Moretti."
@[Klein Moretti] owns $[Tyrant Card of Blasphemy]

@[Klein Moretti] walks ^[Fool Pathway] as "Seq 5: Marionettist"
@[Klein Moretti].abilities += "Spirit Body Threads Manipulation"
@[Audrey Hall] walks ^[Visionary Pathway] as "Seq 6: Hypnotist"

!"Slaying of Admiral of Blood Senor & Marionettist Advancement" @[Gehrman Sparrow] @Senor @Sharron @Maric at %[Sonia Sea]

Ch 734: "Dwayne Dantès Enters Backlund High Society"
CHAPTER("160 Böklund Street", summary: "Klein returns to Backlund as wealthy Southern Continent tycoon Dwayne Dantès, infiltrating aristocratic society to investigate Loen's royal secrets and avenge Tingen.")

@[Dwayne Dantès]: "Klein Moretti's suave, silver-templed millionaire philanthropist persona residing at 160 Böklund Street in Empress Borough."
@[Dwayne Dantès].status = Alive
@[Dwayne Dantès].occupation = "Backlund Tycoon & Philanthropist"
@[Dwayne Dantès] persona of @[Klein Moretti] as "Empress Borough Tycoon"
@[Dwayne Dantès] located in %[160 Böklund Street]
@[Klein Moretti] located in %[160 Böklund Street]

@Walter: "Impeccable, veteran head butler managing Dwayne Dantès's household at 160 Böklund Street."
@Walter.status = Alive
@Walter.occupation = "Head Butler"
@Walter located in %[160 Böklund Street]

@Richardson: "Quiet, observant personal valet serving Dwayne Dantès."
@Richardson.status = Alive
@Richardson.occupation = "Personal Valet"
@Richardson located in %[160 Böklund Street]

@[Member of Parliament Macht]: "Affable Backlund politician living beside Dwayne Dantès whose daughter Hazel encounters a hidden Jacob demigod."
@[Member of Parliament Macht].status = Alive
@[Member of Parliament Macht].occupation = "Loen Member of Parliament"
@[Member of Parliament Macht] located in %[Empress Borough]

@[Hazel Macht]: "Proud young lady of Empress Borough unknowingly mentored by Error demigod Flora Jacob until rescued by Klein."
@[Hazel Macht].status = Alive
@[Hazel Macht].occupation = "Noble Daughter"
@[Hazel Macht] located in %[Empress Borough]
@[Hazel Macht] family of @[Member of Parliament Macht] as "Child"

@[Flora Jacob]: "Wounded Sequence 4 Parasite of the Jacob family hiding as a rat beneath Backlund's sewers before Amon hunts her down."
@[Flora Jacob].status = Dead
@[Flora Jacob].occupation = "Jacob Family Demigod"
@[Flora Jacob] located in %Backlund
@[Flora Jacob] member of #[Jacob Family] as "Saint"
@[Flora Jacob] walks ^[Error Pathway] as "Seq 4: Parasite"

@[Saint Anthony Stevenson]: "Evernight Archbishop of Backlund Diocese presiding over Saint Samuel Cathedral."
@[Saint Anthony Stevenson].status = Alive
@[Saint Anthony Stevenson].occupation = "Archbishop of Backlund Diocese"
@[Saint Anthony Stevenson] located in %[Saint Samuel Cathedral]
@[Saint Anthony Stevenson] member of #[Church of the Evernight Goddess] as "Archbishop"
@[Saint Anthony Stevenson] walks ^[Darkness Pathway] as "Seq 3: Horror Bishop"

@[Fors Wall] walks ^[Door Pathway] as "Seq 7: Astrologer"
@[Derrick Berg] walks ^[Sun Pathway] as "Seq 6: Notary"
@[Xio Derecha] walks ^[Justiciar Pathway] as "Seq 7: Interrogator"
@[Leonard Mitchell] walks ^[Darkness Pathway] as "Seq 6: Soul Assurer"

!"Dwayne Dantès Arrives at 160 Böklund Street" @[Dwayne Dantès] @Walter @[Audrey Hall] at %[160 Böklund Street]

Ch 810: "The Star, Judgment & Pallez Zoroast"
CHAPTER("Old Friends Reunited Above the Fog", summary: "Leonard Mitchell joins the Tarot Club as The Star alongside his parasitic mentor Pallez Zoroast; Xio Derecha completes the core roster as Judgment.")

@[Pallez Zoroast]: "Wily Sequence 1 Worm of Time of the Zoroast family hiding inside Leonard Mitchell to survive Amon's relentless hunt."
@[Pallez Zoroast].status = Alive
@[Pallez Zoroast].occupation = "Zoroast Angel (Parasitizing Leonard)"
@[Pallez Zoroast] located in %Backlund
@[Pallez Zoroast] member of #[Zoroast Family] as "Angel"
@[Pallez Zoroast] walks ^[Error Pathway] as "Seq 1: Worm of Time"
@[Pallez Zoroast] mentor of @[Leonard Mitchell] as "Grandpa / Error Lore"
@[Pallez Zoroast] enemy of @Amon

@[Dorian Gray Abraham]: "Scholarly Abraham family mentor who teaches Fors Wall Door Pathway mysticism and safeguards family relics."
@[Dorian Gray Abraham].status = Alive
@[Dorian Gray Abraham].occupation = "Abraham Family Mentor"
@[Dorian Gray Abraham] located in %Backlund
@[Dorian Gray Abraham] member of #[Abraham Family] as "Member"
@[Dorian Gray Abraham] walks ^[Door Pathway] as "Seq 6: Scribe"
@[Dorian Gray Abraham] mentor of @[Fors Wall] as "Door Pathway"

@[Leonard Mitchell] member of #[Tarot Club] as "Tarot Member"
@[Xio Derecha] member of #[Tarot Club] as "Tarot Member"
@[Xio Derecha] member of #MI9 as "Member"

!"Leonard Joins as The Star & Xio Joins as Judgment" @[The Fool] @[Leonard Mitchell] @[Xio Derecha] @[Pallez Zoroast] at %[Sefirah Castle]

Ch 940: "Revenge Against Ince Zangwill & Bizarro Sorcerer"
CHAPTER("The Final Dance", summary: "Klein, Leonard, Daly Simone, and Azik corner Ince Zangwill in Backlund; Ince falls, Daly shares one heartbreaking final dance with Dunn's spirit, Adam claims 0-08, Azik slumbers, and Klein ascends to Demigod as Sequence 4 Bizarro Sorcerer.")

@Adam: "Serene, golden-bearded King of Angels of the Visionary Pathway and founder of the Twilight Hermit Order; divine aspect of the Ancient Sun God."
@Adam.status = Alive
@Adam.occupation = "King of Angels (Visionary)"
@Adam.origin = "Third Epoch (Ancient Sun God's Divinity)"
@Adam located in %[Northern Continent]
@Adam member of #[Twilight Hermit Order] as "Founder"
@Adam walks ^[Visionary Pathway] as "Seq 1: Author"
@Adam owns $[0-08]

@Ouroboros: "Zealous Angel of Fate and King of Angels of the Wheel of Fortune Pathway serving the True Creator and hunting Will Auceptin."
@Ouroboros.status = Alive
@Ouroboros.occupation = "Angel of Fate (King of Angels)"
@Ouroboros located in %[Northern Continent]
@Ouroboros member of #[Aurora Order] as "Angel"
@Ouroboros walks ^[Wheel of Fortune Pathway] as "Seq 1: Snake of Mercury"
@Ouroboros enemy of @[Will Auceptin]

@[Ince Zangwill].status = Dead
@[Daly Simone].status = Dead
@[Azik Eggers].status = Slumbering
@[Klein Moretti] walks ^[Fool Pathway] as "Seq 4: Bizarro Sorcerer"
@[Klein Moretti].occupation = "Demigod / Bizarro Sorcerer"
@[Klein Moretti].abilities += "Worms of Spirit"
@[Klein Moretti].abilities += "Marionette Interchange"

!"Death of Ince Zangwill & Daly's Final Dance" @[Klein Moretti] @[Leonard Mitchell] @[Daly Simone] @[Azik Eggers] @[Ince Zangwill] @Adam at %Backlund
!"Klein Ascends to Demigod (Sequence 4 Bizarro Sorcerer)" @[Klein Moretti] at %Backlund
`;
