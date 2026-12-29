// Bodies leave each other room, as much as they need: how quickly they step aside, how slowly
// they come back, how far they go at most, and how far they look around.
export const ROOM = { quick: 3.2, back: 0.5, most: 1.3, sees: 2.4 };
const ROW = 4096;

// How far a body reaches from its middle, in the direction dx, dy.
export function reach({ heading, half }, dx, dy) {
  const s = Math.sin(heading), c = Math.cos(heading), along = (dx * s + dy * c) / half.long, across = (dx * c - dy * s) / half.wide;
  return 1 / Math.sqrt(along * along + across * across);
}

// Those that stand in each other step apart. bodies: { x, y, heading, phase, half: { long, wide },
// aside }. How far each has stepped aside is kept in aside, or null for one with room enough.
// fits: whether a body can stand as far aside as that.
export function stepApart(bodies, dt, fits = () => true) {
  const squares = new Map();
  for (const body of bodies) {
    const key = Math.floor(body.x / ROOM.sees) * ROW + Math.floor(body.y / ROOM.sees), others = squares.get(key);
    if (others) others.push(body); else squares.set(key, [body]);
  }
  const back = Math.exp(-dt * ROOM.back), quick = 1 - Math.exp(-dt * ROOM.quick);
  for (const [key, list] of squares) for (const body of list) {
    let px = 0, py = 0;
    for (let row = -ROW; row <= ROW; row += ROW) for (let k = -1; k <= 1; k++) for (const other of squares.get(key + row + k) ?? []) {
      if (other === body) continue;
      let dx = body.x - other.x, dy = body.y - other.y;
      const far = Math.hypot(dx, dy);
      if (far > ROOM.sees) continue;
      // On the very same spot, each goes its own way.
      if (far < 0.01) { dx = Math.cos(body.phase); dy = Math.sin(body.phase); } else { dx /= far; dy /= far; }
      const short = reach(body, dx, dy) + reach(other, dx, dy) - far;
      if (short <= 0) continue;
      // The bigger one moves less.
      const share = other.half.long / (other.half.long + body.half.long);
      px += dx * short * share;
      py += dy * short * share;
    }
    if (!px && !py && !body.aside) continue;
    const was = body.aside ?? { x: 0, y: 0 }, next = { x: was.x * back + px * quick, y: was.y * back + py * quick }, much = Math.hypot(next.x, next.y);
    if (much < 0.004 && !px && !py) { body.aside = null; continue; }
    if (much > ROOM.most) { next.x *= ROOM.most / much; next.y *= ROOM.most / much; }
    body.aside = Math.hypot(next.x, next.y) > Math.hypot(was.x, was.y) && !fits(body, next) ? was : next;
  }
}
