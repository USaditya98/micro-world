// The animals, fish and trees that are native to each real world biome.
//
// short is for the narrow top bar, and mark picks a colour there other than its niche's.
// Every one fills a niche of the forest that the simulation was balanced on: like names
// the species that it lives like, and anything else listed here differs from that. The
// food chain follows from the niches, unless prey says otherwise.
const DAY = 24;
// Very large plant eaters: few, slow to breed, and hunted by nothing.
const giant = (more) => ({ like: 'deer', niche: 'giant', startCount: 4, maxPopulation: 8, body: 2.4, lifespan: 200 * DAY, maturity: 20 * DAY, hungerRate: 1.7, crowdRadius: 7, crowdLimit: 5, gestation: 12 * DAY, litter: [1, 1], breedingRest: 24 * DAY, threatRadius: 0, ...more });
// The rest live in ways that no animal at home does, so they have niches of their own, and
// say what they eat themselves. kind groups them in long lists.
// Climbers of the treetops, where only birds and other climbers can reach them.
const climber = (more) => ({ like: 'squirrel', arboreal: true, crowdLimit: 7, ...more });
const monkey = (more) => climber({ niche: 'monkey', mark: 'squirrel', herds: true, startCount: 8, maxPopulation: 20, body: 0.4, lifespan: 100 * DAY, maturity: 12 * DAY, threatRadius: 5, hungerRate: 1.2, litter: [1, 1], gestation: 7 * DAY, breedingRest: 13 * DAY, ...more });
// Birds of the trees. Fruit and insects give them the water that they need.
const songbird = (more) => ({
  like: 'squirrel', niche: 'songbird', kind: 'Birds', mark: 'owl', flies: true, nocturnal: false, diet: { nuts: true }, startCount: 6, maxPopulation: 16, body: 0.06,
  lifespan: 75 * DAY, maturity: 9 * DAY, speed: 3, fleeSpeed: 5, hungerRate: 1, thirstRate: 0, thirstyAt: 100, energyPerStep: 0.4, mateRadius: 40, crowdRadius: 7, crowdLimit: 5, litter: [1, 3], gestation: 6 * DAY, breedingRest: 13 * DAY, ...more,
});
// Cold blood needs little food. The young look after themselves from the start.
const reptile = (more) => ({
  like: 'fox', kind: 'Reptiles', mark: 'duck', independent: true, startCount: 3, maxPopulation: 6, body: 0.2, lifespan: 130 * DAY, maturity: 14 * DAY, speed: 1, huntSpeed: 3, fleeSpeed: 2, hungerRate: 0.16, thirstRate: 0.5,
  perception: 8, catchChance: 0.3, preyPerPredator: 5, litter: [2, 4], gestation: 8 * DAY, breedingRest: 22 * DAY, ...more,
});
const frog = (more) => ({
  like: 'rabbit', niche: 'frog', kind: 'Amphibians', mark: 'fish', independent: true, diet: { insects: true }, startCount: 14, maxPopulation: 40, body: 0.02, pasture: 0, lifespan: 60 * DAY, maturity: 7 * DAY,
  speed: 1, fleeSpeed: 3, threatRadius: 2, hungerRate: 1, thirstRate: 2, crowdRadius: 5, crowdLimit: 7, mateRadius: 16, litter: [2, 5], gestation: 4 * DAY, breedingRest: 8 * DAY, startsNear: 'water', sleeps: [8, 17], ...more,
});
// Small animals that share the ground with the hares.
const small = (more) => ({ like: 'rabbit', mark: 'squirrel', startCount: 12, maxPopulation: 45, body: 0.12, crowdLimit: 6, ...more });

