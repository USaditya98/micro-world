import { biomeOf } from '../data/biomes.js';
import { FOREST } from '../data/trees.js';
import { TENDING } from '../data/zones.js';
import { isLand } from '../world/grid.js';
import { isTrail } from './trails.js';
import { conditionsFor, createTree, isAlive, leavesPath } from './trees.js';

// Takes some of a list, each as likely as the others.
function some(list, count, rng) {
  const left = [...list], taken = [];
  while (taken.length < count && left.length) taken.push(left.splice(rng.int(0, left.length - 1), 1)[0]);
  return taken;
}

// The kind of tree that grows best here, or one that grows nearly as well.
export function treeFor(world, x, y, rng) {
  const kinds = biomeOf(world).trees.map((kind) => [kind, conditionsFor(world, x, y, kind).score]).filter(([, score]) => score >= FOREST.seedNeeds);
  if (!kinds.length) return null;
  const best = Math.max(...kinds.map(([, score]) => score)), good = kinds.filter(([, score]) => score > best * 0.85);
  return good[rng.int(0, good.length - 1)][0];
}

// Every morning the painted zones are looked after (cell.zone, see data/zones.js). A world without
// any is left alone, and leaves nothing to chance.
export function tendZones(world, rng, report = () => {}) {
  // In a village, people do this work.
  if (world.clock.hour !== TENDING.hour || world.village) return;
  const zones = { wood: [], meadow: [] };
  world.cells.forEach((cell, i) => { if (zones[cell.zone] && isLand(world, i)) zones[cell.zone].push(i); });
  const { cells, size } = world, at = (i) => [i % size, Math.floor(i / size)];

  const wood = zones.wood.filter((i) => cells[i].type === 'soil'), standing = wood.filter((i) => isAlive(cells[i].tree)).length;
  const wanted = Math.min(Math.ceil(wood.length / TENDING.squares), Math.floor(wood.length * TENDING.dense) - standing);
  if (wanted > 0) {
    const free = wood.filter((i) => !cells[i].tree && !isTrail(world, i) && leavesPath(world, ...at(i)));
    for (const i of some(free, wanted, rng)) {
      const kind = treeFor(world, ...at(i), rng);
      if (!kind) continue;
      cells[i].tree = createTree(rng, kind, 0.02, TENDING.growth);
      report(`planted:${kind}`);
    }
  }

  const meadow = zones.meadow;
  const young = meadow.filter((i) => isAlive(cells[i].tree) && cells[i].tree.growth < TENDING.clears);
  for (const i of some(young, Math.ceil(meadow.length / TENDING.mows), rng)) {
    if (cells[i].tree.growth >= FOREST.blocks) world.forestChanged = true;
    cells[i].litter += cells[i].tree.growth * FOREST.wood;
    cells[i].tree = null;
  }
  const bare = meadow.filter((i) => cells[i].grass > 0.25 && !cells[i].tree && !((cells[i].flowers ?? 0) >= TENDING.flowers));
  for (const i of some(bare, Math.ceil(meadow.length / TENDING.sows), rng)) Object.assign(cells[i], { flowers: TENDING.flowers, sown: true });
}
