import { DAY_SECONDS, NIGHTS, USUAL_TIME } from '../data/time.js';
import { SEASONS } from '../data/climate.js';
import { SEASON_RANGE } from '../simulation/calendar.js';

// What the player chose for the length of days, nights and seasons, kept in the browser.
const KEY = 'micro-world-time';
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const seconds = (s) => (s < 60 ? `${s} seconds` : s === 60 ? '1 minute' : `${s / 60} minutes`);

function stored() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* Usual times, at worst. */ }
  const { day, night, season } = saved;
  return {
    day: DAY_SECONDS.includes(day) ? day : USUAL_TIME.day,
    night: NIGHTS.some(({ share }) => share === night) ? night : USUAL_TIME.night,
    season: Number.isInteger(season) && season >= SEASON_RANGE.least && season <= SEASON_RANGE.most ? season : USUAL_TIME.season,
  };
}

export function createTimeSettings() {
  const time = stored();
  const set = (change) => {
    Object.assign(time, change);
    try { localStorage.setItem(KEY, JSON.stringify(time)); } catch { /* Lasts until the page closes. */ }
  };

  // A slider over a few values, with the chosen one in words beside it.
  function row(label, { min, max, step = 1, read, write, words }) {
    const range = el('input', { type: 'range', min, max, step });
    range.setAttribute('aria-label', label);
    const amount = el('output');
    const refresh = () => {
      range.value = read();
      amount.textContent = words();
      range.setAttribute('aria-valuetext', amount.textContent);
    };
    const node = el('label', { className: 'time-row' }, el('span', { textContent: label }), amount, range);
    range.addEventListener('input', () => { write(Number(range.value)); node.dispatchEvent(new CustomEvent('changed', { bubbles: true })); });
    return { node, refresh };
  }

  function page() {
    const parts = SEASONS.length;
    const rows = [
      row('One day lasts', { min: 0, max: DAY_SECONDS.length - 1, read: () => DAY_SECONDS.indexOf(time.day), write: (i) => set({ day: DAY_SECONDS[i] }), words: () => seconds(time.day) }),
      row('Nights', { min: 0, max: NIGHTS.length - 1, read: () => NIGHTS.findIndex(({ share }) => share === time.night), write: (i) => set({ night: NIGHTS[i].share }), words: () => NIGHTS.find(({ share }) => share === time.night).name }),
      row('One season lasts', { min: SEASON_RANGE.least, max: SEASON_RANGE.most, read: () => time.season, write: (season) => set({ season }), words: () => `${time.season} days` }),
      row('One year lasts', { min: SEASON_RANGE.least * parts, max: SEASON_RANGE.most * parts, step: parts, read: () => time.season * parts, write: (days) => set({ season: days / parts }), words: () => `${time.season * parts} days` }),
    ];
    const usual = el('button', { type: 'button', className: 'choice', textContent: 'Use the standard times' });
    const sum = el('p');
    const refresh = () => {
      for (const { refresh: again } of rows) again();
      const year = (time.day * time.season * parts) / 60;
      sum.textContent = `At 1× speed a whole year takes about ${year < 90 ? `${Math.round(year)} minutes` : `${Number((year / 60).toFixed(1))} hours`}.`;
      usual.disabled = Object.entries(USUAL_TIME).every(([part, value]) => time[part] === value);
    };
    usual.addEventListener('click', () => { set(USUAL_TIME); refresh(); });
    const list = el('div', { className: 'time-rows' }, ...rows.map(({ node }) => node));
    list.addEventListener('changed', refresh);
    refresh();
    return [list, sum, el('p', { textContent: 'A year always has four equal seasons. Levels keep seasons of 15 days, so that every goal stays fair.' }), usual];
  }

  return { time, page };
}
