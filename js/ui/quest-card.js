import { questFor } from '../simulation/quests.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// The next thing to do in worlds without levels. Closed, it stays away until there is
// something new to say.
export function createQuestCard({ panel, onToggle }) {
  let shown = '', on = false;
  const text = el('p');
  text.setAttribute('role', 'status');
  const count = el('span', { className: 'quest-count' });
  const fill = el('i');
  const close = el('button', { type: 'button' });
  setIcon(close, 'close', 'Close quest');
  close.addEventListener('click', () => toggle(false));
  panel.append(el('div', { className: 'heading' }, el('h2', { textContent: 'Quest' }), close), text, el('div', { className: 'quest-foot' }, el('div', { className: 'meter' }, fill), count));

  function toggle(next = !on) {
    on = next;
    panel.hidden = !on;
    onToggle();
  }

  return {
    toggle,
    get on() { return on; },
    update(world, health) {
      // Levels and villages have quests of their own.
      if (world.levels || world.village) {
        shown = '';
        if (on) toggle(false);
        return;
      }
      const { id, text: words, now, need } = questFor(world, health);
      if (text.textContent !== words) text.textContent = words;
      if (count.textContent !== `${now}/${need}`) count.textContent = `${now}/${need}`;
      fill.style.width = `${(now / need) * 100}%`;
      const key = `${world.seed}:${id}`;
      if (key === shown) return;
      shown = key;
      toggle(true);
    },
  };
}
