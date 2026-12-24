const clamp01 = (v) => Math.min(1, Math.max(0, v));

// fertility is what the soil is like by nature, and nutrients what it holds now.
// How much grass a patch of soil can carry. Poor soil stays bare; grass is a
// plant on soil, not a terrain type.
export function naturalGrass({ fertility, moisture }) {
  return fertility > 0.5 ? clamp01(0.35 + fertility * moisture) : 0;
}

// Turns a cell into another kind of ground, clearing whatever cannot stay on it.
export function setGround(cell, type) {
  if (type === 'water' && cell.type !== 'water') cell.algae = 0.1;
  cell.type = type;
  if (type === 'soil') return;
  cell.tree = null;
  cell.grass = 0;
  cell.grassMax = 0;
  cell.litter = 0;
  cell.fungi = 0;
}
