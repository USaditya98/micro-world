import { drawIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const STAYS = 6500, GAP = 350;

// A medal: a disc of bronze, silver or gold with a picture in it. Without a tier it is empty.
export function drawMedal(icon, tier) {
  const node = el('span', { className: `medal ${tier ?? 'none'}` }, drawIcon(icon));
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// Short news at the top of the screen: a medal, or something in the life of the animal that is
// followed. One at a time, and a click opens what it is about.
// held: whether it has to wait, as nobody would see it.
export function createToast({ root, held }) {
  let queue = [], current = null, timer = 0;

  function next() {
    clearTimeout(timer);
    if (queue.length && held()) { current = null; timer = setTimeout(next, 1000); return; }
    current = queue.shift() ?? null;
    root.hidden = !current;
    if (!current) return;
    const { picture, title, text, open } = current;
    const face = [picture, el('span', {}, el('strong', { textContent: title }), el('span', { textContent: text }))];
    const body = el('button', { type: 'button', title: 'Open' }, ...face);
    body.addEventListener('click', () => { hide(); open(); });
    root.replaceChildren(body);
    // Starts the entrance again.
    root.style.animation = 'none';
    void root.offsetWidth;
    root.style.animation = '';
    timer = setTimeout(hide, STAYS);
  }
  function hide() {
    clearTimeout(timer);
    root.hidden = true;
    timer = setTimeout(next, GAP);
  }

  return {
    // kind: news of the same kind takes the place of older news that is still waiting or shown.
    show(news) {
      queue = queue.filter((one) => !news.kind || one.kind !== news.kind);
      if (current && news.kind && current.kind === news.kind) { queue.unshift(news); next(); return; }
      queue.push(news);
      if (!current) next();
    },
  };
}
