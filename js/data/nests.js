import { NATIVE_ANIMALS } from './natives.js';

// Homes that animals build, and how they live around them. Distances are in
// squares and times in hours. Deer and goats build nothing: they keep to a herd.
export const NESTS = {
  // inside: animals at home are out of sight and out of reach.
  rabbit: { name: 'Burrow', plural: 'Burrows', inside: true, members: 8, hours: 8, range: 9, apart: 4 },
  // backed: only beside a tree or rock.
  // apart also keeps rival families at a distance, so it sets the territory.
  fox: { name: 'Den', plural: 'Dens', inside: true, backed: true, members: 6, hours: 14, range: 14, apart: 10, territory: 7 },
  owl: { name: 'Nest', plural: 'Nests', inside: false, tree: true, members: 4, hours: 12, range: 16, apart: 6, territory: 8 },
  wolf: { name: 'Wolf den', plural: 'Wolf dens', inside: true, backed: true, members: 6, hours: 18, range: 20, apart: 16, territory: 9 },
};

export const LIFE = {
  // Hours of the day that each kind sleeps through, unless hungry or thirsty.
  sleeps: { rabbit: [11, 16], deer: [0, 4], fox: [11, 16], squirrel: [21, 5], duck: [22, 4], goat: [0, 4], wolf: [10, 15] },
  // How far an animal walks home to sleep.
  bedtime: 12,
  // An empty home falls in after this long.
  abandoned: 6 * 24,

  // Share of growing up that young spend beside the nest, and with their mother.
  nestling: 0.2,
  dependent: 0.5,
  // An hour of feeding, and the share of it that the mother has to find.
  milk: 22,
  cost: 0.06,
  // Young this hungry call their mother back.
  calls: 45,

  // Running for cover: how far away it may be, and how long to stay in.
  coverReach: 5,
  hides: 3,

  // Deer and goats stay within this distance of the middle of their herd.
  herd: 6,
  herdReach: 14,

  // Outside these temperatures an unsheltered animal loses health, more for each
  // degree. Young ones suffer twice as much.
  cold: { rabbit: -3, deer: -6, fox: -6, owl: -5, squirrel: -7, duck: -7, goat: -13, wolf: -11 },
  hot: 33,
  harm: 1.2,
  // Shelter takes off this many degrees of cold or heat, and a home far more.
  shelter: 5,
  // Above this, animals look for shade.
  shadeAbove: 29,
};

// Natives of other biomes live as the species they are like. Birds of the day sleep at night.
for (const group of Object.values(NATIVE_ANIMALS)) {
  for (const [id, { like, niche, name, nocturnal, sleeps, burrows }] of Object.entries(group)) {
    if (NESTS[like] && !niche) NESTS[id] = { ...NESTS[like], ...(like === 'wolf' && { name: 'Den', plural: `${name} dens` }) };
    if (burrows) NESTS[id] = { ...NESTS.rabbit, members: 2, hours: 4, apart: 3, plural: `${name} burrows` };
    LIFE.sleeps[id] = sleeps ? sleeps : nocturnal === false ? [20, 5] : LIFE.sleeps[like];
    LIFE.cold[id] = LIFE.cold[like];
  }
}
