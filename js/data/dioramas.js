// The floating islands of the start screens: one for the splash, and one for each biome.
// Places are in units from the middle, and +z is towards the camera.
// peaks: [x, z, height, width]. trees: [kind, how many, size]. animals: [id, x, z, turn, size].
const HOME = {
  seed: 7, radius: 6.4, rings: 19, depth: 4.6,
  ground: { grassLow: '#8fbf4d', grassHigh: '#5f9c3c', soil: '#7a5136', topsoil: '#8a5c3b', bedrock: '#5f4130', cliff: '#8d9094', cliffDark: '#6f7378', sand: '#dcc48f', snow: '#f4f8fa' },
  peaks: [[-0.9, -2.9, 4.3, 2.7], [0.9, -3.5, 2.9, 2.1], [-2.7, -2.7, 2.2, 1.8]], snowLine: 2.7,
  river: [[0.5, -1.3], [1.1, -0.1], [0.1, 1.2], [-0.9, 2.6], [-1.3, 4.3], [-1.5, 7]], width: 0.5,
  trees: [['pine', 11, 0.5], ['oak', 5, 0.5], ['maple', 3, 0.48], ['birch', 4, 0.5]],
  animals: [['deer', 1.5, 2.3, 0.8, 0.85], ['deer', 2.9, 1.7, -0.9, 0.75], ['deer', -2.9, 1.9, 1.7, 0.8], ['rabbit', 0.7, 3.9, 0.4, 1.7], ['fox', -2.5, 3.7, 2.2, 1.3]],
};
const TILE = { radius: 3.5, rings: 12, depth: 1.5 };

export const DIORAMAS = {
  home: HOME,
  ghats: { ...TILE, seed: 3, peaks: [[-1.5, -1.9, 1.9, 2.1], [0.9, -2.3, 1.5, 1.8]], snowLine: 99, river: [[-0.3, -1], [0.3, 0.2], [-0.4, 1.4], [-0.3, 3.9]], width: 0.36, trees: [['jackfruit', 4, 0.36], ['teak', 3, 0.36], ['ironwood', 2, 0.36]], animals: [['asian_elephant', 1.5, 1.1, -0.5, 0.95]] },
  savanna: { ...TILE, seed: 5, peaks: [[2.3, -2, 0.7, 1.2]], snowLine: 99, lake: [-1.3, 1.5, 0.95], trees: [['umbrella_thorn', 3, 0.5], ['baobab', 1, 0.34]], animals: [['lion', 1.1, 1.4, -0.7, 1.35], ['giraffe', -1.7, -0.5, 0.8, 0.72]] },
  amazon: { ...TILE, seed: 8, peaks: [], snowLine: 99, river: [[1.6, -3.6], [0.9, -1.4], [1, 0.4], [0, 1.6], [-0.4, 3.9]], width: 0.52, trees: [['kapok', 3, 0.36], ['acai', 4, 0.42], ['cecropia', 3, 0.38], ['brazil_nut', 2, 0.34]], animals: [['jaguar', 1.9, 1.5, -0.8, 1.35]] },
  himalaya: { ...TILE, seed: 4, peaks: [[-0.6, -1.7, 2.9, 2.2], [1.4, -1.9, 2, 1.7], [-2.2, -1.2, 1.7, 1.4]], snowLine: 1.35, trees: [['deodar', 5, 0.32], ['blue_pine', 3, 0.32], ['tree_rhododendron', 2, 0.34]], animals: [['snow_leopard', 0.9, 1.5, -0.7, 1.35]] },
  temperate: { ...TILE, seed: 9, peaks: [[-2, -2, 0.7, 1.7]], snowLine: 99, lake: [1.1, 1.3, 0.95], trees: [['english_oak', 3, 0.36], ['beech', 3, 0.34], ['scots_pine', 4, 0.36], ['silver_birch', 2, 0.36]], animals: [['roe_deer', -0.9, 1.5, 0.7, 1.6]] },
  australia: { ...TILE, seed: 6, peaks: [[1.9, -1.9, 1.3, 1.5]], snowLine: 99, trees: [['red_gum', 2, 0.38], ['yellow_box', 2, 0.36], ['golden_wattle', 3, 0.4]], animals: [['kangaroo', 0.9, 1.2, -0.8, 1.35], ['emu', -1.3, 1.6, 0.9, 1.1]] },
  tundra: { ...TILE, seed: 2, white: 0.62, peaks: [[-1.1, -1.9, 2.5, 2], [1, -2.3, 1.7, 1.5]], snowLine: 0.7, lake: [-1.4, 1.5, 0.8], trees: [['black_spruce', 4, 0.4], ['tamarack', 2, 0.4]], animals: [['caribou', 1, 1.1, -0.7, 1.15]] },
  desert: { ...TILE, seed: 1, peaks: [[-2, -1.9, 0.9, 1.9], [0.4, -2.5, 0.7, 1.6]], snowLine: 99, dunes: true, lake: [-0.9, 1.4, 0.85], trees: [['date_palm', 4, 0.44], ['twisted_acacia', 1, 0.42]], animals: [['camel', 1.5, 0.9, -0.7, 1.05]] },
};
