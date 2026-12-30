// Turns a world into text piece by piece, because all of it at once would hold up the picture.
// Joined together the pieces are one JSON text.
const MANY = { cells: 300, organisms: 40, fish: 80, history: 200, heights: 2000 };

export function* piecesOf(world) {
  let mark = '{';
  for (const [key, value] of Object.entries(world)) {
    if (value === undefined || typeof value === 'function') continue;
    const name = `${mark}${JSON.stringify(key)}:`, size = Array.isArray(value) ? MANY[key] : 0;
    mark = ',';
    if (!size || !value.length) { yield name + JSON.stringify(value); continue; }
    for (let i = 0; i < value.length; i += size) yield (i ? ',' : `${name}[`) + JSON.stringify(value.slice(i, i + size)).slice(1, -1) + (i + size >= value.length ? ']' : '');
  }
  yield mark === '{' ? '{}' : '}';
}

export const joined = (pieces) => JSON.parse(pieces.join(''));
