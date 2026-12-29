import { drawIcon } from './icons.js';

const WIDE = 64; // degrees to each side
const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const turnTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
// The name of a direction, from an angle that is 0 in the north and grows eastwards.
const NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const directionOf = (angle) => NAMES[((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8];

// A slim strip that turns with the walker. Marks: { id, icon, x, y, name, className }.
export function createCompass() {
  const strip = document.createElement('div');
  const root = Object.assign(document.createElement('div'), { className: 'compass' });
  root.setAttribute('aria-hidden', 'true');
  root.append(strip, document.createElement('b'));
  const place = (node, turn, share = 1) => {
    const at = (turn * 180) / Math.PI / WIDE;
    node.hidden = Math.abs(at) > 1;
    if (node.hidden) return;
    node.style.left = `${50 + at * 50}%`;
    node.style.opacity = String(Math.min(1, (1 - Math.abs(at)) * 4) * share);
  };
  const points = Array.from({ length: 24 }, (_, i) => {
    const node = document.createElement(i % 3 ? 'i' : 'span');
    if (i % 3 === 0) { node.textContent = POINTS[i / 3]; if (i % 6 === 0) node.className = 'main'; }
    strip.append(node);
    return [node, (i / 24) * Math.PI * 2];
  });
  const shown = new Map();
  return {
    root,
    update({ x, y, yaw }, marks) {
      for (const [node, angle] of points) place(node, turnTo(yaw, angle));
      for (const [id, node] of shown) if (!marks.some((mark) => mark.id === id)) { node.remove(); shown.delete(id); }
      for (const mark of marks) {
        let node = shown.get(mark.id);
        if (!node) {
          node = drawIcon(mark.icon);
          node.classList.add('at', ...(mark.className ? [mark.className] : []));
          strip.append(node);
          shown.set(mark.id, node);
        }
        place(node, turnTo(yaw, Math.atan2(mark.x - x, y - mark.y)), Math.max(0.55, 1 - Math.hypot(mark.x - x, mark.y - y) / 60));
      }
    },
  };
}
