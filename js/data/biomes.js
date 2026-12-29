import { SEASONS } from './climate.js';
import { NATIVE_ANIMALS, NATIVE_FISH, NATIVE_TREES } from './natives.js';

// Real world biomes, all run by the same simulation. Each one lists only what is
// different about it.
//
// land       changes to the shape of the land (see land.js) and its soil:
//   relief    how high the hills are            lakes      share of the low land under water
//   moisture, fertility  added to every square  trees      how dense the forest is
//   grassland how much of the land is open      bare       share of poor soil without grass
//   woods     which tree grows where: high, wet, rich, and anywhere else, with shares
// climate    usedTo: how many degrees warmer than the temperate forest its natives live.
//            They feel heat and cold, grow and breed as if it were that much cooler.
//            drying: how fast the ground dries. humidity: added to that of the season.
// seasons    the year still has four parts of 15 days, in the order of climate.js, and
//            leaves fall in the third.
// look       colours of the ground, the sky and the menu card.
// kind, difficulty  a few words for the map: the climate, and how harsh it is.
const season = (id, name, temperature, chances) => ({ id, name, temperature, chances });

const DATA = {
  ghats: {
    name: 'Western Ghats', place: 'India', kind: 'Tropical monsoon', difficulty: 'Medium',
    about: 'Misty mountains along the west coast of India, older than the Himalayas. The monsoon breaks against them and feeds rainforest, high grassland and countless streams.',
    weather: 'Warm all year, with months of heavy monsoon rain and a dry winter.',
    land: { relief: 1.25, lakes: 0.13, moisture: 0.12, fertility: 0.08, trees: 1.45, grassland: 0.65, foothills: 2.8, peaks: 5.2, treeLine: 7.6, treesThin: 5.6, snowLine: 99, cliff: 1.6,
      woodsFrom: { high: 3.4, rich: 0.8, semi: 0.66 },
      // Rainforest on rich soil, figs and jamun along the water, and woods that shed their leaves on the rest.
      woods: {
        high: { nilgiri_rhododendron: 0.6, wild_durian: 0.15, pali: 0.15, nagkesar: 0.1 },
        wet: { jamun: 0.32, cluster_fig: 0.28, jackfruit: 0.18, pongam: 0.22 },
        rich: { dipterocarp: 0.24, ironwood: 0.18, nagkesar: 0.14, wild_durian: 0.18, pali: 0.14, black_dammar: 0.12 },
        semi: { jamun: 0.24, jackfruit: 0.26, cluster_fig: 0.2, black_dammar: 0.1, dipterocarp: 0.1, mango: 0.1 },
        other: { kindal: 0.28, ben_teak: 0.26, teak: 0.2, mango: 0.26 },
      } },
    climate: { usedTo: 11, swing: 4, drying: 0.9, humidity: 0.08 },
    seasons: [
      season('spring', 'Hot season', 28, { sunny: 45, cloudy: 28, rain: 20, storm: 7 }),
      season('summer', 'Monsoon', 25, { cloudy: 25, rain: 58, storm: 17 }),
      season('autumn', 'Post-monsoon', 25, { sunny: 35, cloudy: 30, rain: 28, storm: 7 }),
      season('winter', 'Dry winter', 21, { sunny: 62, cloudy: 28, rain: 10 }),
    ],
    look: { accent: '#4fae6a', ground: { soil: '#8a4f35', richSoil: '#5d3424', poorSoil: '#a8664a', grassLow: '#8fb04c', grassHigh: '#3f8f3c', straw: '#b9a552', cliff: '#6f7470', cliffDark: '#565c5a' } },
  },
  savanna: {
    name: 'African Savanna', place: 'East Africa', kind: 'Dry grassland', difficulty: 'Medium',
    about: 'Wide golden grassland dotted with flat-topped acacias and rocky hills. Great herds follow the rain, and hunters follow the herds.',
    weather: 'Warm, with a green rainy half of the year and a dry, golden half.',
    land: { relief: 0.55, lakes: 0.1, moisture: 0.02, fertility: 0.1, trees: 0.62, grassland: 1.7, foothills: 1.1, peaks: 3.6, reach: 15, treeLine: 6, treesThin: 3.4, snowLine: 99, cliff: 1.2,
      woods: { high: { umbrella_thorn: 0.7, baobab: 0.3 }, wet: { fever_tree: 0.6, sausage_tree: 0.4 }, rich: { marula: 0.5, umbrella_thorn: 0.35, baobab: 0.15 }, other: { umbrella_thorn: 0.68, baobab: 0.14, marula: 0.18 } } },
    climate: { usedTo: 9, swing: 6, drying: 0.85, humidity: -0.12 },
    seasons: [
      season('spring', 'Long rains', 23, { sunny: 34, cloudy: 22, rain: 34, storm: 10 }),
      season('summer', 'Green season', 25, { sunny: 48, cloudy: 22, rain: 23, storm: 7 }),
      season('autumn', 'Early dry season', 23, { sunny: 60, cloudy: 25, rain: 15 }),
      season('winter', 'Late dry season', 22, { sunny: 66, cloudy: 22, rain: 12 }),
    ],
    look: { accent: '#e0a63a', ground: { soil: '#a5643b', richSoil: '#7d4a2e', poorSoil: '#c08a56', grassLow: '#d2b65a', grassHigh: '#a9a548', straw: '#dcc06a', sand: '#dcb67c', cliff: '#a5795a', cliffDark: '#8a6248', rock: '#a98a70' } },
  },
  amazon: {
    name: 'Amazon Rainforest', place: 'South America', kind: 'Hot and wet', difficulty: 'Easy',
    about: 'The largest rainforest on Earth, flat, flooded and layered with leaves. Most of its nutrients are held by living things, not by its thin red soil.',
    weather: 'Hot and humid all year, with rain on most days.',
    land: { relief: 0.5, lakes: 0.18, moisture: 0.24, fertility: 0.1, trees: 2, grassland: 0.35, foothills: 1.2, peaks: 2.6, treeLine: 9, treesThin: 7, snowLine: 99, cliff: 1.6,
      woods: { high: { brazil_nut: 0.6, kapok: 0.4 }, wet: { acai: 0.62, rubber_tree: 0.38 }, rich: { kapok: 0.45, brazil_nut: 0.35, cecropia: 0.2 }, other: { cecropia: 0.4, rubber_tree: 0.35, brazil_nut: 0.25 } } },
    climate: { usedTo: 11, swing: 3.5, drying: 0.8, humidity: 0.14 },
    seasons: [
      season('spring', 'High water', 26, { sunny: 20, cloudy: 28, rain: 40, storm: 12 }),
      season('summer', 'Falling water', 27, { sunny: 36, cloudy: 28, rain: 28, storm: 8 }),
      season('autumn', 'Low water', 28, { sunny: 45, cloudy: 27, rain: 22, storm: 6 }),
      season('winter', 'Rising water', 26, { sunny: 22, cloudy: 28, rain: 38, storm: 12 }),
    ],
    look: { accent: '#2f9e76', ground: { soil: '#8f4a2f', richSoil: '#5a3222', poorSoil: '#b06a44', grassLow: '#6fa03c', grassHigh: '#2f8238', sand: '#d9c08e', litter: '#5e3a24' } },
  },
  himalaya: {
    name: 'Himalayan Forest', place: 'India, Nepal and Bhutan', kind: 'Cold mountains', difficulty: 'Hard',
    about: 'Cedar, pine and rhododendron climb the lower slopes of the highest mountains on Earth, below bare rock and lasting snow.',
    weather: 'Cool, with a short wet summer and a long, snowy winter.',
    land: { relief: 1.35, lakes: 0.115, moisture: 0.06, fertility: 0.02, trees: 1.15, grassland: 0.8, foothills: 3.2, peaks: 9.5, reach: 24, treeLine: 6.6, treesThin: 4.6, snowLine: 6.2, cliff: 1.8,
      woods: { high: { blue_pine: 0.5, himalayan_birch: 0.3, deodar: 0.2 }, wet: { himalayan_alder: 0.75, tree_rhododendron: 0.25 }, rich: { tree_rhododendron: 0.5, deodar: 0.5 }, other: { deodar: 0.5, blue_pine: 0.25, tree_rhododendron: 0.25 } } },
    climate: { usedTo: -5, swing: 6, drying: 1, humidity: 0 },
    seasons: [
      season('spring', 'Spring', 9, { sunny: 42, cloudy: 28, rain: 25, storm: 5 }),
      season('summer', 'Monsoon', 18, { sunny: 26, cloudy: 28, rain: 36, storm: 10 }),
      season('autumn', 'Autumn', 8, { sunny: 50, cloudy: 30, rain: 17, storm: 3 }),
      season('winter', 'Winter', -4, { sunny: 36, cloudy: 32, rain: 32 }),
    ],
    look: { accent: '#7fa8d6', ground: { soil: '#7f6652', richSoil: '#5a4536', poorSoil: '#a08e76', grassLow: '#a3ac64', grassHigh: '#5b8c4a', sand: '#cfc7b0', cliff: '#7b7f8a', cliffDark: '#5f636f', rock: '#8c9098' } },
  },
  temperate: {
    name: 'Temperate Forest', place: 'Europe', kind: 'Mild, four seasons', difficulty: 'Easy',
    about: 'Oak and beech woods with clearings, streams and four clear seasons. Leaves open in spring, feed the soil in autumn, and leave the ground in light all winter.',
    weather: 'Mild summers, cold winters, and rain in every season.',
    land: { trees: 1.2, moisture: 0.03, fertility: 0.04, peaks: 5.6,
      woods: { high: { scots_pine: 0.75, silver_birch: 0.25 }, wet: { white_willow: 0.7, silver_birch: 0.3 }, rich: { english_oak: 0.5, beech: 0.5 }, other: { beech: 0.35, silver_birch: 0.35, scots_pine: 0.15, english_oak: 0.15 } } },
    climate: { usedTo: -2, swing: 5, drying: 1, humidity: 0.02 },
    seasons: [
      season('spring', 'Spring', 11, { sunny: 36, cloudy: 32, rain: 28, storm: 4 }),
      season('summer', 'Summer', 20, { sunny: 46, cloudy: 26, rain: 21, storm: 7 }),
      season('autumn', 'Autumn', 11, { sunny: 28, cloudy: 34, rain: 32, storm: 6 }),
      season('winter', 'Winter', 1, { sunny: 28, cloudy: 40, rain: 32 }),
    ],
    look: { accent: '#d7803a', ground: { soil: '#7d5b3f', richSoil: '#583c28', grassLow: '#9fb55a', grassHigh: '#588f42' } },
  },
  australia: {
    name: 'Australian Woodland', place: 'Eastern Australia', kind: 'Dry and warm', difficulty: 'Medium',
    about: 'Open eucalypt woodland on old, red soil. Pouched mammals graze and climb where deer and squirrels would live elsewhere.',
    weather: 'Hot, dry summers with storms, and cool, mild winters.',
    land: { relief: 0.8, lakes: 0.115, moisture: 0.02, fertility: 0.05, trees: 0.95, grassland: 1.2, foothills: 1.9, peaks: 4.4, treeLine: 7, treesThin: 4.6, snowLine: 99, cliff: 1.4,
      woods: { high: { snow_gum: 0.65, she_oak: 0.35 }, wet: { red_gum: 0.85, she_oak: 0.15 }, rich: { yellow_box: 0.65, golden_wattle: 0.35 }, other: { yellow_box: 0.45, golden_wattle: 0.3, she_oak: 0.25 } } },
    climate: { usedTo: 5, swing: 7, drying: 0.85, humidity: -0.1 },
    seasons: [
      season('spring', 'Spring', 19, { sunny: 46, cloudy: 26, rain: 23, storm: 5 }),
      season('summer', 'Summer', 28, { sunny: 52, cloudy: 16, rain: 16, storm: 12, drought: 4 }),
      season('autumn', 'Autumn', 18, { sunny: 44, cloudy: 28, rain: 24, storm: 4 }),
      season('winter', 'Winter', 11, { sunny: 42, cloudy: 32, rain: 26 }),
    ],
    look: { accent: '#d2694a', ground: { soil: '#b0593a', richSoil: '#86432d', poorSoil: '#c97f55', grassLow: '#c3b566', grassHigh: '#8a9f55', straw: '#d6bd72', sand: '#e0b98a', cliff: '#b06a4a', cliffDark: '#8f533a', rock: '#a87a62' } },
  },
  tundra: {
    name: 'Arctic Tundra', place: 'Northern Alaska and Canada', kind: 'Polar', difficulty: 'Hard',
    about: 'A cold, windswept plain where trees grow no taller than a bush. Life waits out the winter and hurries through a short, bright summer.',
    weather: 'Long freezing winters, and a few cool months when the ground thaws.',
    land: { relief: 0.5, lakes: 0.16, moisture: 0.12, fertility: 0.06, trees: 0.6, grassland: 1.3, foothills: 1.6, peaks: 5, treeLine: 3.6, treesThin: 2.2, snowLine: 5, cliff: 1.5,
      woods: { high: { dwarf_birch: 0.7, arctic_willow: 0.3 }, wet: { arctic_willow: 0.6, green_alder: 0.4 }, rich: { black_spruce: 0.4, tamarack: 0.25, dwarf_birch: 0.35 }, other: { dwarf_birch: 0.5, arctic_willow: 0.3, black_spruce: 0.2 } } },
    climate: { usedTo: -12, swing: 4, drying: 1.3, humidity: 0.04 },
    seasons: [
      season('spring', 'Thaw', 2, { sunny: 44, cloudy: 34, rain: 22 }),
      season('summer', 'Short summer', 11, { sunny: 48, cloudy: 30, rain: 22 }),
      season('autumn', 'First snow', 1, { sunny: 34, cloudy: 36, rain: 30 }),
      season('winter', 'Polar winter', -12, { sunny: 38, cloudy: 34, rain: 28 }),
    ],
    look: { accent: '#9fd0e6', ground: { soil: '#77695a', richSoil: '#574a3f', poorSoil: '#978b7a', grassLow: '#b3a35c', grassHigh: '#8a9a52', straw: '#bfa35e', sand: '#c3bda9', litter: '#8c5a3a', cliff: '#80858c', cliffDark: '#666b73' } },
  },
  desert: {
    name: 'Desert Ecosystem', place: 'Sahara and Arabia', kind: 'Hot and arid', difficulty: 'Hard',
    about: 'Dunes and bare rock around a river oasis. Nearly everything alive keeps close to water, comes out in the cool hours, or can go without for days.',
    weather: 'Very hot days, cold nights, and rain only now and then.',
    land: { relief: 0.85, lakes: 0.12, moisture: -0.02, fertility: 0.02, trees: 0.45, grassland: 1.2, foothills: 1.6, peaks: 5, treeLine: 5, treesThin: 2.6, snowLine: 99, cliff: 1.3, dunes: 0.47,
      woods: { high: { twisted_acacia: 0.8, ghaf: 0.2 }, wet: { date_palm: 0.72, tamarisk: 0.28 }, rich: { jujube: 0.4, ghaf: 0.4, date_palm: 0.2 }, other: { twisted_acacia: 0.45, ghaf: 0.35, tamarisk: 0.2 } } },
    climate: { usedTo: 13, swing: 9, drying: 0.7, humidity: -0.36 },
    seasons: [
      season('spring', 'Spring', 26, { sunny: 58, cloudy: 22, rain: 17, storm: 3 }),
      season('summer', 'Hot season', 36, { sunny: 66, cloudy: 16, rain: 10, storm: 4, drought: 4 }),
      season('autumn', 'Autumn', 27, { sunny: 58, cloudy: 24, rain: 15, storm: 3 }),
      season('winter', 'Cool season', 17, { sunny: 54, cloudy: 27, rain: 19 }),
    ],
    look: { accent: '#e8b873', ground: { soil: '#cf9a62', richSoil: '#a87a4c', poorSoil: '#e0b57c', grassLow: '#dcbd7c', grassHigh: '#b3a65c', straw: '#e0c48a', sand: '#ecca8d', litter: '#a07a4e', scree: '#c9a57c', cliff: '#c08a5a', cliffDark: '#a06f46', rock: '#b98f68', topsoil: '#b5824f', bedrock: '#7a5233' } },
  },
};

export const BIOMES = Object.fromEntries(Object.entries(DATA).map(([id, biome]) => [id, {
  id, ...biome,
  animals: Object.keys(NATIVE_ANIMALS[id]), fish: Object.keys(NATIVE_FISH[id]), trees: Object.keys(NATIVE_TREES[id]),
}]));

// The forest of Free Play and Levels, with none of these changes.
export const HOME = {
  id: null, name: 'Forest',
  animals: ['rabbit', 'deer', 'fox', 'owl', 'squirrel', 'duck', 'goat', 'wolf'],
  fish: ['minnow', 'carp', 'perch'],
  trees: ['oak', 'pine', 'birch', 'willow', 'maple', 'larch', 'alder'],
  land: {}, climate: { usedTo: 0, drying: 1, humidity: 0 }, seasons: SEASONS, look: { ground: {} },
};

// Where a world is set. Worlds without a biome are the forest.
export const biomeOf = (world) => BIOMES[world?.biome] ?? HOME;
// The temperature as the plants and animals that are used to this place feel it.
export const felt = (world, temperature = world.weather.temperature) => temperature - biomeOf(world).climate.usedTo;
