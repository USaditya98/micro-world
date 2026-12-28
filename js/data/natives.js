// The animals, fish and trees that are native to each real world biome.
//
// short is for the narrow top bar, and mark picks a colour there other than its niche's.
// Every one fills a niche of the forest that the simulation was balanced on: like names
// the species that it lives like, and anything else listed here differs from that. The
// food chain follows from the niches, unless prey says otherwise.
const DAY = 24;
// Very large plant eaters: few, slow to breed, and hunted by nothing.
const giant = (more) => ({ like: 'deer', niche: 'giant', startCount: 4, maxPopulation: 8, body: 2.4, lifespan: 200 * DAY, maturity: 20 * DAY, hungerRate: 1.7, crowdRadius: 7, crowdLimit: 5, gestation: 12 * DAY, litter: [1, 1], breedingRest: 24 * DAY, threatRadius: 0, ...more });
// Small animals that share the ground with the hares.
const small = (more) => ({ like: 'rabbit', mark: 'squirrel', startCount: 12, maxPopulation: 45, body: 0.12, crowdLimit: 6, ...more });

export const NATIVE_ANIMALS = {
  ghats: {
    ghats_hare: { like: 'rabbit', name: 'Black-naped hare', plural: 'Hares' },
    sambar: { like: 'deer', name: 'Sambar', plural: 'Sambar' },
    nilgiri_tahr: { like: 'goat', name: 'Nilgiri tahr', plural: 'Tahr' },
    giant_squirrel: { like: 'squirrel', name: 'Malabar giant squirrel', plural: 'Giant squirrels', short: 'Squirrels' },
    spotbill: { like: 'duck', name: 'Spot-billed duck', plural: 'Ducks' },
    dhole: { like: 'fox', name: 'Dhole', plural: 'Dholes' },
    hawk_eagle: { like: 'owl', name: 'Crested hawk-eagle', plural: 'Hawk-eagles', short: 'Eagles', nocturnal: false },
    tiger: { like: 'wolf', name: 'Bengal tiger', plural: 'Tigers' },
    asian_elephant: giant({ name: 'Asian elephant', plural: 'Elephants' }),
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
    mahseer: { like: 'carp', name: 'Deccan mahseer', plural: 'Mahseer' },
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
    jackfruit: { like: 'oak', name: 'Wild jack', plural: 'Wild jacks', evergreen: true },
    // Drops its leaves in the dry season.
    teak: { like: 'maple', name: 'Teak', plural: 'Teaks', height: 4.2 },
    ironwood: { like: 'pine', name: 'Malabar ironwood', plural: 'Ironwoods', height: 4 },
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

export const withArticle = (name) => `${/^[aeiou](?!u)/i.test(name) ? 'an' : 'a'} ${/^(?:Bengal|European|Egyptian|Himalayan|Nubian|Arabian|North|Murray|Malabar|African|Asian|Arctic|Australian|Nilgiri|Dall|Pharaoh|Dorcas)/.test(name) ? name : name[0].toLowerCase() + name.slice(1)}`;

// Adds every native to a list, on top of the one it lives like.
export function addNatives(list, natives) {
  for (const group of Object.values(natives)) {
    for (const [id, { like, ...own }] of Object.entries(group)) list[id] = { ...list[like], niche: like, ...own, id };
  }
}
// The natives of the same biome that fill the given niches.
export const inNiches = (group, niches) => Object.entries(group).filter(([, own]) => niches.includes(own.niche ?? own.like)).map(([id]) => id);
