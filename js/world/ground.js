const clamp01 = (v) => Math.min(1, Math.max(0, v));

// How much grass a patch of soil can carry. Poor soil stays bare; grass is a
// plant on soil, not a terrain type.
export function naturalGrass({ fertility, moisture }) {
  return fertility > 0.5 ? clamp01(0.35 + fertility * moisture) : 0;
}

export function createTree(rng, kind) {
  return { kind, scale: 0.75 + rng.next() * 0.55, turn: rng.next() * Math.PI * 2 };
}

// Turns a cell into another kind of ground, clearing whatever cannot stay on it.
export function setGround(cell, type) {
  cell.type = type;
  if (type === 'soil') return;
  cell.tree = null;
  cell.grass = 0;
  cell.grassMax = 0;
}
