import { CHOICES, graphics } from '../core/graphics.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const QUALITY = {
  auto: ['Auto', 'Starts at the finest, and draws fewer dots if your device cannot keep up.'],
  low: ['Low', 'For older computers and phones.'],
  medium: ['Medium', 'A balance of looks and speed.'],
  high: ['High', 'Everything as fine as it gets, whatever your device.'],
};
const PARTS = {
  shadows: 'Shadows', detail: 'Trees and animals', distance: 'View on a walk', reflections: 'Water reflections',
  effects: 'Rain, mist and leaves', sharpness: 'Sharpness', frames: 'Frame limit',
};

// The page with the graphics settings: a quality for everything, and each part by itself.
export function graphicsPage() {
  const buttons = Object.entries(QUALITY).map(([id, [label]]) => {
    const node = el('button', { type: 'button', textContent: label });
    node.addEventListener('click', () => { graphics.choose(id); refresh(); });
    return [id, node];
  });
  const about = el('p');
  const rows = Object.entries(PARTS).map(([part, label]) => {
    const range = el('input', { type: 'range', min: 0, max: CHOICES[part].length - 1, step: 1 }), amount = el('output');
    range.setAttribute('aria-label', label);
    range.addEventListener('input', () => { graphics.set(part, Number(range.value)); refresh(); });
    return { part, range, amount, node: el('label', { className: 'time-row' }, el('span', { textContent: label }), amount, range) };
  });
  function refresh() {
    for (const [id, node] of buttons) node.setAttribute('aria-pressed', String(graphics.quality === id));
    about.textContent = QUALITY[graphics.quality]?.[1] ?? 'Your own mix.';
    for (const { part, range, amount } of rows) {
      range.value = graphics.values[part];
      amount.textContent = CHOICES[part][graphics.values[part]];
      range.setAttribute('aria-valuetext', amount.textContent);
    }
  }
  refresh();
  const choice = el('div', { className: 'qualities' }, ...buttons.map(([, node]) => node));
  choice.setAttribute('role', 'group');
  choice.setAttribute('aria-label', 'Quality');
  const list = el('details', { className: 'parts' }, el('summary', { textContent: 'Choose each part yourself' }), el('div', { className: 'time-rows' }, ...rows.map(({ node }) => node)));
  list.open = graphics.quality === 'custom';
  return [choice, about, list];
}
