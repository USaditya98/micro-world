import { voiceOf } from '../data/voices.js';
import { clueFor, KINDS, nameOf, pageOf, pagesOf, PLACES, placeKey, SEASON_IDS } from '../core/journal.js';
import { meadowOf } from '../data/meadow.js';
import { drawIcon, setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const clock = (h) => `${String(h % 12 || 12).padStart(2, '0')}:00 ${h < 12 ? 'AM' : 'PM'}`;

// The pages of the field journal: a list of what lives in a place, and one page about each.
export function createJournalBook({ dialog, journal, sound }) {
  let place = PLACES[0], type = 'animals', kind = null, shown = 0;
  const close = el('button', { type: 'button', className: 'map-close' });
  setIcon(close, 'close', 'Close');
  close.addEventListener('click', () => dialog.close());
  const where = el('select');
  where.setAttribute('aria-label', 'Place');
  where.append(...PLACES.map((one) => el('option', { value: placeKey(one), textContent: one.name })));
  where.addEventListener('change', () => { place = PLACES.find((one) => placeKey(one) === where.value); kind = null; draw(); });
  const total = el('span'), fill = el('i'), whole = el('div', { className: 'journal-whole' }, total, el('div', {}, fill));
  const tabs = el('div', { className: 'journal-tabs' });
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Kinds');
  const cards = el('div', { className: 'journal-cards scroll' }), page = el('article', { className: 'journal-page scroll' });
  dialog.append(el('div', { className: 'journal-head' }, drawIcon('book'), el('h2', { id: 'journal-title', textContent: 'Field journal' }), whole, where, close), el('div', { className: 'journal-side' }, tabs, cards), page);

  const iconOf = (id) => drawIcon(KINDS.find(([one]) => one === id)[2]);
  const picture = (sight, found, className) => {
    const box = el('span', { className });
    if (found?.photos?.length) box.append(el('img', { src: (found.photos[className === 'plate' ? shown : 0] ?? found.photos[0]).src, alt: '' }));
    else {
      box.append(iconOf(sight.type));
      const { flowers, insects } = meadowOf(place.id), tint = found && (flowers[sight.kind] ?? insects[sight.kind])?.colour;
      if (tint) box.style.color = tint;
    }
    return box;
  };

  function draw() {
    where.value = placeKey(place);
    shown = 0;
    const counts = journal.counts(place), kinds = pagesOf(place)[type], photos = journal.photosOf(place);
    const sum = Object.values(counts).reduce((s, c) => ({ found: s.found + c.found, all: s.all + c.all }), { found: 0, all: 0 });
    total.textContent = `${sum.found} of ${sum.all} found`;
    fill.style.width = `${(sum.found / sum.all) * 100}%`;
    tabs.replaceChildren(...[...KINDS, ['photos', 'Photos', 'camera']].map(([id, name, icon]) => {
      const tab = el('button', { type: 'button' }, drawIcon(icon), el('span', { textContent: name }), el('small', { textContent: id === 'photos' ? String(photos.length) : `${counts[id].found}/${counts[id].all}` }));
      // How much of it is found.
      if (id !== 'photos') { const bar = el('i', { className: 'share' }, el('b')); bar.firstChild.style.width = `${(counts[id].found / counts[id].all) * 100}%`; tab.append(bar); }
      tab.setAttribute('aria-pressed', String(id === type));
      tab.addEventListener('click', () => { type = id; kind = null; draw(); });
      return tab;
    }));
    if (type === 'photos') { drawGallery(photos); return; }
    cards.classList.remove('gallery');
    kind ??= kinds.find((one) => journal.has({ type, kind: one })) ?? kinds[0];
    cards.replaceChildren(...kinds.map((one) => {
      const sight = { type, kind: one }, found = journal.get(sight);
      const card = el('button', { type: 'button', className: found ? '' : 'unknown' }, picture(sight, found, 'shot'), el('span', { textContent: nameOf(sight) }));
      if (!found) card.setAttribute('aria-label', `${nameOf(sight)}, not found yet`);
      card.setAttribute('aria-pressed', String(one === kind));
      card.addEventListener('click', () => { kind = one; draw(); if (window.innerWidth < 760) page.scrollIntoView({ block: 'nearest' }); });
      return card;
    }));
    drawPage();
  }

  const starsOf = ({ stars }) => {
    const row = el('span', { className: 'stars' }, ...[0, 1, 2].map((i) => { const star = drawIcon('star'); star.classList.toggle('on', i < stars); return star; }));
    row.setAttribute('role', 'img');
    row.setAttribute('aria-label', `${stars} of 3 stars`);
    return row;
  };
  // All photos of the place, like prints on a table. kind is the one that is open.
  function drawGallery(photos) {
    cards.classList.add('gallery');
    page.scrollTop = 0;
    if (!photos.length) {
      cards.replaceChildren(el('p', { className: 'clue', textContent: 'No photos from here yet. Point at something on a walk and press F, or tap Photo.' }));
      page.replaceChildren(el('h3', { textContent: 'What makes a good photo' }), el('p', { textContent: 'Every photo has one star. Earn more with a clear view, a close-up, rare weather, the golden hour at sunrise and sunset, a rare species, or an animal that is busy with something.' }));
      return;
    }
    const open = photos.find((one) => one.photo === kind) ?? photos[0];
    cards.replaceChildren(...photos.map((one) => {
      const card = el('button', { type: 'button' }, el('span', { className: 'print' }, el('img', { src: one.photo.src, alt: '' }), el('span', { textContent: nameOf(one.sight) }), starsOf(one.photo)));
      card.setAttribute('aria-pressed', String(one === open));
      card.addEventListener('click', () => { kind = one.photo; draw(); });
      return card;
    }));
    const { sight, photo } = open, remove = el('button', { type: 'button', className: 'small', textContent: 'Remove photo' }), read = el('button', { type: 'button', className: 'small', textContent: 'Open its page' });
    // Pressed twice, as it cannot be brought back.
    remove.addEventListener('click', () => {
      if (remove.dataset.sure) { journal.remove(sight, photo); kind = null; draw(); } else { remove.dataset.sure = 'yes'; remove.textContent = 'Press again to remove'; }
    });
    read.addEventListener('click', () => { type = sight.type; kind = sight.kind; draw(); });
    page.replaceChildren(el('span', { className: 'plate' }, el('img', { src: photo.src, alt: '' })), el('h3', { textContent: nameOf(sight) }), starsOf(photo), marksOf(photo), el('p', { className: 'first', textContent: `Day ${photo.day}, ${photo.season.toLowerCase()}${photo.sky ? `, ${photo.sky.toLowerCase()}` : ''}. ${photo.where}.` }), el('div', { className: 'page-actions' }, read, remove));
  }
  const marksOf = ({ marks }) => el('p', { className: 'marks' }, ...marks.map((mark) => el('span', { textContent: mark })));

  function drawPage() {
    const sight = { type, kind }, found = journal.get(sight);
    page.scrollTop = 0;
    if (!found) {
      page.replaceChildren(picture(sight, null, 'plate unknown'), el('h3', { textContent: nameOf(sight) }), el('p', { textContent: 'Not found yet.' }), el('p', { className: 'clue', textContent: clueFor(sight, place) }));
      return;
    }
    const { latin, about, rows } = pageOf(sight, place);
    const photo = found.photos?.[shown], title = el('div', { className: 'page-title' }, el('h3', { textContent: nameOf(sight) }));
    if (type === 'animals') {
      const { name, notes } = voiceOf(kind), play = el('button', { type: 'button', title: name });
      setIcon(play, 'sound', `Hear its call: ${name.toLowerCase()}`);
      play.addEventListener('click', () => sound.call(notes));
      title.append(play);
    }
    const strip = el('div', { className: 'strip' }, ...(found.photos?.length > 1 ? found.photos : []).map((one, i) => {
      const small = el('button', { type: 'button', title: `Photo ${i + 1}` }, el('img', { src: one.src, alt: '' }));
      small.setAttribute('aria-pressed', String(i === shown));
      small.addEventListener('click', () => { shown = i; drawPage(); });
      return small;
    }));
    const stamps = el('div', { className: 'stamps' }, ...SEASON_IDS.map((id, i) => {
      const got = found.seasons?.includes(id), name = place.seasons[i].name, stamp = el('span', { className: `${id}${got ? ' got' : ''}`, textContent: name });
      stamp.title = got ? `Seen in ${name.toLowerCase()}` : `Not seen in ${name.toLowerCase()} yet`;
      return stamp;
    }));
    page.replaceChildren(
      picture(sight, found, 'plate'), ...(photo ? [strip, el('div', { className: 'rated' }, starsOf(photo), marksOf(photo))] : []),
      title, el('p', { className: 'latin', textContent: latin }), el('p', { textContent: about }),
      el('dl', {}, ...rows.flatMap(([name, value]) => [el('dt', { textContent: name }), el('dd', { textContent: value })])),
      el('p', { className: 'first', textContent: `First seen on day ${found.day} at ${clock(found.hour)}, ${found.season.toLowerCase()}${found.sky ? `, ${found.sky.toLowerCase()}` : ''}. ${found.where}.` }),
      ...(photo ? [] : [el('p', { className: 'clue', textContent: 'Photograph it on a walk to fill this frame.' })]),
      stamps,
    );
  }

  return {
    open(biome) {
      place = PLACES.find((one) => one.id === (biome ?? null)) ?? PLACES[0];
      kind = null;
      draw();
      dialog.showModal();
    },
    get isOpen() { return dialog.open; },
  };
}