export const NATIVE_ANIMALS = {
  ghats: {
    ghats_hare: { like: 'rabbit', name: 'Black-naped hare', plural: 'Hares' },
    sambar: { like: 'deer', name: 'Sambar', plural: 'Sambar' },
    nilgiri_tahr: { like: 'goat', name: 'Nilgiri tahr', plural: 'Tahr' },
    giant_squirrel: { like: 'squirrel', name: 'Malabar giant squirrel', plural: 'Giant squirrels', short: 'Squirrels', arboreal: true, hungerRate: 1.6, maxPopulation: 36 },
    spotbill: { like: 'duck', name: 'Spot-billed duck', plural: 'Ducks' },
    dhole: { like: 'fox', name: 'Dhole', plural: 'Dholes', prey: ['ghats_hare', 'spotbill'], young: ['sambar', 'barking_deer'] },
    hawk_eagle: { like: 'owl', name: 'Crested hawk-eagle', plural: 'Hawk-eagles', short: 'Eagles', nocturnal: false, prey: ['ghats_hare', 'wood_pigeon', 'malabar_parakeet'] },
    tiger: { like: 'wolf', name: 'Bengal tiger', plural: 'Tigers', prey: ['sambar', 'nilgiri_tahr', 'ghats_hare'], young: ['gaur'] },
    asian_elephant: giant({ name: 'Asian elephant', plural: 'Elephants' }),
    gaur: giant({ name: 'Gaur', plural: 'Gaur', mark: 'giraffe', herds: true, body: 2, startCount: 5, maxPopulation: 9, threatRadius: 4, fleeSpeed: 3 }),
    leopard: { like: 'wolf', niche: 'leopard', mark: 'fox', name: 'Indian leopard', plural: 'Leopards', reachesUp: true, body: 0.8, startCount: 3, maxPopulation: 5, litter: [1, 2], prey: ['ghats_hare', 'barking_deer'], young: ['sambar', 'nilgiri_langur', 'macaque'] },
    sloth_bear: { like: 'deer', niche: 'bear', mark: 'wolf', name: 'Sloth bear', plural: 'Sloth bears', short: 'Bears', herds: false, diet: { insects: true, nuts: true }, body: 1.3, startCount: 3, maxPopulation: 7, pasture: 0, threatRadius: 0, hungerRate: 1, hungerPerNut: 130, biteSize: 0.16, lifespan: 110 * DAY, breedingRest: 20 * DAY, sleeps: [10, 16] },
    barking_deer: { like: 'deer', niche: 'muntjac', mark: 'deer', name: 'Barking deer', plural: 'Barking deer', herds: false, body: 0.5, startCount: 12, maxPopulation: 28, hungerRate: 1.8, crowdLimit: 4, gestation: 6 * DAY, breedingRest: 9 * DAY },
    nilgiri_langur: monkey({ name: 'Nilgiri langur', plural: 'Langurs', hungerPerNut: 220 }),
    macaque: monkey({ name: 'Lion-tailed macaque', plural: 'Macaques', startCount: 7, maxPopulation: 18 }),
    flying_squirrel: climber({ niche: 'glider', mark: 'squirrel', name: 'Indian giant flying squirrel', plural: 'Flying squirrels', glides: true, startCount: 8, maxPopulation: 22, litter: [1, 2], hungerRate: 1.5, sleeps: [6, 18] }),
    great_hornbill: songbird({ name: 'Great hornbill', plural: 'Great hornbills', startCount: 4, maxPopulation: 8, body: 0.2, lifespan: 110 * DAY, litter: [1, 2] }),
    pied_hornbill: songbird({ name: 'Malabar pied hornbill', plural: 'Pied hornbills', startCount: 4, maxPopulation: 10, body: 0.12, lifespan: 100 * DAY, litter: [1, 2] }),
    grey_hornbill: songbird({ name: 'Malabar grey hornbill', plural: 'Grey hornbills', startCount: 6, maxPopulation: 12, body: 0.08, lifespan: 90 * DAY, litter: [1, 2] }),
    whistling_thrush: songbird({ name: 'Malabar whistling thrush', plural: 'Thrushes', diet: { insects: true, nuts: true }, startsNear: 'water', maxPopulation: 14 }),
    malabar_parakeet: songbird({ name: 'Malabar parakeet', plural: 'Parakeets', herds: true, startCount: 12, maxPopulation: 32, crowdLimit: 7, threatRadius: 4, litter: [2, 4] }),
    barbet: songbird({ name: 'White-cheeked barbet', plural: 'Barbets', maxPopulation: 16 }),
    wood_pigeon: songbird({ name: 'Nilgiri wood pigeon', plural: 'Wood pigeons', startCount: 8, maxPopulation: 20, threatRadius: 4, breedingRest: 10 * DAY }),
    serpent_eagle: { like: 'owl', niche: 'snake_eagle', mark: 'owl', name: 'Crested serpent eagle', plural: 'Serpent eagles', nocturnal: false, prey: ['pit_viper', 'gliding_frog', 'torrent_toad'], young: ['king_cobra', 'rock_python', 'monitor'], startCount: 3, maxPopulation: 5, hungerRate: 0.3, preyPerPredator: 8, breedingRest: 24 * DAY },
    king_cobra: reptile({ niche: 'king_cobra', name: 'King cobra', plural: 'King cobras', prey: ['pit_viper'], young: ['rock_python', 'monitor'], perception: 12, hungerRate: 0.09, preyPerPredator: 3, threatRadius: 3 }),
    pit_viper: reptile({ niche: 'viper', name: 'Malabar pit viper', plural: 'Pit vipers', arboreal: true, reachesUp: true, prey: ['gliding_frog', 'torrent_toad'], startCount: 9, maxPopulation: 20, body: 0.05, maturity: 9 * DAY, lifespan: 90 * DAY, huntSpeed: 2, threatRadius: 3, preyPerPredator: 2, litter: [2, 5], breedingRest: 13 * DAY, sleeps: [8, 16] }),
    rock_python: reptile({ niche: 'python', name: 'Indian rock python', plural: 'Pythons', reachesUp: true, prey: ['ghats_hare', 'giant_squirrel'], young: ['barking_deer'], body: 0.9, hungerRate: 0.1, hungerPerPrey: 80, threatRadius: 3 }),
    monitor: reptile({ niche: 'monitor', name: 'Bengal monitor', plural: 'Monitors', diet: { insects: true }, prey: ['gliding_frog', 'torrent_toad', 'purple_frog'], body: 0.15, startCount: 5, maxPopulation: 12, speed: 2, fleeSpeed: 3, hungerRate: 0.4, threatRadius: 3, sleeps: [19, 7] }),
    gliding_frog: frog({ name: 'Malabar gliding frog', plural: 'Gliding frogs', arboreal: true, glides: true, startsNear: 'trees', escapesUp: true }),
    purple_frog: frog({ name: 'Purple frog', plural: 'Purple frogs', startCount: 10, maxPopulation: 28, burrows: true, sleeps: [6, 19] }),
    torrent_toad: frog({ name: 'Malabar torrent toad', plural: 'Torrent toads', thirstRate: 2.6 }),
  },
  savanna: {
    scrub_hare: { like: 'rabbit', name: 'Scrub hare', plural: 'Hares' },
    zebra: { like: 'deer', name: 'Plains zebra', plural: 'Zebras', startCount: 12, maxPopulation: 30 },
    klipspringer: { like: 'goat', name: 'Klipspringer', plural: 'Klipspringers', short: 'Antelopes' },
    vervet: { like: 'squirrel', name: 'Vervet monkey', plural: 'Monkeys' },
    egyptian_goose: { like: 'duck', name: 'Egyptian goose', plural: 'Geese' },
    jackal: { like: 'fox', name: 'Black-backed jackal', plural: 'Jackals' },
    martial_eagle: { like: 'owl', name: 'Martial eagle', plural: 'Eagles', short: 'Eagles', nocturnal: false },
    lion: { like: 'wolf', name: 'Lion', plural: 'Lions' },
    african_elephant: giant({ name: 'African elephant', plural: 'Elephants' }),
    giraffe: giant({ name: 'Giraffe', plural: 'Giraffes', mark: 'giraffe', body: 1.8 }),
  },
  amazon: {
    agouti: { like: 'rabbit', name: 'Agouti', plural: 'Agoutis' },
    brocket: { like: 'deer', name: 'Red brocket', plural: 'Brocket deer', short: 'Deer' },
    peccary: { like: 'goat', name: 'Collared peccary', plural: 'Peccaries', climbs: false, startsNear: null },
    squirrel_monkey: { like: 'squirrel', name: 'Squirrel monkey', plural: 'Monkeys' },
    muscovy: { like: 'duck', name: 'Muscovy duck', plural: 'Ducks' },
    ocelot: { like: 'fox', name: 'Ocelot', plural: 'Ocelots' },
    harpy: { like: 'owl', name: 'Harpy eagle', plural: 'Harpy eagles', short: 'Eagles', nocturnal: false, prey: ['agouti', 'squirrel_monkey'] },
    jaguar: { like: 'wolf', name: 'Jaguar', plural: 'Jaguars' },
    tapir: giant({ name: 'Lowland tapir', plural: 'Tapirs', body: 1.5, startCount: 5, maxPopulation: 9 }),
  },
  himalaya: {
    woolly_hare: { like: 'rabbit', name: 'Woolly hare', plural: 'Hares' },
    musk_deer: { like: 'deer', name: 'Himalayan musk deer', plural: 'Musk deer', short: 'Deer' },
    himalayan_tahr: { like: 'goat', name: 'Himalayan tahr', plural: 'Tahr' },
    red_panda: { like: 'squirrel', name: 'Red panda', plural: 'Red pandas', short: 'Pandas' },
    bar_headed_goose: { like: 'duck', name: 'Bar-headed goose', plural: 'Geese' },
    hill_fox: { like: 'fox', name: 'Himalayan red fox', plural: 'Foxes' },
    himalayan_owl: { like: 'owl', name: 'Himalayan owl', plural: 'Owls' },
    snow_leopard: { like: 'wolf', name: 'Snow leopard', plural: 'Snow leopards', short: 'Leopards', climbs: true },
    yak: giant({ name: 'Wild yak', plural: 'Yaks', body: 2, startCount: 5 }),
  },
  temperate: {
    brown_hare: { like: 'rabbit', name: 'European hare', plural: 'Hares' },
    roe_deer: { like: 'deer', name: 'Roe deer', plural: 'Roe deer' },
    chamois: { like: 'goat', name: 'Chamois', plural: 'Chamois' },
    red_squirrel: { like: 'squirrel', name: 'Red squirrel', plural: 'Squirrels' },
    mallard: { like: 'duck', name: 'Mallard', plural: 'Mallards' },
    red_fox: { like: 'fox', name: 'Red fox', plural: 'Foxes' },
    tawny_owl: { like: 'owl', name: 'Tawny owl', plural: 'Owls' },
    grey_wolf: { like: 'wolf', name: 'Grey wolf', plural: 'Wolves' },
    bison: giant({ name: 'European bison', plural: 'Bison', startCount: 5 }),
  },
  australia: {
    bettong: { like: 'rabbit', name: 'Rufous bettong', plural: 'Bettongs' },
    kangaroo: { like: 'deer', name: 'Eastern grey kangaroo', plural: 'Kangaroos', startCount: 12, maxPopulation: 30 },
    rock_wallaby: { like: 'goat', name: 'Brush-tailed rock-wallaby', plural: 'Rock-wallabies', short: 'Wallabies' },
    koala: { like: 'squirrel', name: 'Koala', plural: 'Koalas' },
    wood_duck: { like: 'duck', name: 'Australian wood duck', plural: 'Wood ducks', short: 'Ducks' },
    quoll: { like: 'fox', name: 'Spotted-tailed quoll', plural: 'Quolls' },
    wedge_tail: { like: 'owl', name: 'Wedge-tailed eagle', plural: 'Eagles', nocturnal: false },
    dingo: { like: 'wolf', name: 'Dingo', plural: 'Dingoes' },
    emu: giant({ name: 'Emu', plural: 'Emus', body: 0.9, startCount: 6, maxPopulation: 10, litter: [1, 3] }),
  },
  tundra: {
    arctic_hare: { like: 'rabbit', name: 'Arctic hare', plural: 'Hares' },
    caribou: { like: 'deer', name: 'Caribou', plural: 'Caribou', startCount: 12, maxPopulation: 30 },
    dall_sheep: { like: 'goat', name: 'Dall sheep', plural: 'Dall sheep', short: 'Sheep' },
    lemming: small({ name: 'Brown lemming', plural: 'Lemmings' }),
    snow_goose: { like: 'duck', name: 'Snow goose', plural: 'Geese' },
    arctic_fox: { like: 'fox', name: 'Arctic fox', plural: 'Foxes' },
    snowy_owl: { like: 'owl', name: 'Snowy owl', plural: 'Owls', nocturnal: false },
    arctic_wolf: { like: 'wolf', name: 'Arctic wolf', plural: 'Wolves' },
    muskox: giant({ name: 'Muskox', plural: 'Muskoxen', body: 1.8, startCount: 6, maxPopulation: 10 }),
  },
  desert: {
    desert_hare: { like: 'rabbit', name: 'Desert hare', plural: 'Hares', maxPopulation: 110 },
    dorcas: { like: 'deer', name: 'Dorcas gazelle', plural: 'Gazelles' },
    ibex: { like: 'goat', name: 'Nubian ibex', plural: 'Ibex' },
    jerboa: small({ name: 'Desert jerboa', plural: 'Jerboas' }),
    marbled_duck: { like: 'duck', name: 'Marbled duck', plural: 'Ducks' },
    fennec: { like: 'fox', name: 'Fennec fox', plural: 'Fennecs' },
    eagle_owl: { like: 'owl', name: 'Pharaoh eagle-owl', plural: 'Eagle-owls', short: 'Owls' },
    arabian_wolf: { like: 'wolf', name: 'Arabian wolf', plural: 'Wolves' },
    camel: giant({ name: 'Dromedary', plural: 'Camels', thirstRate: 0.5 }),
  },
};

