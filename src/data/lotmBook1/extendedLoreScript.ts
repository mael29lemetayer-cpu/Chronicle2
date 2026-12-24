/**
 * Extended Lord of the Mysteries Book 1 Cast, Ancient Gods, Sealed Artifacts,
 * Uniquenesses, Mysteries, Quotes, and Intermediate Timeline Events (Ch 1–1394).
 * Strictly Book 1 canon. Zero Circle of Inevitability content.
 */

export const BOOK1_EXTENDED_LORE_SCRIPT = `
Ch 18: "Tingen Academics, Nighthawks & Mystical Items"
@[Quentin Cohen]: "Senior Associate Professor of History at Khoy University who mentored Klein Moretti and recommended him for interviews."
@[Quentin Cohen].status = Alive
@[Quentin Cohen].occupation = "History Professor"
@[Quentin Cohen] located in %[Khoy University]

@[Royale Reideen]: "Calm, scholarly female Nighthawk of the Tingen squad who excels in ritual magic and mysticism."
@[Royale Reideen].status = Alive
@[Royale Reideen].occupation = "Nighthawks Officer"
@[Royale Reideen] located in %[Blackthorn Security Company]
@[Royale Reideen] member of #Nighthawks as "Member"
@[Royale Reideen] walks ^[Darkness Pathway] as "Seq 9: Sleepless"

@[Selena Wood]: "Melissa Moretti's close friend at Tingen Technical School whose mirror divination briefly draws supernatural trouble."
@[Selena Wood].status = Alive
@[Selena Wood].occupation = "Technical School Student"
@[Selena Wood] located in %Tingen

@Elizabeth: "Selena Wood's sharp-eyed friend who introduces Klein to the Tingen Divination Club."
@Elizabeth.status = Alive
@Elizabeth.occupation = "Student"
@Elizabeth located in %Tingen

@[Hanass Vincent]: "Tingen Divination Club member secretly affiliated with the Aurora Order who perishes after encountering the True Creator's aura."
@[Hanass Vincent].status = Dead
@[Hanass Vincent].occupation = "Divination Club Member"
@[Hanass Vincent] located in %[Tingen Divination Club]
@[Hanass Vincent] member of #[Aurora Order] as "Member"

@[Sirius Arapis]: "Aurora Order operative in Tingen who tracks down the Antigonus Notebook before Klein and the Nighthawks neutralize him."
@[Sirius Arapis].status = Dead
@[Sirius Arapis].occupation = "Aurora Order Operative"
@[Sirius Arapis] located in %Tingen
@[Sirius Arapis] member of #[Aurora Order] as "Member"

@[Hood Eugen]: "Psychology Alchemists Psychiatrist at Tingen's asylum who treats Lanevus's victims and draws Klein's attention to the Spectator order."
@[Hood Eugen].status = Dead
@[Hood Eugen].occupation = "Asylum Psychiatrist"
@[Hood Eugen] located in %Tingen
@[Hood Eugen] member of #[Psychology Alchemists] as "Member"
@[Hood Eugen] walks ^[Visionary Pathway] as "Seq 7: Psychiatrist"

$[Sun Brooch]: "Golden mystical brooch radiating purifying solar warmth, acquired by Klein in Tingen to ward off undead and cold."
$[Sun Brooch].grade = Mystical
$[Sun Brooch].side_effect = "Dries out nearby moisture and causes heat exhaustion over time."
$[Sun Brooch].containment = "Used by Klein in Volume 1."

$[Sword of Dawn]: "Radiant broadsword wielded by High-Ranking Deacon Crestet Cesimir capable of cleaving through evil spirits and illusions."
$[Sword of Dawn].grade = 2
$[Sword of Dawn].side_effect = "Drains the wielder's vitality if swung recklessly."
$[Sword of Dawn].containment = "Carried by Crestet Cesimir."
@[Crestet Cesimir] owns $[Sword of Dawn]

$[Evernight Holy Emblem]: "Dark silver star-speckled sacred emblem worn by Nighthawks for nocturnal prayers and spirit warding."
$[Evernight Holy Emblem].grade = Mystical
$[Evernight Holy Emblem].side_effect = "None."
$[Evernight Holy Emblem].containment = "Standard Nighthawk issue."

$[Slumber Charm]: "Silver charm inscribed in Hermes that induces deep nocturnal sleep upon chanting 'Crimson'."
$[Slumber Charm].grade = Mystical
$[Slumber Charm].side_effect = "Single-use charm."
$[Slumber Charm].containment = "Crafted by Klein Moretti."

$[Requiem Charm]: "Evernight charm soothing rampaging spirits and pacifying wraiths."
$[Requiem Charm].grade = Mystical
$[Requiem Charm].side_effect = "Single-use charm."
$[Requiem Charm].containment = "Crafted by Klein Moretti."

$[3-0611]: "Tranquil Hair—Grade 3 Tingen Chanis Gate artifact that calms frantic emotions while slowly numbing human empathy."
ALIAS($[3-0611], "Tranquil Hair")
$[3-0611].grade = 3
$[3-0611].side_effect = "Gradually erodes all emotional response."
$[3-0611].containment = "Sealed behind Tingen Chanis Gate."

!"Klein Joins the Tingen Divination Club" @[Klein Moretti] @Elizabeth @[Hanass Vincent] at %[Tingen Divination Club]
!"Pursuit of Sirius Arapis & Aurora Order Clues" @[Klein Moretti] @[Dunn Smith] @[Sirius Arapis] at %Tingen
!"Nighthawks Raid Madame Sharon's Manor" @[Klein Moretti] @[Dunn Smith] @[Leonard Mitchell] @[Madame Sharon] at %Tingen
!"Encounter with Psychiatrist Hood Eugen" @[Klein Moretti] @[Hood Eugen] at %Tingen

Ch 260: "Backlund Society, Sanguine & Underground Brokers"
@[Mike Joseph]: "Courageous Backlund Daily Observer journalist who investigates East Borough's poverty and later reports on the World War."
@[Mike Joseph].status = Alive
@[Mike Joseph].occupation = "Investigative Journalist"
@[Mike Joseph] located in %Backlund

@[Aaron Ceres]: "Kind-hearted Backlund surgeon whose newborn child becomes the reincarnated vessel of Snake of Mercury Will Auceptin."
@[Aaron Ceres].status = Alive
@[Aaron Ceres].occupation = "Surgeon"
@[Aaron Ceres] located in %Backlund
@[Aaron Ceres] family of @[Will Auceptin] as "Father"

@[Stelyn Sammer]: "Fashionable, proud middle-class neighbor of Sherlock Moriarty on Minsk Street."
@[Stelyn Sammer].status = Alive
@[Stelyn Sammer].occupation = "Minsk Street Neighbor"
@[Stelyn Sammer] located in %[Cherwood Borough]

@[Luke Sammer]: "Hardworking Backlund steam-company manager and Stelyn Sammer's husband."
@[Luke Sammer].status = Alive
@[Luke Sammer].occupation = "Steam Company Manager"
@[Luke Sammer] located in %[Cherwood Borough]

@[Kaspars Kalinin]: "Scarred arms dealer and underground information broker operating out of Bravehearts Bar."
@[Kaspars Kalinin].status = Alive
@[Kaspars Kalinin].occupation = "Underground Broker"
@[Kaspars Kalinin] located in %[Bravehearts Bar]

@[Ikanser Bernard]: "Deacon of the Machinery Hivemind in Backlund tasked with handling the mischievously blunt Magic Mirror Arrodes."
@[Ikanser Bernard].status = Alive
@[Ikanser Bernard].occupation = "Machinery Hivemind Deacon"
@[Ikanser Bernard] located in %Backlund
@[Ikanser Bernard] member of #[Machinery Hivemind] as "Deacon"
@[Ikanser Bernard] walks ^[Paragon Pathway] as "Seq 6: Artisan"

@[Horamick Haydn]: "Saint-level Archbishop of the Church of Steam and Machinery presiding over Backlund's industrial diocese."
@[Horamick Haydn].status = Alive
@[Horamick Haydn].occupation = "Archbishop of Steam and Machinery"
@[Horamick Haydn] located in %Backlund
@[Horamick Haydn] member of #[Church of the God of Steam and Machinery] as "Archbishop"
@[Horamick Haydn] walks ^[Paragon Pathway] as "Seq 3: Arcane Scholar"

@[Duke Negan]: "Conservative Loen aristocrat and brother of Pallas Negan targeted by Qilangos and later assassinated in Backlund."
@[Duke Negan].status = Dead
@[Duke Negan].occupation = "Conservative Party Leader"
@[Duke Negan] located in %[Empress Borough]

@[Pallas Negan]: "Elder brother of Duke Negan and influential Conservative noble navigating Backlund's royal storms."
@[Pallas Negan].status = Alive
@[Pallas Negan].occupation = "Loen Aristocrat"
@[Pallas Negan] located in %[Empress Borough]

@[Alfred Hall]: "Audrey Hall's disciplined elder brother serving as a distinguished officer in the Loen Military."
@[Alfred Hall].status = Alive
@[Alfred Hall].occupation = "Loen Military Officer"
@[Alfred Hall] located in %[Loen Kingdom]
@[Alfred Hall] member of #[Loen Military] as "Member"
@[Alfred Hall] family of @[Audrey Hall] as "Elder Brother"

@[Hibbert Hall]: "Audrey Hall's eldest brother and heir to the Hall family's banking fortune."
@[Hibbert Hall].status = Alive
@[Hibbert Hall].occupation = "Heir of House Hall"
@[Hibbert Hall] located in %[Empress Borough]
@[Hibbert Hall] family of @[Audrey Hall] as "Elder Brother"

@[Viscount Glaint]: "Affable young Backlund nobleman and close social friend of Audrey Hall and Fors Wall."
@[Viscount Glaint].status = Alive
@[Viscount Glaint].occupation = "Loen Viscount"
@[Viscount Glaint] located in %[Empress Borough]

@Capim: "Notorious Backlund human trafficker eliminated in a midnight raid by Klein as Hero Bandit Black Emperor."
@Capim.status = Dead
@Capim.occupation = "Human Trafficker"
@Capim located in %Backlund

@Liv: "Impoverished East Borough mother whose daughter Daisy is rescued from Capim's estate by Klein."
@Liv.status = Alive
@Liv.occupation = "East Borough Resident"
@Liv located in %[East Borough]

@Daisy: "Young East Borough girl saved from Capim's trafficking ring by Sherlock Moriarty and Hero Bandit Black Emperor."
@Daisy.status = Alive
@Daisy.occupation = "East Borough Child"
@Daisy located in %[East Borough]
@Daisy family of @Liv as "Child"

@[Mr. A]: "Fanatical Sequence 5 Shepherd Oracle of the Aurora Order in Backlund who seeks to summon the True Creator's descent during the Great Smog."
@[Mr. A].status = Dead
@[Mr. A].occupation = "Aurora Order Oracle"
@[Mr. A] located in %Backlund
@[Mr. A] member of #[Aurora Order] as "Member"
@[Mr. A] walks ^[Hanged Man Pathway] as "Seq 5: Shepherd"

@[Ernes Boyar]: "Dignified Sanguine Marquis in Backlund who mentors Emlyn White and leads local Moon Pathway elders."
@[Ernes Boyar].status = Alive
@[Ernes Boyar].occupation = "Sanguine Marquis"
@[Ernes Boyar] located in %Backlund
@[Ernes Boyar] member of #Sanguine as "Saint"
@[Ernes Boyar] walks ^[Moon Pathway] as "Seq 3: High Summoner"

@Nibbs: "Ancient Sanguine Duke overseeing the Backlund Sanguine community and guiding Emlyn's elevation."
@Nibbs.status = Alive
@Nibbs.occupation = "Sanguine Duke"
@Nibbs located in %Backlund
@Nibbs member of #Sanguine as "Angel"
@Nibbs walks ^[Moon Pathway] as "Seq 2: Life-Giver"

@Odora: "Sharp-tongued Sanguine Viscountess who frequently interacts with Emlyn White in Backlund."
@Odora.status = Alive
@Odora.occupation = "Sanguine Viscountess"
@Odora located in %Backlund
@Odora member of #Sanguine as "Member"
@Odora walks ^[Moon Pathway] as "Seq 5: Scarlet Scholar"

@Cosmi: "Sanguine Baron and peer of Emlyn White in Backlund."
@Cosmi.status = Alive
@Cosmi.occupation = "Sanguine Baron"
@Cosmi located in %Backlund
@Cosmi member of #Sanguine as "Member"
@Cosmi walks ^[Moon Pathway] as "Seq 6: Potions Professor"

$[Lie]: "Translucent Faceless-derived necklace crafted by Klein and later given to Audrey Hall to shift appearances and mask emotions."
ALIAS($[Lie], "Lie Necklace")
$[Lie].grade = 2
$[Lie].side_effect = "Amplifies wearer's pride and vanity while worn."
$[Lie].containment = "Worn by Audrey Hall."
@[Audrey Hall] owns $[Lie]

$[Biological Poison Bottle]: "Vile mystical flask oozing lethal plagues and corrosive toxins seized from Demoness circles."
$[Biological Poison Bottle].grade = 2
$[Biological Poison Bottle].side_effect = "Continuously leaks poisonous spores unless tightly sealed."
$[Biological Poison Bottle].containment = "Held by Klein and later traded."

$[Eye of Wisdom]: "Mystical scholarly artifact wielded by Backlund's hidden gatherer Old Mister Eye of Wisdom to appraise Beyonder items."
$[Eye of Wisdom].grade = 2
$[Eye of Wisdom].side_effect = "Obsesses its holder with collecting obscure mystical curiosities."
$[Eye of Wisdom].containment = "Held in Backlund's Beyonder circle."

$[Mummy of Tutansssess II]: "Cursed Grade 1 Rose School artifact of the Chained Pathway capable of cursing targets across vast distances."
$[Mummy of Tutansssess II].grade = 1
$[Mummy of Tutansssess II].side_effect = "Turns surroundings into cursed desert decay and afflicts holders with ancient madness."
$[Mummy of Tutansssess II].containment = "Wielded by Rose School Indulgence faction."

$[2-081]: "Grade 2 Backlund artifact capable of mirroring and reflecting mystical assaults back at attackers."
$[2-081].grade = 2
$[2-081].side_effect = "Distorts reflections into hostile phantoms."
$[2-081].containment = "Sealed by Orthodox Church in Backlund."

$[3-0217]: "Grade 3 mystical compass that points unerringly toward hidden targets at the price of draining luck."
$[3-0217].grade = 3
$[3-0217].side_effect = "Inflicts minor unlucky mishaps on its carrier."
$[3-0217].containment = "Backlund Beyonder vault."

?[Devil Dog Serial Killings]: "Who is behind the gruesome Abyss-ritual serial murders terrorizing Backlund?"
?[Devil Dog Serial Killings].state = Open
?[Mr. Door's Full-Moon Ravings]: "Why does the cursed ancestor of the Abraham family plead 'Save me!' every full moon?"
?[Mr. Door's Full-Moon Ravings].state = Open
?[Sanguine Ancestor's Absence]: "Why has Sanguine Ancestress Lilith remained silent since the Second Epoch Cataclysm?"
?[Sanguine Ancestor's Absence].state = Open
?[Hidden Sage's Nature]: "What living madness speaks through the Hermit Pathway to corrupt Mystery Pryers?"
?[Hidden Sage's Nature].state = Open

!"Hero Bandit Black Emperor Raids Capim's Mansion" @[Klein Moretti] @Capim @Daisy @Liv at %Backlund
!"Sherlock Moriarty & Isengard Stanton Hunt the Devil Dog" @[Sherlock Moriarty] @[Isengard Stanton] at %Backlund
!"Klein Meets Unborn Snake of Mercury Will Auceptin in a Dream" @[Klein Moretti] @[Will Auceptin] @[Aaron Ceres] at %Backlund
!"Klein Foils Aurora Order's Mr. A During the Great Smog" @[Klein Moretti] @[Mr. A] at %[East Borough]
?[Devil Dog Serial Killings].state = Solved

Ch 540: "Five Seas Pirates, Naval Officers & Sea Relics"
@[Elland Kag]: "Upright Loen captain of the liner White Agate who befriends Gehrman Sparrow on the Sonia Sea."
@[Elland Kag].status = Alive
@[Elland Kag].occupation = "White Agate Captain"
@[Elland Kag] located in %[Sonia Sea]
@[Elland Kag] ally of @[Klein Moretti]

@Donna: "Observant young girl sailing aboard the White Agate with her brother Denton who admires Gehrman Sparrow."
@Donna.status = Alive
@Donna.occupation = "Passenger"
@Donna located in %[Sonia Sea]

@Denton: "Donna's energetic younger brother who survives a pirate ambush aboard the White Agate thanks to Gehrman Sparrow."
@Denton.status = Alive
@Denton.occupation = "Passenger"
@Denton located in %[Sonia Sea]
@Denton family of @Donna as "Younger Brother"

@[Heath Doyle]: "Brooding Rose Bishop aboard The Future who quietly respects Gehrman Sparrow."
@[Heath Doyle].status = Alive
@[Heath Doyle].occupation = "Rose Bishop of The Future"
@[Heath Doyle] located in %[Sonia Sea]
@[Heath Doyle] member of #[The Future Crew] as "Member"
@[Heath Doyle] walks ^[Hanged Man Pathway] as "Seq 6: Rose Bishop"

@Nina: "Fierce Sailor bosun serving aboard Cattleya's flagship The Future."
@Nina.status = Alive
@Nina.occupation = "Boatswain of The Future"
@Nina located in %[Sonia Sea]
@Nina member of #[The Future Crew] as "Member"
@[Nina] walks ^[Tyrant Pathway] as "Seq 7: Seafarer"

@Helene: "Intis noblewoman turned Red Theater pirate captain targeted by Rear Admiral Ailment Tracy."
@Helene.status = Alive
@Helene.occupation = "Red Theater Pirate"
@Helene located in %[Sonia Sea]
@Helene walks ^[Red Priest Pathway] as "Seq 7: Pyromaniac"

@[Bulatov Ivan]: "Fearsome Admiral of Deep Sea, one of the Seven Pirate Admirals roaming the Five Seas."
ALIAS(@[Bulatov Ivan], "Admiral of Deep Sea")
@[Bulatov Ivan].status = Alive
@[Bulatov Ivan].occupation = "Pirate Admiral"
@[Bulatov Ivan] located in %[Sunya Sea]

@Mihash: "Successor Vice Admiral Hurricane who rose on the Sonia Sea after Qilangos's demise."
@Mihash.status = Alive
@Mihash.occupation = "Pirate Admiral"
@Mihash located in %[Sonia Sea]

$[Traveler's Bag]: "Spatial Door Pathway pouch storing immense gear, charms, and artifacts cleanly."
$[Traveler's Bag].grade = Mystical
$[Traveler's Bag].side_effect = "Rarely misplaces small objects into spatial folds."
$[Traveler's Bag].containment = "Used by Klein and Fors."

$[Frost Spear]: "Crystalline freezing spear forged from a Demoness/Ice characteristic for sea combat."
$[Frost Spear].grade = 2
$[Frost Spear].side_effect = "Chills the wielder's palm toward frostbite."
$[Frost Spear].containment = "Wielded on the Sonia Sea."

$[Crimson Moon Amulet]: "Sanguine moonlight talisman enhancing Moon Pathway spells and crimson mist."
$[Crimson Moon Amulet].grade = Mystical
$[Crimson Moon Amulet].side_effect = "Slightly sharpens blood thirst during full moons."
$[Crimson Moon Amulet].containment = "Carried by Emlyn White."
@[Emlyn White] owns $[Crimson Moon Amulet]

!"Gehrman Sparrow Defends the White Agate on the Sonia Sea" @[Gehrman Sparrow] @[Elland Kag] @Donna @Denton at %[Sonia Sea]
!"Gehrman Sparrow Survives the Weather Curse of Bansy Harbor" @[Gehrman Sparrow] @Danitz at %[Bansy Harbor]
!"Frank Lee's Mushroom Experiments Horrify The Future Crew" @[Frank Lee] @Cattleya @[Gehrman Sparrow] at %[Sonia Sea]
!"Clash Between The Future and Rear Admiral Ailment Tracy" @Cattleya @Tracy @Helene @[Gehrman Sparrow] at %[Sonia Sea]

Ch 850: "Evernight Ascetics, Royal Shadows & High-Sequence Relics"
@[Saint Arianna]: "Serene, ash-robed Leader of the Evernight Ascetics and Seq 2 Servant of Concealment who secretly protects Klein and conceals pivotal battles."
ALIAS(@[Saint Arianna], "Arianna")
@[Saint Arianna].status = Alive
@[Saint Arianna].occupation = "Leader of Evernight Ascetics"
@[Saint Arianna] located in %[Saint Samuel Cathedral]
@[Saint Arianna] member of #[Church of the Evernight Goddess] as "Angel"
@[Saint Arianna] walks ^[Darkness Pathway] as "Seq 2: Servant of Concealment"
@[Saint Arianna] serves @[Evernight Goddess] as "Angel"
@[Saint Arianna] ally of @[Klein Moretti]

@[Clarice]: "Demoness Saintess of Black serving Primordial Demoness Cheek during the Northern Continent war."
ALIAS(@[Clarice], "Saintess of Black")
@[Clarice].status = Alive
@[Clarice].occupation = "Demoness Saintess of Black"
@[Clarice] located in %[Northern Continent]
@[Clarice] member of #[Demoness Sect] as "Saint"
@[Clarice] walks ^[Demoness Pathway] as "Seq 3: Demoness of Unaging"

@[Kisma]: "High-ranking Saint of Tenebrous of the Aurora Order active in the Backlund war theater."
@[Kisma].status = Alive
@[Kisma].occupation = "Aurora Order Saint"
@[Kisma] located in %Backlund
@[Kisma] member of #[Aurora Order] as "Saint"
@[Kisma] walks ^[Hanged Man Pathway] as "Seq 4: Black Knight"

$[Whisper of Demonic Wolf]: "Ancient Antigonus/Flegrea relic emanating terrifying Fool and Darkness convergence."
$[Whisper of Demonic Wolf].grade = 1
$[Whisper of Demonic Wolf].side_effect = "Induces howling madness in mortals."
$[Whisper of Demonic Wolf].containment = "Sealed in Evernight vaults."

$[Die of Probability]: "Living ivory die embodying the Wheel of Fortune Uniqueness, fiercely contested between Ouroboros and Will Auceptin."
$[Die of Probability].grade = Uniqueness
$[Die of Probability].side_effect = "Triggers catastrophic probability swings whenever rolled."
$[Die of Probability].containment = "Sealed by the Church of Steam and Machinery before moving into Will Auceptin's orbit."

$[0-01]: "Terrifying Grade 0 Sealed Artifact of the Red Priest Pathway associated with Salinger's Blood Banner and catastrophic war flames."
$[0-01].grade = 0
$[0-01].side_effect = "Ignites unstoppable battlefield frenzy and war corruption."
$[0-01].containment = "Top-secret Orthodox Church classification."

$[0-13]: "The Last Banquet—mysterious Grade 0 Sealed Artifact recorded in Orthodox archives."
$[0-13].grade = 0
$[0-13].side_effect = "Pulls targets into an inescapable fatal feast."
$[0-13].containment = "Top-secret Orthodox Church archive."

$[1-63]: "Grade 1 Solar artifact channeling blinding purifying beams capable of scorching Demigods."
$[1-63].grade = 1
$[1-63].side_effect = "Scorches anyone who looks directly upon its core."
$[1-63].containment = "Church of the Eternal Blazing Sun."

$[Siphon of Fate Charm]: "Priceless Error Pathway charm crafted by Klein from an Amon Worm of Time, allowing him to swap fate momentarily with a target."
$[Siphon of Fate Charm].grade = Mystical
$[Siphon of Fate Charm].side_effect = "Attracts Amon's faint gaze if misused."
$[Siphon of Fate Charm].containment = "Prepared by Klein Moretti for demigod duels."

$[Paper Angel]: "Delicate paper figurine empowered by Klein above the Gray Fog to shield allies from divination and Angel-level detection."
$[Paper Angel].grade = Mystical
$[Paper Angel].side_effect = "Consumed after blocking high-level gazes."
$[Paper Angel].containment = "Distributed by Mr. Fool to Tarot Club members."

$[Sun Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the full Sun Pathway Sequence 9–0 formulas."
$[Sun Card of Blasphemy].grade = 1
$[Sun Card of Blasphemy].side_effect = "Radiates intense purifying solar pressure."
$[Sun Card of Blasphemy].containment = "Known among high-tier secret orders."

$[Moon Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the full Moon Pathway Sequence 9–0 formulas."
$[Moon Card of Blasphemy].grade = 1
$[Moon Card of Blasphemy].side_effect = "Draws crimson moonlight convergence."
$[Moon Card of Blasphemy].containment = "Sought by Sanguine elders."

$[Fool Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the complete Fool Pathway Sequence 9–0 formulas."
$[Fool Card of Blasphemy].grade = 1
$[Fool Card of Blasphemy].side_effect = "Masks itself under illusory layers."
$[Fool Card of Blasphemy].containment = "Discovered in Book 1 secret lore."

$[Darkness Card of Blasphemy]: "Emperor Roselle's Blasphemy Card detailing the Darkness Pathway Sequence 9–0 formulas."
$[Darkness Card of Blasphemy].grade = 1
$[Darkness Card of Blasphemy].side_effect = "Cloaks nearby light in quiet shadows."
$[Darkness Card of Blasphemy].containment = "Known among Twilight Hermit archives."

$[Visionary Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Visionary Pathway Sequence 9–0 formulas."
$[Visionary Card of Blasphemy].grade = 1
$[Visionary Card of Blasphemy].side_effect = "Echoes subtle psychological hints."
$[Visionary Card of Blasphemy].containment = "Known to Psychology Alchemists and Adam."

$[Error Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Error Pathway Sequence 9–0 formulas."
$[Error Card of Blasphemy].grade = 1
$[Error Card of Blasphemy].side_effect = "Encourages spatial and temporal glitches."
$[Error Card of Blasphemy].containment = "Known to Error Pathway angels."

$[Door Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Door Pathway Sequence 9–0 formulas."
$[Door Card of Blasphemy].grade = 1
$[Door Card of Blasphemy].side_effect = "Opens minor spatial drafts nearby."
$[Door Card of Blasphemy].containment = "Sought by Door Pathway Beyonders."

$[Demoness Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Demoness Pathway Sequence 9–0 formulas."
$[Demoness Card of Blasphemy].grade = 1
$[Demoness Card of Blasphemy].side_effect = "Tempts holders with mirror reflections."
$[Demoness Card of Blasphemy].containment = "Sought by Demoness Sect."

$[Hermit Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Hermit Pathway Sequence 9–0 formulas."
$[Hermit Card of Blasphemy].grade = 1
$[Hermit Card of Blasphemy].side_effect = "Whispers obscure mystical theorems."
$[Hermit Card of Blasphemy].containment = "Connected to Bernadette Gustav."

$[Paragon Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Paragon Pathway Sequence 9–0 formulas."
$[Paragon Card of Blasphemy].grade = 1
$[Paragon Card of Blasphemy].side_effect = "Inspires mechanical blueprints."
$[Paragon Card of Blasphemy].containment = "Crafted from Roselle's original Savant heritage."

$[Abyss Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Abyss Pathway Sequence 9–0 formulas."
$[Abyss Card of Blasphemy].grade = 1
$[Abyss Card of Blasphemy].side_effect = "Inflames dark impulses."
$[Abyss Card of Blasphemy].containment = "Strictly sealed."

$[Chained Card of Blasphemy]: "Emperor Roselle's Blasphemy Card recording the Chained Pathway Sequence 9–0 formulas."
$[Chained Card of Blasphemy].grade = 1
$[Chained Card of Blasphemy].side_effect = "Triggers eerie phantom shackles."
$[Chained Card of Blasphemy].containment = "Sought by Rose School of Thought."

!"Klein Meets Saint Arianna Inside Saint Samuel Cathedral" @[Klein Moretti] @[Saint Arianna] at %[Saint Samuel Cathedral]
!"Rescue of Hazel Macht & Fall of Flora Jacob" @[Dwayne Dantès] @[Hazel Macht] @[Flora Jacob] @Amon at %[Empress Borough]
!"Klein & Fors Hunt Down Aurora Order Saint Botis" @[Klein Moretti] @[Fors Wall] @Botis at %Backlund
!"Ambush & Slaying of Demoness of Despair Panatiya" @[Klein Moretti] @Panatiya at %Backlund
!"Airship Bombardment of Backlund During the World War" @[Audrey Hall] @[Emlyn White] @[Xio Derecha] at %Backlund

Ch 1200: "Ancient Gods of the Second Epoch & Forsaken Land Survivors"
@[Giant King Aurmir]: "Towering Second Epoch Ancient God of the Twilight Giant Pathway who ruled from the Giant King's Court until felled by the Ancient Sun God."
@[Giant King Aurmir].status = Dead
@[Giant King Aurmir].occupation = "Second Epoch Giant King"
@[Giant King Aurmir].origin = "Second Epoch"
@[Giant King Aurmir] located in %[Giant King's Court]
@[Giant King Aurmir] walks ^[Twilight Giant Pathway] as "Seq 0: Twilight Giant"
@[Giant King Aurmir] family of @[God of Combat] as "Father"

@Flegrea: "Mad Second Epoch Demonic Wolf holding the Darkness and Fool authorities; slain by Amanises (Evernight Goddess) and ancestor of Antigonus."
@Flegrea.status = Dead
@Flegrea.occupation = "Second Epoch Demonic Wolf"
@Flegrea.origin = "Second Epoch"
@Flegrea walks ^[Darkness Pathway] as "Seq 0: Darkness"
@Flegrea family of @Antigonus as "Father"

@Gregrace: "Second Epoch Phoenix Ancestor who ruled Death and Door authorities before falling in the Ancient God wars."
@Gregrace.status = Dead
@Gregrace.occupation = "Second Epoch Phoenix Ancestor"
@Gregrace.origin = "Second Epoch"
@Gregrace walks ^[Death Pathway] as "Seq 0: Death"

@Ankewelt: "Second Epoch Dragon of Imagination who forged Groselle's Travels and planted resurrection plans through the Visionary Pathway."
@Ankewelt.status = Dead
@Ankewelt.occupation = "Dragon of Imagination"
@Ankewelt.origin = "Second Epoch"
@Ankewelt walks ^[Visionary Pathway] as "Seq 0: Visionary"

@Soniathrym: "Second Epoch Elf King who wielded Tyrant authority across the ancient oceans until slain by the Ancient Sun God."
@Soniathrym.status = Dead
@Soniathrym.occupation = "Second Epoch Elf King"
@Soniathrym.origin = "Second Epoch"
@Soniathrym walks ^[Tyrant Pathway] as "Seq 0: Tyrant"

@Cohinem: "Elven Queen of Calamity who left behind the Book of Calamity in the Western Continent lore."
@Cohinem.status = Dead
@Cohinem.occupation = "Queen of Calamity"
@Cohinem.origin = "Second Epoch"
@Cohinem walks ^[Tyrant Pathway] as "Seq 2: Calamity"

@Farbauti: "Ancient Devil Monarch of the Second Epoch hiding deep within the Abyss after being severely corrupted."
@Farbauti.status = Corrupted
@Farbauti.occupation = "Devil Monarch (Abyss)"
@Farbauti.origin = "Second Epoch"
@Farbauti located in %Abyss
@Farbauti walks ^[Abyss Pathway] as "Seq 0: Abyss"

@Tolzna: "Ancient Mutant King and Chained God imprisoned and corroded by the Mother Tree of Desire."
@Tolzna.status = Sealed
@Tolzna.occupation = "Chained God"
@Tolzna.origin = "Second Epoch"
@Tolzna walks ^[Chained Pathway] as "Seq 0: Chained"

@Joshua: "Young City of Silver comrade who trains alongside Derrick Berg and survives the march to daylight."
@Joshua.status = Alive
@Joshua.occupation = "City of Silver Patroller"
@Joshua located in %[City of Silver]
@Joshua member of #[City of Silver Council] as "Member"

@Xin: "Young Moon City survivor who witnesses Gehrman Sparrow heal Moon City and walks out into the sun."
@Xin.status = Alive
@Xin.occupation = "Moon City Survivor"
@Xin located in %[Moon City]
@Xin member of #[Moon City Survivors] as "Member"

Ch 1256: "Divine Secrets Unveiled"
?[Sanguine Ancestor's Absence].state = Solved
?[Hidden Sage's Nature].state = Solved

$[Sun Uniqueness]: "Radiant golden Uniqueness of the Sun Pathway accommodated by the Eternal Blazing Sun Aucuses."
$[Sun Uniqueness].grade = Uniqueness
$[Sun Uniqueness].side_effect = "Ignites blinding solar fire."
$[Sun Uniqueness].containment = "Accommodated by Eternal Blazing Sun."
@[Eternal Blazing Sun] owns $[Sun Uniqueness]

$[Tyrant Uniqueness]: "Storm-crowned Uniqueness of the Tyrant Pathway accommodated by Lord of Storms Leodero."
$[Tyrant Uniqueness].grade = Uniqueness
$[Tyrant Uniqueness].side_effect = "Calls furious lightning."
$[Tyrant Uniqueness].containment = "Accommodated by Lord of Storms."
@[Lord of Storms] owns $[Tyrant Uniqueness]

$[Darkness Uniqueness]: "Nocturnal Uniqueness of the Darkness Pathway accommodated by Evernight Goddess Amanises."
$[Darkness Uniqueness].grade = Uniqueness
$[Darkness Uniqueness].side_effect = "Veils reality in eternal repose."
$[Darkness Uniqueness].containment = "Accommodated by Evernight Goddess."
@[Evernight Goddess] owns $[Darkness Uniqueness]

$[Visionary Uniqueness]: "Mind-world Uniqueness of the Visionary Pathway accommodated by Adam."
$[Visionary Uniqueness].grade = Uniqueness
$[Visionary Uniqueness].side_effect = "Manifests imagined thoughts."
$[Visionary Uniqueness].containment = "Accommodated by Adam."
@Adam owns $[Visionary Uniqueness]

$[Hanged Man Uniqueness]: "Bloody cross Uniqueness of the Hanged Man Pathway held by the True Creator and merged with Adam."
$[Hanged Man Uniqueness].grade = Uniqueness
$[Hanged Man Uniqueness].side_effect = "Radiates maddening corruption."
$[Hanged Man Uniqueness].containment = "Accommodated by True Creator / Adam."
@[True Creator] owns $[Hanged Man Uniqueness]

$[Mother Uniqueness]: "Fertile earth Uniqueness of the Mother Pathway accommodated by Earth Mother (Lilith)."
$[Mother Uniqueness].grade = Uniqueness
$[Mother Uniqueness].side_effect = "Triggers explosive biological growth."
$[Mother Uniqueness].containment = "Accommodated by Earth Mother."
@[Earth Mother] owns $[Mother Uniqueness]

$[Moon Uniqueness]: "Crimson Moon Uniqueness reclaimed by Lilith during the Fifth Epoch divine upheaval."
$[Moon Uniqueness].grade = Uniqueness
$[Moon Uniqueness].side_effect = "Resonates with Mother Goddess of Depravity."
$[Moon Uniqueness].containment = "Held by Earth Mother (Lilith)."
@[Earth Mother] owns $[Moon Uniqueness]

Ch 1218: "Moon City & New City of Silver Milestones"
!"Klein Rescues Moon City as Gehrman Sparrow" @[Gehrman Sparrow] @[Nimblewright Master] @Xin at %[Moon City]
!"Chief Colin Iliad's Final Stand Opening the Doors to Sunlight" @[Colin Iliad] @[Derrick Berg] @[Klein Moretti] at %[Giant King's Court]
!"Founding of New City of Silver & Church of The Fool in Bayam" @[Derrick Berg] @[Waite Chirmont] @[Nimblewright Master] @Joshua @Xin at %Bayam
!"Klein Escapes Kotar's Trap in the Forsaken Land" @[Klein Moretti] @Kotar at %[Forsaken Land of the Gods]

Ch 1295: "Merlin Hermes, Utopia & Final Road to Apotheosis"
!"Merlin Hermes Grants Wishes Along the Northern Railways" @[Merlin Hermes] at %[Loen Kingdom]
!"Battle of Utopia — Klein Confronts Zaratul and Suah" @[Klein Moretti] @Zaratul @Suah at %Utopia

Ch 1336: "Mr. Door's Resolution & Antigonus Freed"
?[Mr. Door's Full-Moon Ravings].state = Solved
!"Klein & Evernight Goddess Free Antigonus on Hornacis Peak" @[Klein Moretti] @[Evernight Goddess] @Antigonus at %[Nation of the Evernight]

Ch 1393: "Tarot Club Farewells Before the Fool's Slumber"
!"Audrey Hall Leaves a Virtual Persona to Protect Her Family" @[Audrey Hall] @Susie @[Earl Hall] at %[Empress Borough]
!"Alger Wilson Sets Sail Toward the Western Continent" @[Alger Wilson] at %[Sonia Sea]
!"Klein Visits Melissa and Benson in Gentle Miracles Before Slumber" @[Klein Moretti] @[Melissa Moretti] @[Benson Moretti] at %Backlund

QUOTE(@[Klein Moretti], "We are guardians, but also a bunch of miserable wretches that are constantly fighting against threats and madness.")
QUOTE(@[The Fool], "The Fool that doesn't belong to this era; the Mysterious Ruler above the Gray Fog; the King of Yellow and Black who wields good luck.")
QUOTE(@[Dunn Smith], "We saved Tingen.")
QUOTE(@[Roselle Gustav], "The taste of a Demoness ain't bad.")
QUOTE(@[Klein Moretti], "Can you accept such an outcome? Are you afraid of madness?")
`;
