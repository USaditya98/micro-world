import { cellAt, inside, isRiver, isWet } from '../world/grid.js';
import { METRES } from '../core/field.js';
import { drawIcon, setIcon } from './icons.js';

const DOTS = 720, STEP = 0.5;
const GROUND = { sand: [226, 208, 160], rock: [178, 176, 166], soil: [214, 206, 170], water: [206, 200, 170] };
const mixed = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A walker's paper map, with a line for every two metres of height. The land is only drawn
// again when it is opened, and what moves on top of it many times a second.
// lake(): how high the water of the lakes stands.
export function createTopoMap({ height, lake }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: DOTS, height: DOTS });
  const land = Object.assign(document.createElement('canvas'), { width: DOTS, height: DOTS });
  const close = Object.assign(document.createElement('button'), { type: 'button' });
  setIcon(close, 'close', 'Close the map (M)');
  const title = document.createElement('b'), scale = document.createElement('span');
  const head = document.createElement('div'), root = document.createElement('div');
  head.append(title, close);
  const legend = document.createElement('p');
  for (const [icon, name] of [['bench', 'Rest spot'], ['canoe', 'Canoe'], ['paw', 'Animal seen'], ['follow', 'You']]) { const one = document.createElement('span'); one.append(drawIcon(icon), name); legend.append(one); }
  legend.append(scale);
  root.className = 'wh-map';
  root.hidden = true;
  root.append(head, canvas, legend);
  close.addEventListener('click', () => { root.hidden = true; });
  let view = null;

  function drawLand(world) {
    // Just large enough for all the land there is.
    const { size } = world, reach = { left: size, top: size, right: 0, bottom: 0 }, level = lake();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (inside(world, x, y)) { reach.left = Math.min(reach.left, x); reach.top = Math.min(reach.top, y); reach.right = Math.max(reach.right, x + 1); reach.bottom = Math.max(reach.bottom, y + 1); }
    const wide = Math.max(reach.right - reach.left, reach.bottom - reach.top), left = (reach.left + reach.right - wide) / 2, top = (reach.top + reach.bottom - wide) / 2;
    view = { left, top, by: DOTS / wide };
    const pen = land.getContext('2d'), picture = pen.createImageData(DOTS, DOTS), { data } = picture;
    const heights = new Float32Array(DOTS * DOTS).fill(NaN), edge = world.size - 0.001;
    for (let j = 0; j < DOTS; j++) for (let i = 0; i < DOTS; i++) {
      const wx = left + i / view.by, wy = top + j / view.by;
      if (wx < 0 || wy < 0 || wx > edge || wy > edge || !inside(world, Math.floor(wx), Math.floor(wy))) continue;
      heights[j * DOTS + i] = height(world, wx, wy);
    }
    for (let j = 1; j < DOTS; j++) for (let i = 1; i < DOTS; i++) {
      const at = j * DOTS + i, h = heights[at];
      if (Number.isNaN(h)) continue;
      const cell = cellAt(world, Math.floor(left + i / view.by), Math.floor(top + j / view.by)), wet = isRiver(cell) ? isWet(world, cell) || cell.type === 'water' : h < level;
      let colour = GROUND[cell.type] ?? GROUND.soil;
      if (cell.type === 'soil') colour = mixed(colour, [176, 196, 130], Math.min(1, cell.grass * 1.2));
      const west = heights[at - 1], north = heights[at - DOTS];
      // Darker where it is deeper.
      if (wet) colour = isRiver(cell) ? [140, 186, 206] : mixed([158, 200, 214], [84, 138, 172], Math.min(1, (level - h) / 1.6));
      else if (!Number.isNaN(west) && !Number.isNaN(north)) {
        // Light from the north-west, and a darker line at every fifth step.
        colour = colour.map((v) => v * Math.max(0.72, Math.min(1.16, 1 + ((h - west) + (h - north)) * -2.2)));
        const step = Math.floor(h / STEP), other = Math.min(Math.floor(west / STEP), Math.floor(north / STEP)), most = Math.max(step, Math.floor(west / STEP), Math.floor(north / STEP));
        if (most !== Math.min(step, other)) colour = mixed(colour, [126, 88, 52], most % 5 ? 0.42 : 0.85);
      }
      data.set([...colour, 255], at * 4);
    }
    pen.putImageData(picture, 0, 0);
    world.cells.forEach((cell, i) => {
      if (!cell.tree || cell.tree.dead || cell.tree.growth < 0.25) return;
      const cx = i % world.size, cy = Math.floor(i / world.size);
      if (!inside(world, cx, cy)) return;
      pen.beginPath();
      pen.arc((cx + 0.5 - left) * view.by, (cy + 0.5 - top) * view.by, view.by * (0.22 + 0.3 * cell.tree.growth), 0, 7);
      pen.fillStyle = 'rgb(58 112 62 / 0.5)';
      pen.fill();
    });
    scale.textContent = `Lines every ${STEP * METRES} m`;
  }

  return {
    root,
    get on() { return !root.hidden; },
    toggle(world, on = root.hidden) {
      root.hidden = !on;
      if (on) drawLand(world);
    },
    // marks: { x, y, icon, className }, as the compass has them. path: where they have been.
    // road: the way of the jeep.
    update({ x, y, yaw }, marks, path, name, road = null) {
      if (root.hidden) return;
      if (title.textContent !== name) title.textContent = name;
      const pen = canvas.getContext('2d'), on = (px, py) => [(px - view.left) * view.by, (py - view.top) * view.by];
      pen.fillStyle = '#e9e0c6';
      pen.fillRect(0, 0, DOTS, DOTS);
      pen.drawImage(land, 0, 0);
      if (road) {
        for (const [wide, colour] of [[9, '#7d6038'], [5, '#f3e3b8']]) {
          pen.beginPath();
          road.forEach((spot, i) => (i ? pen.lineTo(...on(spot.x, spot.y)) : pen.moveTo(...on(spot.x, spot.y))));
          pen.closePath();
          Object.assign(pen, { lineWidth: wide, strokeStyle: colour, lineJoin: 'round' });
          pen.stroke();
        }
      }
      pen.setLineDash([7, 6]);
      pen.lineWidth = 3;
      pen.strokeStyle = 'rgb(150 52 34 / 0.75)';
      pen.beginPath();
      path.forEach((spot, i) => (i ? pen.lineTo(...on(spot.x, spot.y)) : pen.moveTo(...on(spot.x, spot.y))));
      pen.stroke();
      pen.setLineDash([]);
      for (const mark of marks) {
        const colour = { seen: '#b4581c', rest: '#2f6b3a', canoe: '#24698c', camp: '#b3321f', call: '#5a3fa0', sight: '#8a5a12' }[mark.className];
        if (!colour) continue;
        pen.beginPath();
        pen.arc(...on(mark.x, mark.y), 9, 0, 7);
        pen.fillStyle = colour;
        pen.fill();
        pen.lineWidth = 3;
        pen.strokeStyle = '#fff8e6';
        pen.stroke();
        if (!mark.name) continue;
        const [tx, ty] = on(mark.x, mark.y), side = tx > DOTS * 0.7 ? -1 : 1;
        Object.assign(pen, { font: '600 22px sans-serif', textAlign: side < 0 ? 'right' : 'left', lineWidth: 5, strokeStyle: 'rgb(244 236 212 / 0.9)', fillStyle: '#4a3216' });
        pen.strokeText(mark.name, tx + side * 15, ty + 8);
        pen.fillText(mark.name, tx + side * 15, ty + 8);
      }
      const [mx, my] = on(x, y);
      pen.save();
      pen.translate(mx, my);
      pen.rotate(yaw);
      pen.beginPath();
      pen.moveTo(0, -20); pen.lineTo(13, 14); pen.lineTo(0, 6); pen.lineTo(-13, 14); pen.closePath();
      pen.fillStyle = '#c8321e';
      pen.fill();
      pen.stroke();
      pen.restore();
      // North is up.
      pen.fillStyle = '#4a3a26';
      pen.font = '700 26px sans-serif';
      pen.textAlign = 'center';
      pen.fillText('N', DOTS - 34, 62);
      pen.beginPath();
      pen.moveTo(DOTS - 34, 12); pen.lineTo(DOTS - 24, 36); pen.lineTo(DOTS - 44, 36); pen.closePath();
      pen.fill();
    },
  };
}
