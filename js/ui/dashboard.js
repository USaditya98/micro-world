import { buildReport } from '../simulation/report.js';
import { surveyWorld } from '../simulation/survey.js';
import { setIcon } from './icons.js';

const REFRESH_MS = 1000;
const REMEMBER = 'micro-world-dashboard';
const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 300, HEIGHT = 44;

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
// Only touches the page where something changed.
const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };

function recall() {
  try { return new Set(JSON.parse(localStorage.getItem(REMEMBER)) ?? ['health', 'animals']); } catch { return new Set(['health', 'animals']); }
}

// The state of the whole ecosystem in one panel. It reads the world about once a
// second while open, only for the sections that are unfolded.
export function createDashboard({ panel, log, tracks, onShowLayer, onToggle }) {
  let world = null, on = false, stale = false, drawn = 0;
  const unfolded = recall();
  const openRows = new Set();
  const sections = new Map();

  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close the dashboard (D)');
  close.addEventListener('click', () => toggle(false));
  const list = el('div', { className: 'dash-sections' });
  panel.append(el('div', { className: 'heading' }, el('h2', { textContent: 'Ecosystem' }), close), list);

  function createSection({ id, name }) {
    const headline = el('span', { className: 'dash-headline' });
    const body = el('div', { className: 'dash-rows' });
    const node = el('details', { open: unfolded.has(id) }, el('summary', {}, el('span', { textContent: name }), headline), body);
    node.addEventListener('toggle', () => {
      if (node.open === unfolded.has(id)) return;
      if (node.open) unfolded.add(id);
      else unfolded.delete(id);
      try { localStorage.setItem(REMEMBER, JSON.stringify([...unfolded])); } catch { /* Remembering is only a convenience. */ }
      draw();
    });
    list.append(node);
    return { node, headline, body, rows: new Map() };
  }

  function createRow(sectionId, row) {
    const key = `${sectionId}-${row.id}`;
    const value = el('strong');
    const bar = el('i');
    const meter = el('span', { className: 'dash-bar' }, bar);
    const button = el('button', { type: 'button', className: 'dash-row' }, el('span', { textContent: row.label }), value, meter);
    const more = el('div', { className: 'dash-more', id: `dash-${key}` });
    button.setAttribute('aria-controls', more.id);
    button.addEventListener('click', () => {
      if (openRows.has(key)) openRows.delete(key);
      else openRows.add(key);
      draw();
    });
    return { key, node: el('div', {}, button, more), button, value, meter, bar, more, shown: '' };
  }

  function drawChart(values) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(SVG, 'polyline');
    const peak = Math.max(...values) || 1;
    line.setAttribute('points', values.map((v, i) => `${((i / (values.length - 1)) * WIDTH).toFixed(1)},${(HEIGHT - 2 - (v / peak) * (HEIGHT - 6)).toFixed(1)}`).join(' '));
    svg.append(line);
    return svg;
  }

  function drawMore(view, row) {
    const open = openRows.has(view.key);
    view.button.setAttribute('aria-expanded', String(open));
    view.more.hidden = !open;
    // Rebuilt only when its contents differ, so a focused button stays put.
    const contents = open ? JSON.stringify([row.details, row.note, row.chart, row.layer]) : '';
    if (contents === view.shown) return;
    view.shown = contents;
    const focused = view.more.contains(document.activeElement);
    const parts = [];
    if (row.chart?.length > 1) parts.push(drawChart(row.chart));
    if (row.details?.length) parts.push(el('dl', {}, ...row.details.flatMap(([term, text]) => [el('dt', { textContent: term }), el('dd', { textContent: text })])));
    if (row.note) parts.push(el('p', { textContent: row.note }));
    if (row.layer) {
      const show = el('button', { type: 'button', className: 'small', textContent: 'Show on the map' });
      show.addEventListener('click', () => onShowLayer(row.layer, row.species));
      parts.push(show);
    }
    if (!parts.length) parts.push(el('p', { textContent: 'Nothing to add right now.' }));
    view.more.replaceChildren(...parts);
    if (focused) view.more.querySelector('button')?.focus();
  }

  function draw() {
    if (!on) return;
    stale = false;
    drawn = performance.now();
    for (const section of buildReport(world, surveyWorld(world, tracks), log)) {
      if (!sections.has(section.id)) sections.set(section.id, createSection(section));
      const view = sections.get(section.id);
      write(view.headline, section.headline());
      if (!unfolded.has(section.id)) continue;
      const rows = section.rows();
      for (const row of rows) {
        if (!view.rows.has(row.id)) view.rows.set(row.id, createRow(section.id, row));
        const item = view.rows.get(row.id);
        write(item.value, row.value);
        item.button.dataset.tone = row.tone ?? '';
        item.meter.hidden = row.share === undefined;
        if (row.share !== undefined) item.bar.style.width = `${Math.round(row.share * 100)}%`;
        drawMore(item, row);
      }
      // Rows come and go as levels unlock animals.
      const nodes = rows.map((row) => view.rows.get(row.id).node);
      if (nodes.length !== view.body.children.length || nodes.some((node, i) => view.body.children[i] !== node)) view.body.replaceChildren(...nodes);
    }
  }

  function toggle(next = !on) {
    if (next === on) return;
    on = next;
    panel.hidden = !on;
    draw();
    onToggle(on);
  }

  return {
    toggle,
    get on() { return on; },
    setWorld(next) {
      if (next !== world) log.start(next);
      world = next;
      draw();
    },
    // Marks the figures as out of date after an hour of simulation or an edit.
    changed() { stale = true; },
    update(now) { if (on && stale && now - drawn >= REFRESH_MS) draw(); },
  };
}
