export const index = (world, x, y) => y * world.size + x;
export const inside = (world, x, y) => x >= 0 && y >= 0 && x < world.size && y < world.size;
export const cellAt = (world, x, y) => (inside(world, x, y) ? world.cells[index(world, x, y)] : null);

export function isWalkable(world, x, y) {
  const cell = cellAt(world, x, y);
  return !!cell && cell.type !== 'water' && cell.type !== 'rock' && !cell.tree;
}

const ORTHOGONAL = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIAGONAL = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

export function walkableNeighbours(world, x, y) {
  const out = [];
  for (const [dx, dy] of ORTHOGONAL) {
    if (isWalkable(world, x + dx, y + dy)) out.push({ x: x + dx, y: y + dy });
  }
  for (const [dx, dy] of DIAGONAL) {
    // No squeezing diagonally between two blocked cells.
    if (isWalkable(world, x + dx, y + dy) && isWalkable(world, x + dx, y) && isWalkable(world, x, y + dy)) {
      out.push({ x: x + dx, y: y + dy });
    }
  }
  return out;
}

// Breadth-first search to the nearest cell accepted by isGoal. Returns the steps
// to take (empty when already there), or null when nothing is reachable.
export function findPath(world, start, isGoal, maxDistance = Infinity) {
  const from = new Map([[index(world, start.x, start.y), null]]);
  let frontier = [{ x: start.x, y: start.y }];
  for (let distance = 0; frontier.length && distance <= maxDistance; distance++) {
    const next = [];
    for (const node of frontier) {
      if (isGoal(node.x, node.y)) {
        const path = [];
        for (let at = node; from.get(index(world, at.x, at.y)); at = from.get(index(world, at.x, at.y))) path.push(at);
        return path.reverse();
      }
      for (const n of walkableNeighbours(world, node.x, node.y)) {
        const key = index(world, n.x, n.y);
        if (from.has(key)) continue;
        from.set(key, node);
        next.push(n);
      }
    }
    frontier = next;
  }
  return null;
}
