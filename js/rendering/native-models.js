import { MODELS } from './home-models.js';
import { beast, cat, climber, climberOfTrees, emu, hare, hind, hopper, hound, raptor, waterfowl } from './native-bodies.js';

// The animals of the real world biomes, with their own colours and proportions.

const eagle = (more) => raptor({ eagle: true, ...more });
const goose = (more) => waterfowl({ long: 1.7, size: 0.86, ...more });

export const NATIVE_MODELS = {
  // Western Ghats
  ghats_hare: () => hare({ FUR: '#9c7a55', PALE: '#efe3cf', NAPE: '#2e2621', ear: 1.25, size: 0.6 }),
  sambar: () => hind({ COAT: '#6b4b36', PALE: '#8d6d52', HORN: '#b09a78', size: 1.12, markerAt: 2.2, mane: '#543a2a' }),
  nilgiri_tahr: () => climber({ COAT: '#6f5b45', SHADE: '#4c3e31', DARK: '#2c2620', HORN: '#3b342d', saddle: '#b3a184', horn: 1 }),
  giant_squirrel: () => climberOfTrees({ FUR: '#7a2f22', PALE: '#ecc9a0', BACK: '#33201c', TIP: '#e9c79a', size: 0.78, markerAt: 0.95 }),
  spotbill: () => waterfowl({ BODY: '#75675a', HEAD: '#b8a68c', BREAST: '#a2917b', BILL: '#2f2c2a', TIP: '#f0c03a', RING: '#8d7c67', WING: '#4e453d', FLASH: '#2f8f6b' }),
  dhole: () => hound({ COAT: '#b5532b', PALE: '#eed4b4', DARK: '#2b1f1b', LEG: '#a84c28', TAIL: '#2b1f1b', size: 0.86, markerAt: 1.15, longer: 1.1, brush: 0.9 }),
  hawk_eagle: () => eagle({ BROWN: '#7a5b40', WING: '#57402e', PALE: '#eadcc3', crest: 1 }),
  tiger: () => cat({ COAT: '#df7f2a', PALE: '#fbf1e0', DARK: '#251b17', stripes: '#251b17', size: 1.32, markerAt: 1.3, longer: 1.05, bulk: 1.12 }),
  asian_elephant: () => beast({ COAT: '#837d7b', DARK: '#5f5a58', size: 1.75, markerAt: 2.2, stout: 1.28, leg: 0.5, neck: 0.12, up: 0.5, headSize: 1.3, trunk: 0.72, tusks: 0.26, ears: 0.17, muzzle: 0.5 }),
  // African Savanna
  scrub_hare: () => hare({ FUR: '#a5937b', PALE: '#f4eddf', ear: 1.6, size: 0.6 }),
  zebra: () => hind({ COAT: '#f3efe6', PALE: '#f3efe6', DARK: '#26221f', horns: null, stripes: '#26221f', mane: '#26221f', TAIL: '#26221f', stout: 1.12, size: 1.05, markerAt: 2 }),
  klipspringer: () => climber({ COAT: '#a98a5e', SHADE: '#8b7250', DARK: '#2c2620', HORN: '#2c2723', horn: 0.35, beard: false, size: 0.72, markerAt: 1.3 }),
  vervet: () => climberOfTrees({ FUR: '#9a9276', PALE: '#efeadb', FACE: '#26211e', tail: 'rope', ear: 0.5, size: 0.86, markerAt: 1 }),
  egyptian_goose: () => goose({ BODY: '#a98d6b', HEAD: '#cdb394', BREAST: '#bda07b', BILL: '#d98a8c', RING: '#7b4a32', EYE: '#7b4a32', WING: '#8c6a49', FLASH: '#f1ece2' }),
  jackal: () => hound({ COAT: '#c18a52', PALE: '#efe0c6', DARK: '#2e2825', LEG: '#c4915b', saddle: '#4a4643', TAIL: '#2e2825', ear: 1.3, size: 0.82, markerAt: 1.15, longer: 1.1, brush: 0.85 }),
  martial_eagle: () => eagle({ BROWN: '#4b3f38', WING: '#3a312c', PALE: '#f1ebe0', crest: 0.4, size: 0.72 }),
  lion: () => cat({ COAT: '#cf9d57', PALE: '#efdcb6', DARK: '#4a3021', mane: '#7c4a26', tuft: '#4a3021', size: 1.32, markerAt: 1.35, longer: 1.08, bulk: 1.1 }),
  african_elephant: () => beast({ COAT: '#8d847c', DARK: '#67605a', size: 1.95, markerAt: 2.45, stout: 1.28, leg: 0.55, neck: 0.12, up: 0.6, headSize: 1.2, trunk: 0.8, tusks: 0.38, ears: 0.27, muzzle: 0.5 }),
  giraffe: () => beast({ COAT: '#e6c485', PALE: '#efd9ae', DARK: '#4a3727', patches: '#a5622d', size: 1.45, markerAt: 3.5, stout: 0.86, leg: 1.12, long: 0.85, neck: 1.25, up: 1.12, headSize: 0.72, horns: 'knobs', shoulder: 0.1 }),
  // Amazon Rainforest
  agouti: () => hare({ FUR: '#8a4f2a', PALE: '#b5794a', PINK: '#a86f5a', ear: 0.32, size: 0.6 }),
  brocket: () => hind({ COAT: '#a34a26', PALE: '#d9a57c', DARK: '#2e1c16', HORN: '#8b735a', horns: 'spikes', size: 0.8, markerAt: 1.65 }),
  peccary: () => climber({ COAT: '#57504a', SHADE: '#6d655d', DARK: '#2a2623', horn: 0, beard: false, collar: '#d6ccb8', snout: true, size: 0.78, markerAt: 1.25 }),
  squirrel_monkey: () => climberOfTrees({ FUR: '#b98c36', PALE: '#f6efe0', FACE: '#f6efe0', tail: 'rope', TIP: '#231e1b', ear: 0.5, size: 0.66 }),
  muscovy: () => waterfowl({ BODY: '#25292a', HEAD: '#2c3130', BREAST: '#23282a', BILL: '#b04a3c', RING: '#2c3130', WING: '#2f4a40', FLASH: '#f4f1ea', PALE: '#25292a', size: 0.86 }),
  ocelot: () => cat({ COAT: '#d9a761', PALE: '#f7ecd6', DARK: '#2b2019', spots: '#2b2019', size: 0.82, markerAt: 1.05, longer: 0.95 }),
  harpy: () => eagle({ BROWN: '#8b9096', WING: '#3a3e44', PALE: '#f3f1ec', crest: 1.4, size: 0.76 }),
  jaguar: () => cat({ COAT: '#d99a42', PALE: '#f8ead0', DARK: '#271c16', spots: '#271c16', size: 1.24, markerAt: 1.25, longer: 0.95, bulk: 1.15 }),
  tapir: () => beast({ COAT: '#5e4d43', PALE: '#7b685b', DARK: '#2c2520', size: 1.2, markerAt: 1.45, stout: 1.08, leg: 0.4, neck: 0.24, up: 0.3, headSize: 0.9, muzzle: 1.7, ears: 0.07, mane: '#3c312b' }),
  // Himalayan Forest
  woolly_hare: () => hare({ FUR: '#b7a68c', PALE: '#f5f0e6', ear: 1.35, size: 0.62 }),
  musk_deer: () => hind({ COAT: '#6e5644', PALE: '#9c8369', DARK: '#2b211b', horns: null, tusks: true, size: 0.72, markerAt: 1.45 }),
  himalayan_tahr: () => climber({ COAT: '#7a4f31', SHADE: '#5c3a25', DARK: '#2a211b', HORN: '#3a332d', horn: 0.7, ruff: '#b98a59', beard: false }),
  red_panda: () => climberOfTrees({ FUR: '#a8452a', PALE: '#f8efe2', FACE: '#f8efe2', BELLY: '#2b1d19', tail: 'ringed', ear: 0.85, EARS: '#f8efe2', size: 0.92, markerAt: 1.05 }),
  bar_headed_goose: () => goose({ BODY: '#b9bcba', HEAD: '#f4f1ea', BREAST: '#a8aba9', BILL: '#e6a23a', RING: '#33302f', NECK: '#55504d', CAP: '#24211f', WING: '#9a9e9d', FLASH: '#33302f' }),
  hill_fox: () => hound({ COAT: '#c0713a', PALE: '#f6e9d6', DARK: '#2f2521', LEG: '#2f2521', size: 0.84, markerAt: 1.15, longer: 1, brush: 1.2 }),
  himalayan_owl: () => raptor({ BROWN: '#6d5746', WING: '#574437', PALE: '#d9c6a8', tufts: 0 }),
  snow_leopard: () => cat({ COAT: '#cfcbc0', PALE: '#f7f5ef', DARK: '#4a4744', spots: '#57534f', size: 1.12, markerAt: 1.2, longer: 0.95, bulk: 1.05, thick: 2 }),
  yak: () => beast({ COAT: '#3a2f29', PALE: '#7e746b', DARK: '#1f1a17', size: 1.42, markerAt: 1.8, stout: 1.2, leg: 0.44, neck: 0.26, up: 0.1, shoulder: 0.2, horns: 'curved', skirt: '#2c231f' }),
  // Temperate Forest
  brown_hare: () => hare({ FUR: '#a9814f', PALE: '#f4ead8', ear: 1.55, size: 0.64 }),
  roe_deer: () => hind({ COAT: '#b06a36', PALE: '#f0dfc4', horns: 'spikes', size: 0.82, markerAt: 1.7 }),
  chamois: () => climber({ COAT: '#8a6440', SHADE: '#5c422d', DARK: '#2a211b', HORN: '#26211e', horn: 0.45, beard: false, mask: '#f2e6cf' }),
  red_squirrel: () => climberOfTrees({ FUR: '#b24d22', PALE: '#f8ecda', TIP: '#c8683a' }),
  mallard: () => MODELS.duck(),
  red_fox: () => MODELS.fox(),
  tawny_owl: () => raptor({ BROWN: '#8a6040', WING: '#6d4a32', PALE: '#e6cfae', tufts: 0 }),
  grey_wolf: () => hound({ COAT: '#7f858c', PALE: '#d6d3cb', DARK: '#33353a', LEG: '#8d9196', size: 1.12, markerAt: 1.15, longer: 1.28, brush: 0.72 }),
  bison: () => beast({ COAT: '#5e3f2a', PALE: '#4a3222', DARK: '#241a14', size: 1.5, markerAt: 1.95, stout: 1.16, leg: 0.5, neck: 0.22, up: -0.05, headSize: 1.15, shoulder: 0.34, horns: 'curved', HORN: '#3a322c', beard: '#38261a' }),
  // Australian Woodland
  bettong: () => hopper({ COAT: '#a96f4a', PALE: '#e6cfb4', size: 0.62, markerAt: 0.95, ears: 0.75, feet: 0.85 }),
  kangaroo: () => hopper({ COAT: '#8f8478', PALE: '#d9d1c4', size: 1.28, markerAt: 1.95 }),
  rock_wallaby: () => hopper({ COAT: '#7a5a48', PALE: '#c49a78', size: 0.86, markerAt: 1.35, ears: 0.8, tuft: '#2f2522' }),
  koala: () => climberOfTrees({ FUR: '#9a9da1', PALE: '#f0eeea', FACE: '#9a9da1', NOSE: '#26262a', tail: null, ear: 1.5, EARS: '#c9cbcd', size: 0.95, markerAt: 0.95 }),
  wood_duck: () => waterfowl({ BODY: '#a3a19c', HEAD: '#5b3b2b', BREAST: '#8d8173', BILL: '#3a3936', RING: '#5b3b2b', WING: '#85837e', FLASH: '#2f5a48' }),
  quoll: () => cat({ COAT: '#7a4a30', PALE: '#d9b591', DARK: '#2b1e18', spots: '#f6efe2', NOSE: '#d79a92', size: 0.68, markerAt: 0.95, longer: 0.8, thick: 1.4, solid: true }),
  wedge_tail: () => eagle({ BROWN: '#3b2d26', WING: '#2a211c', PALE: '#8a6138', crest: 0, size: 0.76 }),
  dingo: () => hound({ COAT: '#cf9150', PALE: '#f5e6cc', DARK: '#4a3222', LEG: '#e2b883', size: 1.02, markerAt: 1.15, longer: 1.25, brush: 0.8, TAIL: '#f5e6cc' }),
  emu,
  // Arctic Tundra
  arctic_hare: () => hare({ FUR: '#eeeae2', PALE: '#ffffff', PINK: '#c9b7b0', TIPS: '#2b2827', ear: 0.9, size: 0.66 }),
  caribou: () => hind({ COAT: '#7c6450', PALE: '#ebe3d5', DARK: '#2c241f', HORN: '#cdb893', mane: '#ebe3d5', bothHorned: true, horns: 'tall', size: 1.05, markerAt: 2.3, stout: 1.08 }),
  dall_sheep: () => climber({ COAT: '#f6f2ea', SHADE: '#e3ddd0', DARK: '#4a423a', HORN: '#b79a6c', horn: 'ram', beard: false }),
  lemming: () => hare({ FUR: '#9a6a3c', PALE: '#d7a86a', PINK: '#8a5c3a', ear: 0.16, size: 0.36, markerAt: 0.65 }),
  snow_goose: () => goose({ BODY: '#f8f6f0', HEAD: '#f8f6f0', BREAST: '#f8f6f0', BILL: '#e58a7c', RING: '#f8f6f0', WING: '#f1eee6', FLASH: '#26262a', PALE: '#f8f6f0' }),
  arctic_fox: () => hound({ COAT: '#f1efe9', PALE: '#ffffff', DARK: '#2f2d2d', LEG: '#ebe8e1', ear: 0.75, muzzle: 0.2, size: 0.74, markerAt: 1.05, longer: 0.85, brush: 1.2, TIPS: '#e4e0d8' }),
  snowy_owl: () => raptor({ BROWN: '#f7f6f1', WING: '#e6e4dc', PALE: '#ffffff', BEAK: '#3a3734', EYES: '#e2ad24', tufts: 0, size: 0.68 }),
  arctic_wolf: () => hound({ COAT: '#efece4', PALE: '#ffffff', DARK: '#3a3735', LEG: '#e3dfd5', TAIL: '#dcd7cb', TIPS: '#d6d1c6', size: 1.12, markerAt: 1.15, longer: 1.25, brush: 0.85 }),
  muskox: () => beast({ COAT: '#4a382c', PALE: '#a5937e', DARK: '#221a15', size: 1.3, markerAt: 1.65, stout: 1.22, leg: 0.38, neck: 0.22, up: 0, headSize: 1.05, shoulder: 0.18, horns: 'drooping', skirt: '#38291f', hump: '#a08a6e' }),
  // Desert
  desert_hare: () => hare({ FUR: '#d6b98c', PALE: '#fbf3e2', ear: 1.9, size: 0.56 }),
  dorcas: () => hind({ COAT: '#d3a066', PALE: '#fbf4e4', DARK: '#4a2f20', HORN: '#3a302a', horns: 'lyre', bothHorned: true, size: 0.8, markerAt: 1.7, SIDE: '#8c5a34' }),
  ibex: () => climber({ COAT: '#b58f63', SHADE: '#f0e3cc', DARK: '#2c241e', HORN: '#5a4a3a', horn: 2 }),
  jerboa: () => hopper({ COAT: '#d9b27a', PALE: '#fbf3e2', size: 0.36, markerAt: 0.75, ears: 1.45, feet: 1.2, tuft: '#fbf3e2', face: 0.7 }),
  marbled_duck: () => waterfowl({ BODY: '#b5a489', HEAD: '#a8977c', BREAST: '#c4b497', BILL: '#33302e', RING: '#a8977c', WING: '#9a8a70', FLASH: '#d9ccb2', EYE: '#4a3a2c' }),
  fennec: () => hound({ COAT: '#e8c68f', PALE: '#fdf6e6', DARK: '#2e241d', LEG: '#f0d9b0', TIPS: '#e8b9a0', TAIL: '#4a382a', ear: 2.3, muzzle: 0.18, size: 0.6, markerAt: 1.05, longer: 0.9, brush: 1 }),
  eagle_owl: () => raptor({ BROWN: '#c79a63', WING: '#a67c4d', PALE: '#f2e2c4', EYES: '#e08a24', tufts: 1.4 }),
  arabian_wolf: () => hound({ COAT: '#bda27c', PALE: '#ecdfc6', DARK: '#3b322a', LEG: '#cdb48e', ear: 1.3, size: 0.98, markerAt: 1.15, longer: 1.32, brush: 0.68 }),
  camel: () => beast({ COAT: '#c99a62', PALE: '#d9b384', DARK: '#6a4c30', size: 1.5, markerAt: 2.35, stout: 0.95, leg: 0.8, long: 0.9, neck: 0.66, up: 0.85, headSize: 0.8, muzzle: 1.4, hump: '#b5854f' }),
};
