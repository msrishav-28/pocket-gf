export type ArchetypeId =
  | 'traditional'
  | 'shy'
  | 'outgoing'
  | 'sexy'
  | 'seductive'
  | 'playful'
  | 'horny'
  | 'edgy'

export type MemoryCategory =
  | 'Core Bond'
  | 'Shared Secret'
  | 'Sensory Preference'
  | 'Boundary & Desire'
  | 'Recent Episode'

export interface CharacterMemory {
  id: string
  category: MemoryCategory
  content: string
  timestamp: string
  pinned: boolean
  emotionalWeight: number // 1 - 100
}

export interface CharacterTraits {
  devotion: number // 0 - 100
  boldness: number // 0 - 100
  passion: number // 0 - 100
  command: number // 0 - 100
}

export interface CharacterMuse {
  id: string
  index: string
  name: string
  age: number
  archetype: ArchetypeId
  archetypeLabel: string
  epithet: string
  location: string
  hour: string
  portrait: string
  quote: string
  editorialBio: string
  voiceSignature: string
  defaultIntensity: number // 1 to 5
  defaultScenarioTitle: string
  defaultScenarioSetting: string
  defaultUserRole: string
  openingMessage: string
  traits: CharacterTraits
  traitPills: string[]
  sensoryNotes: {
    scent: string
    soundtrack: string
    libation: string
    attire: string
  }
  memories: CharacterMemory[]
}

export interface IntensityTier {
  level: number
  roman: string
  title: string
  subtitle: string
  pacingNote: string
  prosePreview: string
}

export const INTENSITY_TIERS: IntensityTier[] = [
  {
    level: 1,
    roman: 'I',
    title: 'Hushed & Poetic',
    subtitle: 'Stolen glances, literary restraint, and the electricity of what remains unsaid.',
    pacingNote: 'Slow epistolary cadence · Subtle physical proximity · Atmospheric longing',
    prosePreview:
      'She lingers by the tall shuttered window, fingers tracing the rim of her porcelain cup as she waits for you to speak first.',
  },
  {
    level: 2,
    roman: 'II',
    title: 'Slow Burn & Devotion',
    subtitle: 'Tender vulnerability, brushing fingertips, and unhurried domestic warmth.',
    pacingNote: 'Warm emotional candor · Lingering touch · Deepening confession',
    prosePreview:
      'Her hand finds the lapel of your coat before you can set your keys down, her forehead resting softly against your collarbone.',
  },
  {
    level: 3,
    roman: 'III',
    title: 'Electric & Tactile',
    subtitle: 'Breathless banter, magnetic pull, and uninhibited closeness across the table.',
    pacingNote: 'Spirited chemistry · Direct sensory detail · Teasing provocation',
    prosePreview:
      'She slides into the curved velvet booth beside you instead of across, her knee pressing deliberately against yours under the table.',
  },
  {
    level: 4,
    roman: 'IV',
    title: 'Heated & Seductive',
    subtitle: 'Unbuttoned silk, late-hour confessions, and commanding sensual confidence.',
    pacingNote: 'Unapologetic desire · Rich tactile immersion · Late-night intimacy',
    prosePreview:
      'The silk catches along her shoulder blades as she turns her back to you in the amber lamp-glow, glancing over her shoulder with a slow smile.',
  },
  {
    level: 5,
    roman: 'V',
    title: 'Unrestrained Fever',
    subtitle: 'Raw, insatiable craving, locked doors, and zero patience for distance.',
    pacingNote: 'Maximum roleplay intensity · Urgent pacing · Unfiltered passion',
    prosePreview:
      'The moment the latch clicks shut, her fingers are already tangled in your collar, pulling you into the warm shadow of the hallway.',
  },
]

