import { CRITICAL, HEALTHY } from '../simulation/survey.js';
import { TRAILS } from './trails.js';

// The heatmaps of Blueprint Mode. ramp runs from low to high as [value, colour],
// and key names three places on it, lowest first.
export const LAYERS = [
  { id: 'grass', name: 'Grass', about: 'How much grass there is to graze.',
    ramp: [[0, '#f3e3b0'], [0.5, '#9cc25a'], [1, '#1f7a34']], key: [[0.1, 'Low'], [0.5, 'Medium'], [0.95, 'High']] },
  { id: 'flowers', name: 'Flowers', cuts: [0.1, 0.6], about: 'Where wildflowers grow, open or not.',
    ramp: [[0, '#eef0d8'], [0.4, '#f0a9c0'], [1, '#a32a72']], key: [[0.03, 'None'], [0.4, 'Some'], [0.95, 'Meadow']] },
  { id: 'pollination', name: 'Pollination', cuts: [0.1, 0.6], about: 'How well bees and butterflies have visited the flowers lately.',
    ramp: [[0, '#e7e0ec'], [0.4, '#f5cf5c'], [1, '#c9720f']], key: [[0.05, 'Hardly any'], [0.4, 'Some visits'], [0.95, 'Busy']] },
  { id: 'trees', name: 'Trees', about: 'How closely trees stand together.',
    ramp: [[0, '#eef0dc'], [0.5, '#74b395'], [1, '#0f4a3a']], key: [[0.05, 'Open land'], [0.5, 'Scattered trees'], [0.95, 'Dense forest']] },
  { id: 'forest', name: 'Tree Health', cuts: [0.35, 0.7], about: 'How the trees are doing. Open land is left clear.',
    ramp: [[0.2, '#a8452a'], [0.5, '#eec55c'], [0.85, '#2c8a55']], key: [[0.2, 'Dying or dead'], [0.5, 'Struggling'], [0.9, 'Healthy']] },
  { id: 'growth', name: 'Tree Growth', cuts: [0.5, 0.8], about: 'How well a young tree would grow, from light, water and soil together.',
    ramp: [[0.35, '#b5563a'], [0.65, '#f0dfa6'], [0.95, '#3f7f3a']], key: [[0.35, 'Poor'], [0.65, 'Slow'], [0.95, 'Good']] },
  { id: 'moisture', name: 'Soil Moisture', about: 'Water in the ground, after trees have drunk their share.',
    ramp: [[0, '#ead3a0'], [0.5, '#7fb3b0'], [1, '#1d4f7c']], key: [[0.05, 'Dry'], [0.5, 'Moist'], [0.95, 'Wet']] },
  { id: 'sunlight', name: 'Sunlight', cuts: [0.45, 0.85], about: 'Light that reaches the ground between the trees.',
    ramp: [[0.25, '#3b3f63'], [0.65, '#c99b55'], [1, '#fff0a8']], key: [[0.25, 'Deep shade'], [0.65, 'Dappled'], [1, 'Full sun']] },
  { id: 'water', name: 'Water', cuts: [0.45, 0.99], about: 'Lakes and streams, and how far the land is from them.',
    ramp: [[0, '#f1dfb8'], [0.45, '#8fc7dc'], [0.8, '#2f82c2'], [1, '#0f4f9c']], key: [[0.1, 'Limited water'], [0.6, 'Water close by'], [1, 'Lake or stream']] },
  { id: 'animals', name: 'Animals', cuts: [0.1, 0.7], about: 'Where animals gather, compared with the busiest spot.',
    ramp: [[0, '#fdf3cf'], [0.5, '#f3a045'], [1, '#a02c18']], key: [[0.02, 'None nearby'], [0.5, 'Some'], [1, 'Most crowded']] },
  { id: 'food', name: 'Food', about: 'Grass for the grazers there now, and weed for fish.',
    ramp: [[0, '#b8431f'], [0.45, '#f3e4b5'], [1, '#17806b']], key: [[0.05, 'Shortage'], [0.45, 'Just enough'], [0.95, 'Plenty']] },
  { id: 'predators', name: 'Predators', cuts: [0.1, 0.7], about: 'Where foxes and owls moved and hunted. Tracks fade within days.',
    ramp: [[0, '#f5ecf6'], [0.45, '#b872c6'], [1, '#54126a']], key: [[0.02, 'Quiet'], [0.45, 'Some activity'], [1, 'Most active']] },
  { id: 'trails', name: 'Animal Trails', cuts: [TRAILS.shows, 0.7], about: 'Ways that animals walk so often that the grass wears off. It comes back where they stop.',
    ramp: [[0, '#eef0dc'], [0.4, '#d8a55c'], [0.9, '#6d3212']], key: [[0.1, 'Untouched'], [0.5, 'Trail'], [0.95, 'Worn bare']] },
  { id: 'soil', name: 'Soil', about: 'Nutrients in the ground, which grass needs to grow.',
    ramp: [[0, '#f4e2ba'], [0.5, '#bd7e43'], [1, '#4f240e']], key: [[0.15, 'Worn out'], [0.55, 'Healthy'], [0.95, 'Rich']] },
  { id: 'groundwater', name: 'Groundwater', about: 'Rain that has sunk deep into the ground. It feeds springs and streams, and old trees in a drought.',
    ramp: [[0, '#efe0bd'], [0.45, '#79b8c9'], [1, '#123c78']], key: [[0.1, 'Empty'], [0.5, 'Usual'], [0.95, 'Full']] },
  { id: 'erosion', name: 'Soil Depth', cuts: [0.35, 0.49], about: 'Where rain has washed soil away, and where it has settled again.',
    ramp: [[0.1, '#a8321c'], [0.35, '#e9a35c'], [0.5, '#e9e4c4'], [0.75, '#7a5a2c']], key: [[0.15, 'Washed away'], [0.5, 'Natural'], [0.7, 'Settled here']] },
  { id: 'temperature', name: 'Temperature', about: 'Worked out from height, shade, bare ground and nearby water.',
    ramp: [[0, '#1f62b8'], [0.5, '#f0ebdc'], [1, '#c8361f']], key: [[0, ''], [0.5, ''], [1, '']] },
  { id: 'diversity', name: 'Biodiversity', about: 'How many kinds of plants, animals, fish and fungi live close by.',
    ramp: [[0, '#f6f1d2'], [0.5, '#5fb3a8'], [1, '#143f73']], key: [[0.1, 'Few kinds'], [0.5, 'Several'], [0.95, 'Many kinds']] },
  { id: 'health', name: 'Health', cuts: [CRITICAL, HEALTHY], about: 'Food, soil, water and biodiversity taken together.',
    ramp: [[CRITICAL - 0.08, '#b72d22'], [(CRITICAL + HEALTHY) / 2, '#f4bd45'], [HEALTHY + 0.12, '#2f8f5b']], key: [[0, 'Critical'], [(CRITICAL + HEALTHY) / 2, 'Stressed'], [1, 'Healthy']] },
];

// The maps by subject, in the order of their tabs. cuts, above, are where a scale is parted
// into its three steps.
export const LAYER_GROUPS = [
  { id: 'flora', name: 'Flora', title: 'Flora & Vegetation', layers: ['grass', 'flowers', 'trees', 'forest', 'growth', 'pollination'] },
  { id: 'environment', name: 'Environment', title: 'Ground, Water & Air', layers: ['moisture', 'sunlight', 'water', 'groundwater', 'soil', 'erosion', 'temperature'] },
  { id: 'fauna', name: 'Fauna', title: 'Animals & Food', layers: ['animals', 'food', 'predators', 'trails'] },
  { id: 'ecosystem', name: 'Ecosystem', title: 'The Whole Ecosystem', layers: ['diversity', 'health'] },
];
export const cutsOf = (layer) => layer.cuts ?? [0.3, 0.7];
