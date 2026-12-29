import { cleanName, companionOf, suggestName } from '../core/story.js';
import { SPECIES } from '../data/species.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// The button on the card of an animal that begins its story: it gets a name first.
// onRead: the story of this animal is asked for. mayFollow: whether stories are kept here at all.
export function createLifeForm({ button, form, mayFollow, onBegin, onRead }) {
  let shownFor = null, now = null;
  const name = el('input', { type: 'text', maxLength: 18, autocomplete: 'off', spellcheck: false, id: 'life-name' });
  const begin = el('button', { type: 'submit', className: 'primary', textContent: 'Follow' });
  const other = el('p');
  form.append(el('label', { htmlFor: 'life-name', textContent: 'Give it a name, and its life is written down.' }), el('div', {}, name, begin), other);
  const shut = () => { form.hidden = true; shownFor = null; button.setAttribute('aria-expanded', 'false'); };

  button.addEventListener('click', () => {
    if (!now) return;
    if (now.world.story?.id === now.animal.id) { onRead(); return; }
    if (!form.hidden) { shut(); return; }
    shownFor = now.animal.id;
    name.value = suggestName(now.world, now.animal);
    form.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    const old = companionOf(now.world);
    other.textContent = old ? `You stop following ${now.world.story.name}. That story stays in your book.` : '';
    other.hidden = !old;
    name.focus();
    name.select();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { animal } = now;
    shut();
    onBegin(animal, cleanName(name.value));
  });
  form.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') { shut(); button.focus(); }
  });

  return {
    // The card shows this animal now, or none.
    update(world, animal) {
      const able = Boolean(animal?.alive) && animal.speciesId in SPECIES && mayFollow();
      now = able ? { world, animal } : null;
      button.hidden = !able;
      if (shownFor && (!able || animal.id !== shownFor)) shut();
      if (!able) return;
      const own = world.story?.id === animal.id;
      setIcon(button, own ? 'book' : 'quill', own ? `Read the story of ${world.story.name}` : 'Follow the life of this animal');
      button.classList.toggle('own', own);
    },
  };
}