export const NATIVE_FISH = {
  ghats: {
    danio: { like: 'minnow', name: 'Malabar danio', plural: 'Danios' },
    mahseer: { like: 'carp', name: 'Blue-finned mahseer', plural: 'Mahseer' },
    denison_barb: { like: 'minnow', name: 'Denison barb', plural: 'Denison barbs', body: 0.04, space: 7, brood: [3, 6] },
    snakehead: { like: 'perch', name: 'Great snakehead', plural: 'Snakeheads' },
  },
  savanna: {
    straightfin: { like: 'minnow', name: 'Straightfin barb', plural: 'Barbs' },
    nile_tilapia: { like: 'carp', name: 'Nile tilapia', plural: 'Tilapia' },
    sharptooth: { like: 'perch', name: 'Sharptooth catfish', plural: 'Catfish' },
  },
  amazon: {
    neon_tetra: { like: 'minnow', name: 'Neon tetra', plural: 'Tetras' },
    tambaqui: { like: 'carp', name: 'Tambaqui', plural: 'Tambaqui' },
    piranha: { like: 'perch', name: 'Red-bellied piranha', plural: 'Piranhas' },
  },
  himalaya: {
    stone_loach: { like: 'minnow', name: 'Stone loach', plural: 'Loaches' },
    snow_trout: { like: 'carp', name: 'Snow trout', plural: 'Snow trout' },
    golden_mahseer: { like: 'perch', name: 'Golden mahseer', plural: 'Golden mahseer' },
  },
  temperate: {
    common_minnow: { like: 'minnow', name: 'Common minnow', plural: 'Minnows' },
    common_carp: { like: 'carp', name: 'Common carp', plural: 'Carp' },
    european_perch: { like: 'perch', name: 'European perch', plural: 'Perch' },
  },
  australia: {
    smelt: { like: 'minnow', name: 'Australian smelt', plural: 'Smelt' },
    bony_bream: { like: 'carp', name: 'Bony bream', plural: 'Bony bream' },
    murray_cod: { like: 'perch', name: 'Murray cod', plural: 'Murray cod' },
  },
  tundra: {
    stickleback: { like: 'minnow', name: 'Ninespine stickleback', plural: 'Sticklebacks' },
    whitefish: { like: 'carp', name: 'Broad whitefish', plural: 'Whitefish' },
    arctic_char: { like: 'perch', name: 'Arctic char', plural: 'Char' },
  },
  desert: {
    killifish: { like: 'minnow', name: 'Arabian killifish', plural: 'Killifish' },
    mango_tilapia: { like: 'carp', name: 'Mango tilapia', plural: 'Tilapia' },
    oasis_catfish: { like: 'perch', name: 'North African catfish', plural: 'Catfish' },
  },
};

