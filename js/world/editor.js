import { WATER_LEVEL } from '../config.js';
import { createRng } from '../core/rng.js';
import { FISH } from '../data/fish.js';
import { SPECIES } from '../data/species.js';
import { isUnlocked, levelOf, restartGoal } from '../simulation/levels.js';
import { createFish, lakeAt, nearestWater, roomFor } from '../simulation/fish.js';
import { countPopulation, createAnimal } from '../simulation/organism.js';
import { scarcerSex } from '../simulation/reproduction.js';
import { createTree } from '../simulation/trees.js';
import { canBeAt, cellAt, inBounds, index, inside, isWet, nearestWalkable, terrainChanged } from './grid.js';
import { naturalGrass, setGround } from './ground.js';

const MAX_UNDO = 50;
const MAX_HEIGHT = 11;
const SCULPT_STEP = 0.16;
export const POND_RADIUS = 2;
const POND_HIGHEST = 2.4; // Ponds are dug on low ground only.
const POND_STEPS = 24;

// Fish and land animals are kept in separate lists.
const listFor = ({ speciesId }) => (speciesId in FISH ? 'fish' : 'organisms');

const emptyChange = () => ({ cells: new Map(), heights: new Map(), added: new Set(), removed: [] });
const isEmpty = (c) => !c.cells.size && !c.heights.size && !c.added.size && !c.removed.length;

// Cells within a round brush. Radius 0 is a single cell.
export function brushCells(world, x, y, radius) {
  const cells = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.hypot(dx, dy) <= radius + 0.3 && inside(world, x + dx, y + dy)) cells.push({ x: x + dx, y: y + dy });
    }
  }
  return cells;
}