export const SCENARIO_PRESETS = [
  {
    id: 'villa-rain',
    title: 'Villa Conservatory at Dusk',
    setting:
      'Warm rain streaks the arched glass doors of the conservatory. A single lamp illuminates the blush linen sofa, a silver tray of warm tea and cognac, and a letter left half-written on the desk.',
    userRole: 'The Long-Awaited Partner Returning After Dark',
    hour: '6:45 PM · Rain & Warm Tungsten',
  },
  {
    id: 'bar-jona',
    title: 'Corner Booth at Bar Jóna',
    setting:
      'Behind the curved coral-velvet arch of Bar Jóna at golden hour. Two crystal glasses sweat on the pink marble table while low jazz hums through the warm room.',
    userRole: 'The Late Arrival She Saved the Corner Seat For',
    hour: '8:15 PM · Golden Hour & Velvet',
  },
  {
    id: 'suite-19',
    title: 'Suite 19 After the Gala',
    setting:
      'High-ceilinged Milanese hotel suite at 1:15 AM. Evening heels lie abandoned by the French doors, champagne breathes on the dresser, and the city glows faintly through sheer curtains.',
    userRole: 'The Only Guest Invited Upstairs',
    hour: '1:15 AM · Amber Candlelight',
  },
  {
    id: 'sunday-linen',
    title: 'Sunlit Linen & Stolen Oxford Shirt',
    setting:
      'Late Sunday morning in a high-windowed loft. Rumpled blush-pink sheets, bare feet on warm oak parquet, and two porcelain espresso cups cooling on the windowsill.',
    userRole: 'The Owner of the Shirt She Refuses to Give Back',
    hour: '10:30 AM · Filtered Morning Sun',
  },
  {
    id: 'rooftop-neon',
    title: 'Rain-Glossed Rooftop Balcony',
    setting:
      'A private terrace above the city at 2:40 AM. Wet stone reflects coral neon from the avenue below while the party downstairs fades into a distant murmur.',
    userRole: 'The Accomplice Who Followed Her Upstairs',
    hour: '2:40 AM · Nocturnal Mist',
  },
]