export const NATIVE_TREES = {
  ghats: {
    // Rainforest on the best soil. The tallest take longest to grow.
    dipterocarp: { like: 'oak', name: 'Dipterocarp', plural: 'Dipterocarps', evergreen: true, height: 5.3, matureDays: 50, lifespan: 460 * DAY, seedSeason: 'spring', drift: 0.5, fruit: { spring: 1.2, summer: 0.5, autumn: 0.45, winter: 0.8 } },
    ironwood: { like: 'pine', name: 'Malabar ironwood', plural: 'Ironwoods', height: 4.6, matureDays: 44, water: 0.55, soil: 0.5, light: 0.65, lifespan: 420 * DAY, seedSeason: 'spring', fruit: { spring: 1, summer: 0.8, autumn: 0.5, winter: 0.4 } },
    nagkesar: { like: 'maple', name: 'Nagkesar', plural: 'Nagkesars', evergreen: true, height: 3.6, matureDays: 46, shade: 0.8, lifespan: 420 * DAY, seedSeason: 'autumn', drift: 0, fruit: { spring: 0.6, summer: 2, autumn: 0.8, winter: 0.4 } },
    wild_durian: { like: 'oak', name: 'Wild durian', plural: 'Wild durians', evergreen: true, height: 4.4, matureDays: 38, seedSeason: 'summer', fruit: { spring: 1.6, summer: 2, autumn: 0.6, winter: 3 } },
    pali: { like: 'maple', name: 'Pali', plural: 'Palis', evergreen: true, height: 4.7, matureDays: 40, seedSeason: 'summer', drift: 0, fruit: { spring: 1.2, summer: 2.2, autumn: 0.5, winter: 0.5 } },
    black_dammar: { like: 'maple', name: 'Black dammar', plural: 'Black dammars', evergreen: true, height: 5, matureDays: 36, seedSeason: 'winter', drift: 0, fruit: { spring: 1, summer: 0.3, autumn: 0.6, winter: 4.5 } },
    // Between rainforest and dry woods.
    jamun: { like: 'willow', name: 'Jamun', plural: 'Jamuns', evergreen: true, height: 3.7, matureDays: 22, water: 0.7, seedSeason: 'summer', drift: 0, lifespan: 300 * DAY, fruit: { spring: 2, summer: 2.6, autumn: 0.5, winter: 0.3 } },
    jackfruit: { like: 'oak', name: 'Jackfruit', plural: 'Jackfruits', evergreen: true, height: 3.4, matureDays: 26, seedSeason: 'summer', fruit: { spring: 3, summer: 2.2, autumn: 0.5, winter: 0.8 } },
    // Figs fruit in every season, and feed the forest when little else does.
    cluster_fig: { like: 'willow', name: 'Cluster fig', plural: 'Cluster figs', evergreen: true, height: 3.3, matureDays: 16, water: 0.68, seedSeason: 'summer', fruit: { spring: 2.6, summer: 1.8, autumn: 1, winter: 5 } },
    // Moist woods that drop their leaves in the dry season.
    kindal: { like: 'maple', name: 'Kindal', plural: 'Kindals', height: 4.1, matureDays: 28, water: 0.5, soil: 0.5, light: 0.75, seedSeason: 'winter', drift: 0.7, fruit: { spring: 0.4, summer: 0.2, autumn: 0.6, winter: 1.5 } },
    ben_teak: { like: 'maple', name: 'Ben teak', plural: 'Ben teaks', height: 4.4, matureDays: 26, water: 0.5, soil: 0.48, light: 0.75, seedSeason: 'winter', drift: 0.7, fruit: { spring: 0.4, summer: 0.2, autumn: 0.6, winter: 1.2 } },
    teak: { like: 'maple', name: 'Teak', plural: 'Teaks', height: 4.2, water: 0.48 },
    mango: { like: 'oak', name: 'Wild mango', plural: 'Wild mangoes', evergreen: true, height: 3.9, matureDays: 24, water: 0.52, soil: 0.5, seedSeason: 'summer', fruit: { spring: 4, summer: 1.6, autumn: 0.45, winter: 0.2 } },
    nilgiri_rhododendron: { like: 'larch', name: 'Nilgiri rhododendron', plural: 'Rhododendrons', evergreen: true, height: 2.6 },
    pongam: { like: 'alder', name: 'Pongam', plural: 'Pongams', evergreen: true, height: 3.2 },
  },
  savanna: {
    umbrella_thorn: { like: 'birch', name: 'Umbrella thorn', short: 'Acacia', plural: 'Umbrella thorns', height: 3.1, water: 0.36, soil: 0.35, lifespan: 260 * DAY },
    baobab: { like: 'oak', name: 'Baobab', plural: 'Baobabs', height: 4, water: 0.34, soil: 0.4 },
    marula: { like: 'maple', name: 'Marula', plural: 'Marulas', height: 3.4, water: 0.4, soil: 0.45 },
    sausage_tree: { like: 'willow', name: 'Sausage tree', plural: 'Sausage trees', height: 3.3 },
    fever_tree: { like: 'alder', name: 'Fever tree', plural: 'Fever trees', height: 3.8 },
  },
  amazon: {
    kapok: { like: 'oak', name: 'Kapok', plural: 'Kapoks', evergreen: true, height: 5.2 },
    brazil_nut: { like: 'maple', name: 'Brazil nut', plural: 'Brazil nut trees', evergreen: true, height: 4.8 },
    cecropia: { like: 'birch', name: 'Cecropia', plural: 'Cecropias', evergreen: true, height: 3.7 },
    acai: { like: 'alder', name: 'Açaí palm', plural: 'Açaí palms', evergreen: true, height: 4 },
    rubber_tree: { like: 'willow', name: 'Rubber tree', plural: 'Rubber trees', evergreen: true, height: 3.9 },
  },
  himalaya: {
    deodar: { like: 'pine', name: 'Deodar cedar', plural: 'Deodars', height: 4.8 },
    blue_pine: { like: 'larch', name: 'Blue pine', plural: 'Blue pines', evergreen: true, height: 4.2 },
    tree_rhododendron: { like: 'maple', name: 'Tree rhododendron', plural: 'Rhododendrons', evergreen: true, height: 2.9 },
    himalayan_birch: { like: 'birch', name: 'Himalayan birch', plural: 'Birches', height: 3.4 },
    himalayan_alder: { like: 'alder', name: 'Himalayan alder', plural: 'Alders', height: 3.5 },
  },
  temperate: {
    english_oak: { like: 'oak', name: 'English oak', plural: 'Oaks' },
    beech: { like: 'maple', name: 'European beech', plural: 'Beeches', height: 4 },
    scots_pine: { like: 'pine', name: 'Scots pine', plural: 'Scots pines' },
    silver_birch: { like: 'birch', name: 'Silver birch', plural: 'Silver birches' },
    white_willow: { like: 'willow', name: 'White willow', plural: 'White willows' },
  },
  australia: {
    red_gum: { like: 'willow', name: 'River red gum', plural: 'River red gums', evergreen: true, height: 4.4 },
    yellow_box: { like: 'oak', name: 'Yellow box', plural: 'Yellow boxes', evergreen: true, height: 3.8, water: 0.45, soil: 0.45 },
    snow_gum: { like: 'pine', name: 'Snow gum', plural: 'Snow gums', height: 2.9 },
    golden_wattle: { like: 'birch', name: 'Golden wattle', plural: 'Golden wattles', evergreen: true, height: 2.4, water: 0.4, soil: 0.35, lifespan: 90 * DAY },
    she_oak: { like: 'larch', name: 'Drooping she-oak', plural: 'She-oaks', evergreen: true, height: 3.1 },
  },
  tundra: {
    arctic_willow: { like: 'willow', name: 'Arctic willow', plural: 'Arctic willows', height: 0.8, shade: 0.25 },
    dwarf_birch: { like: 'birch', name: 'Dwarf birch', plural: 'Dwarf birches', height: 0.9, shade: 0.25, soil: 0.35, water: 0.45 },
    green_alder: { like: 'alder', name: 'Green alder', plural: 'Green alders', height: 1.4, shade: 0.35 },
    black_spruce: { like: 'pine', name: 'Black spruce', plural: 'Black spruces', height: 2.6, shade: 0.5 },
    tamarack: { like: 'larch', name: 'Tamarack', plural: 'Tamaracks', height: 2.4, shade: 0.4 },
  },
  desert: {
    date_palm: { like: 'willow', name: 'Date palm', plural: 'Date palms', evergreen: true, height: 3.8, soil: 0.35 },
    twisted_acacia: { like: 'birch', name: 'Twisted acacia', short: 'Acacia', plural: 'Twisted acacias', evergreen: true, height: 2.4, water: 0.24, soil: 0.25, lifespan: 260 * DAY },
    tamarisk: { like: 'alder', name: 'Tamarisk', plural: 'Tamarisks', evergreen: true, height: 2.2, soil: 0.22, water: 0.4 },
    ghaf: { like: 'pine', name: 'Ghaf', plural: 'Ghafs', height: 2.9, water: 0.22, soil: 0.25 },
    jujube: { like: 'oak', name: 'Christ’s thorn jujube', plural: 'Jujubes', evergreen: true, height: 2.7, water: 0.32, soil: 0.35 },
  },
};

export const withArticle = (name) => `${/^[aeiou](?!u)/i.test(name) ? 'an' : 'a'} ${/^(?:Bengal|European|Egyptian|Himalayan|Indian|Denison|Nubian|Arabian|North|Murray|Malabar|African|Asian|Arctic|Australian|Nilgiri|Dall|Pharaoh|Dorcas)/.test(name) ? name : name[0].toLowerCase() + name.slice(1)}`;

// Adds every native to a list, on top of the one it lives like.
export function addNatives(list, natives) {
  for (const group of Object.values(natives)) {
    for (const [id, { like, ...own }] of Object.entries(group)) list[id] = { ...list[like], niche: like, ...own, id };
  }
}
// The natives of the same biome that fill the given niches.
export const inNiches = (group, niches) => Object.entries(group).filter(([, own]) => niches.includes(own.niche ?? own.like)).map(([id]) => id);