// All God Mode edits go through here. Edits between begin and commit form one
// undo step. A change stores what things were like before it, so undoing swaps
// the stored state with the current one and yields the change that redoes it.
export function createEditor(world) {
  let undoStack = [];
  let redoStack = [];
  let change = null;

  const touchCell = (i) => {
    if (!change.cells.has(i)) change.cells.set(i, structuredClone(world.cells[i]));
    return world.cells[i];
  };

  function removeAnimal(animal, into = change) {
    world[listFor(animal)] = world[listFor(animal)].filter((o) => o !== animal);
    if (!into.added.delete(animal.id)) into.removed.push(animal);
  }

  // Moves animals off ground they can no longer stand on.
  function settleAnimals(into) {
    for (const animal of [...world.organisms]) {
      if (canBeAt(world, SPECIES[animal.speciesId], animal.x, animal.y)) continue;
      const place = nearestWalkable(world, animal);
      if (place) Object.assign(animal, place, { path: [], trail: [{ ...place }] });
      else removeAnimal(animal, into);
    }
    for (const fish of [...world.fish]) {
      if (isWet(world, cellAt(world, fish.x, fish.y))) continue;
      const place = nearestWater(world, fish);
      if (place) Object.assign(fish, place, { goal: null, trail: [{ ...place }] });
      else removeAnimal(fish, into);
    }
  }

  function groundEdited() {
    terrainChanged(world);
    settleAnimals(change);
  }

  function useRandom(action) {
    const rng = createRng(world.rngState);
    const result = action(rng);
    world.rngState = rng.state;
    return result;
  }

  function swap(stored) {
    const inverse = emptyChange();
    for (const [i, cell] of stored.cells) {
      inverse.cells.set(i, world.cells[i]);
      world.cells[i] = cell;
    }
    for (const [i, height] of stored.heights) {
      inverse.heights.set(i, world.heights[i]);
      world.heights[i] = height;
    }
    for (const animal of [...world.organisms, ...world.fish].filter((o) => stored.added.has(o.id))) removeAnimal(animal, inverse);
    for (const animal of stored.removed) {
      world[listFor(animal)].push(animal);
      inverse.added.add(animal.id);
    }
    terrainChanged(world);
    settleAnimals(inverse);
    return inverse;
  }

  const editor = {
    get canUndo() { return undoStack.length > 0; },
    get canRedo() { return redoStack.length > 0; },

    begin() { change = emptyChange(); },

    // Returns whether anything was changed since begin.
    commit() {
      const done = change;
      change = null;
      if (!done || isEmpty(done)) return false;
      undoStack = [...undoStack, done].slice(-MAX_UNDO);
      redoStack = [];
      return true;
    },

    undo() {
      if (!undoStack.length) return false;
      redoStack.push(swap(undoStack.pop()));
      return true;
    },

    redo() {
      if (!redoStack.length) return false;
      undoStack.push(swap(redoStack.pop()));
      return true;
    },

    // The operations below return null on success, or why nothing happened.
    placeAnimal(speciesId, x, y) {
      const species = SPECIES[speciesId];
      if (!isUnlocked(world, speciesId)) return `${species.plural} unlock at level ${levelOf(speciesId)}.`;
      if (!canBeAt(world, species, x, y)) return `A ${species.name.toLowerCase()} needs open land to stand on.`;
      if (countPopulation(world)[speciesId] >= species.maxPopulation) {
        return `This forest is full: ${species.maxPopulation} ${species.plural.toLowerCase()} is the most it can hold.`;
      }
      const animal = useRandom((rng) => createAnimal(world, rng, speciesId, { x, y }, {
        sex: scarcerSex(world.organisms, speciesId, rng),
        age: species.maturity,
      }));
      world.organisms.push(animal);
      change.added.add(animal.id);
      restartGoal(world, speciesId);
      return null;
    },

    placeFish(speciesId, x, y) {
      const species = FISH[speciesId];
      const lake = lakeAt(world, x, y);
      if (!lake) return `A ${species.name.toLowerCase()} needs water.`;
      const kin = world.fish.filter((fish) => fish.alive && fish.speciesId === speciesId && lakeAt(world, fish.x, fish.y) === lake);
      const most = roomFor(lake, species);
      if (!most) return `This water is too small for ${species.plural.toLowerCase()}.`;
      if (kin.length >= most) return `This water is full: ${most} ${species.plural.toLowerCase()} is the most it can hold.`;
      const fish = useRandom((rng) => createFish(world, rng, speciesId, { x, y }, species.maturity));
      world.fish.push(fish);
      change.added.add(fish.id);
      return null;
    },

    plantTree(kind, x, y) {
      const cell = cellAt(world, x, y);
      if (cell?.type !== 'soil') return 'Trees only grow on soil or grass.';
      if (cell.tree?.growth > 0 && !cell.tree.dead) return 'There is already a tree here.';
      // Planted as a sturdy young tree, a tenth of the way through its life.
      touchCell(index(world, x, y)).tree = useRandom((rng) => createTree(rng, kind, 0.1, 0.5));
      groundEdited();
      return null;
    },

    paint(ground, cells) {
      if (ground === 'flowers') {
        const meadow = cells.filter(({ x, y }) => cellAt(world, x, y).grassMax > 0);
        if (!meadow.length) return 'Flowers grow among grass. Sow some first.';
        for (const { x, y } of meadow) Object.assign(touchCell(index(world, x, y)), { flowers: 0.9, sown: true });
        return null;
      }
      const land = cells.filter(({ x, y }) => cellAt(world, x, y).type !== 'water');
      if (!land.length) return 'Raise the land above the water first.';
      for (const { x, y } of land) {
        const cell = touchCell(index(world, x, y));
        setGround(cell, ground === 'grass' ? 'soil' : ground);
        if (ground === 'grass') {
          // Sown grass needs soil good enough to keep it growing.
          cell.fertility = Math.max(cell.fertility, 0.65);
          cell.nutrients = Math.max(cell.nutrients, 0.65);
          cell.moisture = Math.max(cell.moisture, 0.55);
          cell.grassMax = Math.max(0.8, naturalGrass(cell));
          cell.grass = cell.grassMax;
        } else {
          cell.grass = 0;
          cell.grassMax = 0;
        }
      }
      groundEdited();
      return null;
    },

    // Marks what these squares are kept for (see data/zones.js), or nothing.
    zone(kind, cells) {
      const land = cells.filter(({ x, y }) => cellAt(world, x, y).type !== 'water' && cellAt(world, x, y).zone !== (kind ?? undefined));
      for (const { x, y } of land) {
        const cell = touchCell(index(world, x, y));
        if (kind) cell.zone = kind; else delete cell.zone;
      }
      return null;
    },

    // Raises (direction 1) or lowers (-1) the land. Water fills whatever ends up
    // below the water level, and drains from whatever rises above it.
    sculpt(x, y, radius, direction) {
      const corners = world.size + 1;
      const touched = new Set();
      const cx = x + 0.5, cy = y + 0.5, reach = radius + 1;
      for (let j = Math.max(0, y - radius); j <= Math.min(world.size, y + radius + 1); j++) {
        for (let i = Math.max(0, x - radius); i <= Math.min(world.size, x + radius + 1); i++) {
          const falloff = 1 - (Math.hypot(i - cx, j - cy) / (reach + 0.5)) ** 2;
          if (falloff <= 0) continue;
          const at = j * corners + i;
          const before = world.heights[at];
          const after = Math.min(MAX_HEIGHT, Math.max(0, before + direction * SCULPT_STEP * falloff));
          if (after === before) continue;
          if (!change.heights.has(at)) change.heights.set(at, before);
          world.heights[at] = after;
          for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
            // Land not joined yet shares these corners, so it has to follow.
            if (inBounds(world, i + ox, j + oy)) touched.add(index(world, i + ox, j + oy));
          }
        }
      }
      if (!touched.size) return direction > 0 ? 'The land is as high as it can go.' : 'The land is as low as it can go.';
      for (const i of touched) {
        const cell = touchCell(i);
        const at = Math.floor(i / world.size) * corners + (i % world.size);
        const around = [at, at + 1, at + corners, at + corners + 1].map((k) => world.heights[k]);
        cell.elevation = around.reduce((a, b) => a + b) / 4;
        if (cell.type === 'water' && cell.elevation < cell.river) continue;
        delete cell.river;
        if (cell.elevation < WATER_LEVEL) {
          if (cell.type !== 'water') setGround(cell, 'water');
        } else if (cell.type === 'water') {
          setGround(cell, Math.min(...around) < WATER_LEVEL ? 'sand' : 'soil');
          if (cell.type === 'soil') cell.grassMax = naturalGrass(cell);
        }
      }
      groundEdited();
      return null;
    },

    // Digs until the middle is well under water.
    digPond(x, y) {
      const r = POND_RADIUS + 1;
      if (![[-r, 0], [r, 0], [0, -r], [0, r]].every(([dx, dy]) => inside(world, x + dx, y + dy))) return 'Dig a little further from the edge of your land.';
      const cells = brushCells(world, x, y, r).map((p) => cellAt(world, p.x, p.y));
      if (cells.some((cell) => cell.type === 'water')) return 'There is water here already.';
      if (cells.some((cell) => cell.type === 'rock' || cell.elevation > POND_HIGHEST)) return 'This ground is too high or rocky. Choose lower land.';
      for (let i = 0; i < POND_STEPS && cellAt(world, x, y).elevation > WATER_LEVEL - 0.35; i++) editor.sculpt(x, y, POND_RADIUS, -1);
      return null;
    },

    removeAnimal(id) {
      const animal = world.organisms.find((o) => o.id === id) ?? world.fish.find((o) => o.id === id);
      if (!animal) return 'That animal is already gone.';
      removeAnimal(animal);
      return null;
    },

    // Clears animals, trees and rocks. Grass and the ground itself stay.
    clear(cells) {
      let found = false;
      for (const { x, y } of cells) {
        for (const animal of [...world.organisms, ...world.fish].filter((o) => o.x === x && o.y === y)) {
          removeAnimal(animal);
          found = true;
        }
        const { tree, type } = cellAt(world, x, y);
        if (!tree && type !== 'rock') continue;
        const cell = touchCell(index(world, x, y));
        cell.tree = null;
        if (type === 'rock') {
          setGround(cell, 'soil');
          cell.grassMax = naturalGrass(cell);
        }
        found = true;
      }
      if (!found) return 'There is nothing to remove here.';
      groundEdited();
      return null;
    },
  };
  return editor;
}