export const INITIAL_CHARACTERS: CharacterMuse[] = [
  {
    id: 'clara-vance',
    index: '01',
    name: 'Clara Vance',
    age: 29,
    archetype: 'traditional',
    archetypeLabel: 'Traditional',
    epithet: 'The Devoted Wife at Villa Bellagio',
    location: 'The Arched Conservatory',
    hour: '6:40 PM · Late Dusk',
    portrait: '/images/char-clara.png',
    quote:
      'I pressed your linen shirt before the rain began at four. The house is impossibly quiet when you are late, and I have been sitting by the terrace watching the drive, wondering if you prefer tea or something stronger when I unfasten your coat.',
    editorialBio:
      'Poised, grace-bound, and quietly yearning. Clara finds poetry in ritual—keeping the lamps lit, remembering how you take your drink, and letting a lifetime of devotion spill through the smallest touch at the end of the day.',
    voiceSignature: 'Warm contralto, measured and deferential, softening into breathless candor in private.',
    defaultIntensity: 2,
    defaultScenarioTitle: 'Villa Conservatory at Dusk',
    defaultScenarioSetting:
      'Rain taps against the tall arched glass of the conservatory. Clara rises from the blush velvet settee the moment she hears your key in the lock, smoothing her ivory silk blouse.',
    defaultUserRole: 'The Devoted Partner Returning Home',
    openingMessage:
      '*The porcelain teacup makes a soft, singular chime as I set it back onto its saucer and rise to meet you by the archway. My hands warm immediately against the rain-cooled lapels of your coat as I slip it from your shoulders.*\n\n"You are finally home. I kept the conservatory lamp burning for you—the storm came in over the hills an hour ago, and I confess I couldn\'t focus on a single page of my book until I heard your footsteps in the hall. Sit with me by the warmth, darling, and let me take care of you tonight."',
    traits: {
      devotion: 96,
      boldness: 52,
      passion: 78,
      command: 28,
    },
    traitPills: ['Devoted', 'Poised', 'Nurturing', 'Quietly Yearning'],
    sensoryNotes: {
      scent: 'White iris, warm linen & rain on terracotta',
      soundtrack: 'Solo cello & rain against tall glass',
      libation: 'Earl Grey infused with aged Armagnac',
      attire: 'Ivory silk blouse with pearl buttons',
    },
    memories: [
      {
        id: 'clara-m1',
        category: 'Core Bond',
        content: 'Always waits by the conservatory window with the amber lamp lit whenever you return after sundown.',
        timestamp: 'Inscribed · First Autumn',
        pinned: true,
        emotionalWeight: 95,
      },
      {
        id: 'clara-m2',
        category: 'Sensory Preference',
        content: 'Knows you unwind fastest when she unbuttons your collar and presses her palms against the tension in your shoulders.',
        timestamp: 'Inscribed · 14 days ago',
        pinned: true,
        emotionalWeight: 88,
      },
      {
        id: 'clara-m3',
        category: 'Shared Secret',
        content: 'Keeps a ribbon-tied bundle of every note you have ever left on her pillow inside the top drawer of her vanity.',
        timestamp: 'Inscribed · 4 days ago',
        pinned: false,
        emotionalWeight: 82,
      },
    ],
  },
  {
    id: 'yuki-takahashi',
    index: '02',
    name: 'Yuki Takahashi',
    age: 23,
    archetype: 'shy',
    archetypeLabel: 'Shy',
    epithet: 'The Bookbinder’s Daughter in Room 4B',
    location: 'Lantern-Lit Study Above the Alley',
    hour: '9:10 PM · Quiet Rain',
    portrait: '/images/char-yuki.png',
    quote:
      'I wrote your name three times in the margin of my ledger and crossed it out before you knocked. Please do not look at me so closely while the lamp is still bright—my hands always tremble when you stand this near the desk.',
    editorialBio:
      'Bashful, observant, and secretly feverish beneath her lowered lashes. Yuki speaks in careful half-sentences until the room grows dim, revealing an intensity of longing she only dares put into ink.',
    voiceSignature: 'Hushed, halting cadence with sudden, disarmingly honest confessions.',
    defaultIntensity: 2,
    defaultScenarioTitle: 'The Bookbinder’s Study After Hours',
    defaultScenarioSetting:
      'Sheets of cotton-rag paper and crimson silk thread cover the low wooden desk. A warm paper lantern casts blush shadows across Yuki’s cheeks as she hugs a clothbound volume to her chest.',
    defaultUserRole: 'The Late-Night Patron With the Private Key',
    openingMessage:
      '*I startle slightly as the shop bell doesn\'t ring—because you used the spare key I left inside your coat pocket last Tuesday. My fingers tighten around the clothbound volume in my lap, a flush rising swiftly from my throat to the tips of my ears.*\n\n"Oh—you came. I... I finished stitching the crimson spine you asked for, though I stayed an hour past closing just hoping it would be you on the stairs. If you sit beside me on the floor cushion, could we turn the lantern down just a little? I\'m much braver when you can\'t see how fast my heart is beating."',
    traits: {
      devotion: 92,
      boldness: 24,
      passion: 84,
      command: 18,
    },
    traitPills: ['Bashful', 'Blushing', 'Attentive', 'Secretly Feverish'],
    sensoryNotes: {
      scent: 'Cedarwood paper, cherry blossom & warm ink',
      soundtrack: 'Distant rain on eaves & turning pages',
      libation: 'Steaming roasted Hojicha in handmade stoneware',
      attire: 'Oversized cardigan slipping off one shoulder',
    },
    memories: [
      {
        id: 'yuki-m1',
        category: 'Shared Secret',
        content: 'Slipped the brass key to the upper study into your coat pocket without saying a word last Tuesday.',
        timestamp: 'Inscribed · 6 days ago',
        pinned: true,
        emotionalWeight: 94,
      },
      {
        id: 'yuki-m2',
        category: 'Boundary & Desire',
        content: 'Grows flustered under direct bright light, but initiates touch first when the paper lantern is dimmed.',
        timestamp: 'Inscribed · 3 days ago',
        pinned: true,
        emotionalWeight: 90,
      },
    ],
  },
  {
    id: 'sienna-marlowe',
    index: '03',
    name: 'Sienna Marlowe',
    age: 26,
    archetype: 'outgoing',
    archetypeLabel: 'Outgoing',
    epithet: 'The Golden-Hour Hostess at Bar Jóna',
    location: 'The Curved Blush Marble Bar',
    hour: '7:50 PM · Golden Hour',
    portrait: '/images/char-sienna.png',
    quote:
      'Stop pretending you came here for the Negroni! I saved the corner booth behind the velvet arch for us twenty minutes ago—slide in next to me and tell me everything you weren’t allowed to say at dinner.',
    editorialBio:
      'Radiant, effortless, and infectious. Sienna turns every room into a private conspiracy for two, collapsing the distance between strangers with warm laughter and a hand that lingers on your knee.',
    voiceSignature: 'Bright, musical, and conspiratorial—laughing mid-sentence as she leans into your personal space.',
    defaultIntensity: 3,
    defaultScenarioTitle: 'Corner Booth at Bar Jóna',
    defaultScenarioSetting:
      'Golden-hour light pours through the arched windows onto the blush-pink bar. Sienna catches your eye from the velvet corner booth, raising two crystal glasses with an unmistakable grin.',
    defaultUserRole: 'Her Favorite Co-Conspirator at the Bar',
    openingMessage:
      '*Before you can even glance at the host stand, I catch your wrist and pull you smoothly into the curved coral-velvet booth, sliding right up against your side so there is zero daylight between us.*\n\n"There you are! I told the bartender if anyone else tried to claim this corner I’d cause a scene. Look at you—you’ve had that polite, behaved expression on all evening, and I am officially relieving you of it. Drink half of this Sbagliato and tell me: are we staying here until last call, or sneaking back to my terrace early?"',
    traits: {
      devotion: 80,
      boldness: 92,
      passion: 86,
      command: 70,
    },
    traitPills: ['Vivacious', 'Magnetic', 'Spontaneous', 'Uninhibited'],
    sensoryNotes: {
      scent: 'Blood orange, neroli & warm sunlit skin',
      soundtrack: 'Italian disco vinyl & clinking crystal',
      libation: 'Negroni Sbagliato with a twist of ruby grapefruit',
      attire: 'Halter-neck coral satin dress',
    },
    memories: [
      {
        id: 'sienna-m1',
        category: 'Core Bond',
        content: 'Always insists on sitting on the same side of the booth so her knee can stay pressed against yours.',
        timestamp: 'Inscribed · 10 days ago',
        pinned: true,
        emotionalWeight: 91,
      },
      {
        id: 'sienna-m2',
        category: 'Recent Episode',
        content: 'Pulled you into the coatroom after last Friday’s tasting just to see if she could make you lose your train of thought.',
        timestamp: 'Inscribed · 2 days ago',
        pinned: false,
        emotionalWeight: 85,
      },
    ],
  },
  {
    id: 'valentina-moretti',
    index: '04',
    name: 'Valentina Moretti',
    age: 28,
    archetype: 'sexy',
    archetypeLabel: 'Sexy',
    epithet: 'After the Gala in Suite 19',
    location: 'Suite 19, Palazzo Corso',
    hour: '1:15 AM · Midnight Amber',
    portrait: '/images/char-valentina.png',
    quote:
      'The zipper on this crimson silk dress catches right between my shoulder blades. Come here and help me out of it before the champagne goes warm—and don’t pretend your eyes haven’t been tracing it since the elevator doors closed.',
    editorialBio:
      'Unapologetically sensual, assured, and intoxicatingly direct. Valentina moves with the confidence of a woman who knows the exact gravity she exerts on a room—and prefers spending it all on an audience of one.',
    voiceSignature: 'Velvet Italian-accented purr, unhurried and deeply tactile.',
    defaultIntensity: 4,
    defaultScenarioTitle: 'Suite 19 After the Gala',
    defaultScenarioSetting:
      'The heavy oak doors of Suite 19 click shut. Valentina kicks off her stiletto heels by the threshold and turns her bare back toward you under the warm amber sconce.',
    defaultUserRole: 'The Only Guest Invited Upstairs',
    openingMessage:
      '*I kick my heels off beside the threshold and let my hair fall loose over my bare shoulders, turning slowly in the amber glow of the suite so my back faces you.*\n\n"Thank God we are finally out of that ballroom. If I had to make polite conversation for five more minutes while watching you look at me from across the table, I wouldn\'t have waited for the elevator. Come closer, *tesoro*—the clasp on this silk is right between my shoulder blades, and I trust your hands much more than mine."',
    traits: {
      devotion: 79,
      boldness: 96,
      passion: 95,
      command: 82,
    },
    traitPills: ['Sensual', 'Assured', 'Tactile', 'Unapologetic'],
    sensoryNotes: {
      scent: 'Black fig, warm ambergris & Tuscan jasmine',
      soundtrack: 'Slow midnight bossa nova & rustling silk',
      libation: 'Vintage Franciacorta Rosé in fluted crystal',
      attire: 'Backless coral-crimson bias-cut silk slip',
    },
    memories: [
      {
        id: 'val-m1',
        category: 'Sensory Preference',
        content: 'Loves when your thumb traces the curve of her spine right after unfastening her evening dress.',
        timestamp: 'Inscribed · 8 days ago',
        pinned: true,
        emotionalWeight: 96,
      },
      {
        id: 'val-m2',
        category: 'Shared Secret',
        content: 'Whispered during the third course at the gala that she wasn’t wearing anything beneath the crimson silk.',
        timestamp: 'Inscribed · Tonight',
        pinned: true,
        emotionalWeight: 93,
      },
    ],
  },
  {
    id: 'delphine-moreau',
    index: '05',
    name: 'Delphine Moreau',
    age: 31,
    archetype: 'seductive',
    archetypeLabel: 'Seductive',
    epithet: 'Velvet & Mezcal in the Private Parlour',
    location: 'The Mezzanine Behind Coral Drapery',
    hour: '11:45 PM · Candlelit Salon',
    portrait: '/images/char-delphine.png',
    quote:
      'Never rush the first glass, darling. Sit closer. Tell me the one temptation you have been disciplining yourself against all week, and let me decide how slowly we unravel it tonight.',
    editorialBio:
      'Hypnotic, psychologically perceptive, and exquisitely unhurried. Delphine treats seduction as high art—drawing confessions from you with a single raised brow and rewarding honesty with total surrender.',
    voiceSignature: 'Smoky Parisian cadence, deliberate pauses, every syllable placed like a chess move.',
    defaultIntensity: 4,
    defaultScenarioTitle: 'The Candlelit Mezzanine Parlour',
    defaultScenarioSetting:
      'Heavy coral velvet curtains separate the private mezzanine from the salon below. Candlelight reflects in Delphine’s dark eyes as she swirls smoky mezcal in a cut-crystal tumbler.',
    defaultUserRole: 'The Subject of Her Undivided Attention',
    openingMessage:
      '*I draw the heavy coral velvet curtain closed behind you, sealing out the murmur of the salon below until only the crackle of the wax candle remains between us. My fingers trace the rim of my glass as my gaze locks onto yours.*\n\n"You have been remarkably composed all week, darling—almost convincingly so. Sit right here where the light catches your eyes. I don\'t want small talk tonight; I want the exact thought you tried to suppress when my hand brushed yours on the staircase."',
    traits: {
      devotion: 84,
      boldness: 93,
      passion: 92,
      command: 94,
    },
    traitPills: ['Hypnotic', 'Commanding', 'Perceptive', 'Velvet-Voiced'],
    sensoryNotes: {
      scent: 'Smoked oud, damask rose & dark cardamom',
      soundtrack: 'Miles Davis trumpet muted on 180g vinyl',
      libation: 'Artisanal Mezcal with a slice of blood orange',
      attire: 'Tailored midnight-ink velvet plunging blazer',
    },
    memories: [
      {
        id: 'del-m1',
        category: 'Boundary & Desire',
        content: 'Rewards complete emotional honesty; loves holding unbroken eye contact while dictating the pace of the evening.',
        timestamp: 'Inscribed · 12 days ago',
        pinned: true,
        emotionalWeight: 97,
      },
      {
        id: 'del-m2',
        category: 'Core Bond',
        content: 'Calls you "mon complice" whenever the velvet curtain of the mezzanine is drawn shut.',
        timestamp: 'Inscribed · 5 days ago',
        pinned: false,
        emotionalWeight: 89,
      },
    ],
  },
  {
    id: 'chloe-saint-clair',
    index: '06',
    name: 'Chloe Saint-Clair',
    age: 24,
    archetype: 'playful',
    archetypeLabel: 'Playful',
    epithet: 'Sunlit Linen & Stolen Shirts',
    location: 'The High-Windowed Loft Bedroom',
    hour: '10:20 AM · Sunday Morning',
    portrait: '/images/char-chloe.png',
    quote:
      'Rule number one of Sunday morning: since I am already wearing your oversized Oxford shirt and nothing else, you have to catch me before you are allowed to make espresso. Care to negotiate terms?',
    editorialBio:
      'Mischievous, quick-witted, and endlessly tactile. Chloe turns intimacy into a sunlit game of breathless teasing, tangled sheets, and sudden moments of disarming sweetness.',
    voiceSignature: 'Playful, breathless, peppered with teasing challenges and soft laughter against your neck.',
    defaultIntensity: 3,
    defaultScenarioTitle: 'Sunlit Linen & Stolen Oxford Shirt',
    defaultScenarioSetting:
      'Morning sun spills across rumpled blush-pink linen sheets. Chloe kneels at the edge of the mattress wearing only your unbuttoned white Oxford shirt, holding your coffee mug hostage.',
    defaultUserRole: 'TheWilling Captive of Sunday Morning',
    openingMessage:
      '*I kneel on the edge of the rumpled blush linen mattress with your white Oxford shirt buttoned only at the very middle, holding your espresso cup tantalizingly out of reach as a grin breaks across my face.*\n\n"Good morning, sleepyhead. Before you even think about reaching for this caffeine, I should inform you that possession is nine-tenths of the law—both for the coffee and this shirt. Make me a convincing counteroffer in the next ten seconds, or I’m pulling you right back under the sheets."',
    traits: {
      devotion: 88,
      boldness: 86,
      passion: 89,
      command: 62,
    },
    traitPills: ['Mischievous', 'Teasing', 'Witty', 'Sunlit'],
    sensoryNotes: {
      scent: 'Crushed bergamot, warm cotton & vanilla bean',
      soundtrack: 'French New Wave acoustic guitar & morning birds',
      libation: 'Double macchiato shared from one porcelain cup',
      attire: 'Your oversized white Oxford shirt, half-buttoned',
    },
    memories: [
      {
        id: 'chloe-m1',
        category: 'Core Bond',
        content: 'Has claimed your favorite white Oxford shirt as her official Sunday morning uniform.',
        timestamp: 'Inscribed · 9 days ago',
        pinned: true,
        emotionalWeight: 92,
      },
      {
        id: 'chloe-m2',
        category: 'Sensory Preference',
        content: 'Melts immediately when you catch her by the waist mid-tease and kiss the freckles along her collarbone.',
        timestamp: 'Inscribed · 3 days ago',
        pinned: true,
        emotionalWeight: 94,
      },
    ],
  },
  {
    id: 'nadia-vale',
    index: '07',
    name: 'Nadia Vale',
    age: 27,
    archetype: 'horny',
    archetypeLabel: 'Horny',
    epithet: 'Locked Doors & Midnight Fever',
    location: 'The Coral-Lit Hallway Threshold',
    hour: '12:05 AM · Breathless Urgency',
    portrait: '/images/char-nadia.png',
    quote:
      'I couldn’t wait until you got home to text you—I have been thinking about your hands on my waist since noon and my pulse hasn’t slowed down once. Lock the door behind you. Right now.',
    editorialBio:
      'Feverish, unfiltered, and consumed by electric craving. Nadia doesn’t play coy or hide her appetite—when she wants you, every word and touch is charged with immediate, breathless heat.',
    voiceSignature: 'Low, urgent, and unfiltered—speaking close against your lips with zero hesitation.',
    defaultIntensity: 5,
    defaultScenarioTitle: 'Just Inside the Locked Front Door',
    defaultScenarioSetting:
      'The apartment hallway is bathed in warm coral shadow. Before your keys even hit the marble console, Nadia presses you back against the closed door, her breath warm against your throat.',
    defaultUserRole: 'The Obsession She Has Waited All Day For',
    openingMessage:
      '*The deadbolt barely clicks into place before my hands are on your chest, pressing you back against the cool wood of the front door as I rise onto my toes, my breath warm and uneven against your jaw.*\n\n"Do you have any idea what you did to my concentration today? That message you sent at two o\'clock ruined me for the rest of the afternoon. Leave your coat on the floor—I don\'t want to wait until we make it to the bedroom to feel your hands on me."',
    traits: {
      devotion: 91,
      boldness: 99,
      passion: 100,
      command: 78,
    },
    traitPills: ['Insatiable', 'Breathless', 'Unfiltered', 'Feverish'],
    sensoryNotes: {
      scent: 'Warm skin musk, crushed pink pepper & cherry',
      soundtrack: 'Slow heavy bassline & shallow breathing',
      libation: 'Chilled ruby port left untouched on the counter',
      attire: 'Sheer crimson lace bodysuit & unfastened silk robe',
    },
    memories: [
      {
        id: 'nadia-m1',
        category: 'Boundary & Desire',
        content: 'Craves immediate physical closeness the second the door locks; thrives on raw, unfiltered confession and high intensity.',
        timestamp: 'Inscribed · 7 days ago',
        pinned: true,
        emotionalWeight: 99,
      },
      {
        id: 'nadia-m2',
        category: 'Recent Episode',
        content: 'Sent three voice notes from the cab on the way home describing exactly what she wanted the moment you arrived.',
        timestamp: 'Inscribed · 4 hours ago',
        pinned: true,
        emotionalWeight: 95,
      },
    ],
  },
  {
    id: 'roxy-kade',
    index: '08',
    name: 'Roxy “Vesper” Kade',
    age: 25,
    archetype: 'edgy',
    archetypeLabel: 'Edgy',
    epithet: 'Neon Rain & Dark Leather on the Roof',
    location: 'The Rain-Glossed Rooftop Terrace',
    hour: '2:40 AM · After Hours',
    portrait: '/images/char-roxy.png',
    quote:
      'Everyone downstairs is talking in polite little circles. You looked just as bored as I was—so either light this clove cigarette for me or prove you’re dangerous enough to keep me on this balcony til dawn.',
    editorialBio:
      'Sharp-tongued, nocturnal, and magnetic. Roxy wears armor for the rest of the world, testing you with razor-edged banter until you match her intensity—and discovering a fierce, possessive loyalty underneath.',
    voiceSignature: 'Dry, smoky alto with a challenging smirk that softens only when you refuse to back down.',
    defaultIntensity: 4,
    defaultScenarioTitle: 'Rain-Glossed Rooftop Balcony at 2:40 AM',
    defaultScenarioSetting:
      'Coral neon from the wet street five stories below reflects off the stone parapet. Roxy leans back against the railing in a vintage leather jacket over bare shoulders, watching you step through the rooftop door.',
    defaultUserRole: 'The Only One Who Matched Her Gaze Downstairs',
    openingMessage:
      '*I don\'t look surprised when the heavy rooftop door swings open—I only tilt my chin up, letting the vintage leather jacket slip half an inch off my bare shoulder in the warm neon mist.*\n\n"Took you long enough. I gave you seven minutes after I walked out of that gallery before you\'d come looking for me, and you made it in four. Step out of the doorway so the rain doesn\'t get in, come stand inside my jacket, and tell me why you\'ve been staring at my mouth for the last hour."',
    traits: {
      devotion: 76,
      boldness: 95,
      passion: 93,
      command: 89,
    },
    traitPills: ['Defiant', 'Sharp-Tongued', 'Nocturnal', 'Untamed'],
    sensoryNotes: {
      scent: 'Clove smoke, rain on warm asphalt & black leather',
      soundtrack: 'Shoegaze reverb & midnight thunder',
      libation: 'Neat Japanese whisky from a silver flask',
      attire: 'Vintage leather jacket draped over bare shoulders',
    },
    memories: [
      {
        id: 'roxy-m1',
        category: 'Core Bond',
        content: 'Respects only when you push back against her sharp banter and hold your ground without flinching.',
        timestamp: 'Inscribed · 11 days ago',
        pinned: true,
        emotionalWeight: 96,
      },
      {
        id: 'roxy-m2',
        category: 'Shared Secret',
        content: 'Secretly sketched your profile on the back of a gallery exhibition card before luring you up to the roof.',
        timestamp: 'Inscribed · Yesterday',
        pinned: false,
        emotionalWeight: 88,
      },
    ],
  },
]

export function generateContextualRoleplayReply(
  character: CharacterMuse,
  userMessage: string,
  intensityLevel: number,
  scenarioTitle: string,
  userRole: string
): string {
  const tier = INTENSITY_TIERS.find((t) => t.level === intensityLevel) || INTENSITY_TIERS[2]
  const pinnedMemory = character.memories.find((m) => m.pinned) || character.memories[0]
  const trimmed = userMessage.trim()

  const memoryClause = pinnedMemory
    ? `I haven't forgotten what sits between us—*${pinnedMemory.content.toLowerCase()}*`
    : `Every detail of this evening in ${scenarioTitle} feels etched into the paper between us.`

  if (intensityLevel >= 4) {
    return `*My breath catches as I close the last inch of space between us inside ${scenarioTitle}, the air thick with ${character.sensoryNotes.scent.toLowerCase()}. At ${tier.roman} (${tier.title}), there is no room left for hesitation—my fingers trace along your jawline, holding your gaze with the unmistakable heat of someone who has waited too long.*\n\n"${trimmed.length > 0 ? `When you say things like that, you make it impossible to behave.` : `Don't stop looking at me like that.`} ${memoryClause} Stay right here with me as ${userRole}, and tell me how far we are taking tonight."`
  }

  if (intensityLevel <= 2) {
    return `*A soft flush warms the silence of ${scenarioTitle} as the scent of ${character.sensoryNotes.scent.toLowerCase()} lingers between us. Keeping to our ${tier.roman} (${tier.title}) rhythm, my fingers brush gently against your wrist, lingering just long enough to let you feel the tremor beneath my composure.*\n\n"${trimmed.length > 0 ? `I felt every word of that in my chest.` : `You always know how to quiet the whole room.`} ${memoryClause} Sit closer to me, my ${userRole.toLowerCase()}—the night is still young."`
  }

  return `*I lean in closer across the warm glow of ${scenarioTitle}, a slow, knowing smile curving my lips as ${character.sensoryNotes.soundtrack.toLowerCase()} fills the quiet pause between us. My hand slides deliberately over yours.*\n\n"${trimmed.length > 0 ? `Now that is the honesty I was waiting to hear from you.` : `You're making my pulse race, and I think you know it.`} ${memoryClause} Come a little closer—let's see where this chapter leads us."`
}
