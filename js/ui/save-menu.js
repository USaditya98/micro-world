import { BIOMES, biomeOf } from '../data/biomes.js';
import { countPopulation } from '../simulation/organism.js';
import { deleteCopy, listCopies, loadCopy, saveCopy } from '../storage/database.js';
import { setIcon } from './icons.js';

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (text, onClick, className = '') => {
  const node = el('button', { type: 'button', textContent: text, className });
  node.addEventListener('click', onClick);
  return node;
};

function describe({ savedAt, day, level, animals, biome, villagers }) {
  const when = new Date(savedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `${level ? `Level ${level}` : BIOMES[biome]?.name ?? (villagers === undefined ? 'Free play' : 'Village')}, day ${day}, ${villagers === undefined ? `${animals} ${animals === 1 ? 'animal' : 'animals'}` : `${villagers} villagers`}. Saved ${when}`;
}

export const describeWorld = (world) => `${world.levels ? `Level ${world.levels.number}` : world.village ? 'Village' : world.biome ? biomeOf(world).name : 'Free play'}, day ${world.clock.day}`;
export const nameFor = (world) => `${world.name}, day ${world.clock.day}`;

export function keepCopy(world, name) {
  const { levels, clock } = world;
  const animals = Object.values(countPopulation(world)).reduce((a, b) => a + b);
  return saveCopy({ name, day: clock.day, level: levels?.number ?? null, animals, ...(world.biome && { biome: world.biome }), ...(world.village && { villagers: world.village.people.length }) }, world);
}

// Named copies of worlds, separate from the automatic save. isKept tells whether
// the current world already has an up-to-date copy.
export function createSaveMenu({ dialog, getWorld, isKept, onKept, onOpenWorld, onClose }) {
  let busy = false;
  const name = el('input', { type: 'text', maxLength: 40, required: true, autocomplete: 'off' });
  name.setAttribute('aria-label', 'Name for this save');
  const form = el('form', { className: 'save-form' }, name, el('button', { className: 'primary', textContent: 'Save' }));
  const status = el('p', { className: 'save-status' });
  status.setAttribute('role', 'status');
  const list = el('ul', { className: 'saves' });
  const close = button('', () => dialog.close());
  setIcon(close, 'close', 'Close');
  const title = el('h2', { id: 'saves-title', textContent: 'Save your world' });
  dialog.append(el('div', { className: 'heading' }, title, close), form, status, list);
  dialog.addEventListener('close', onClose);

  // Runs one storage action at a time, and says so if it fails.
  async function attempt(action, problem) {
    if (busy) return false;
    busy = true;
    try {
      await action();
      return true;
    } catch (error) {
      console.error(problem, error);
      status.textContent = problem;
      return false;
    } finally {
      busy = false;
    }
  }

  async function keepCurrent(label) {
    await keepCopy(getWorld(), label);
    onKept();
  }

  const saveProblem = 'That did not save. Your browser may be out of space.';
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const label = name.value.trim();
    if (!label) return;
    if (await attempt(() => keepCurrent(label), saveProblem)) await refresh(`Saved “${label}”.`);
  });

  async function openCopy(copy, keepFirst) {
    await attempt(async () => {
      const world = await loadCopy(copy.id);
      if (!world) {
        status.textContent = `“${copy.name}” is damaged and cannot be opened. Your current world is unchanged.`;
        return;
      }
      if (keepFirst) await keepCurrent(suggestName());
      dialog.close();
      onOpenWorld(world);
    }, keepFirst ? saveProblem : 'That save could not be opened.');
  }

  async function remove(copy) {
    if (await attempt(() => deleteCopy(copy.id), 'That save could not be deleted.')) await refresh(`Deleted “${copy.name}”.`);
  }

  const suggestName = () => nameFor(getWorld());

  function row(copy) {
    const item = el('li');
    const show = () => {
      const open = button('Open', () => (isKept() ? openCopy(copy, false) : ask(
        'Opening this replaces your current world.',
        ['Save current first', () => openCopy(copy, true)],
        ['Open anyway', () => openCopy(copy, false)],
      )));
      open.setAttribute('aria-label', `Open ${copy.name}`);
      const bin = button('', () => ask('Delete this save? You can’t undo it.', ['Delete', () => remove(copy)]));
      setIcon(bin, 'bin', `Delete ${copy.name}`);
      item.replaceChildren(el('div', { className: 'save-text' }, el('strong', { textContent: copy.name }), el('span', { textContent: describe(copy) })), open, bin);
      return open;
    };
    const ask = (question, ...answers) => {
      const cancel = button('Cancel', () => show().focus());
      item.replaceChildren(el('div', { className: 'save-text' }, el('strong', { textContent: copy.name }), el('span', { textContent: question })),
        el('div', { className: 'actions' }, cancel, ...answers.map(([text, act]) => button(text, act))));
      cancel.focus();
    };
    show();
    return item;
  }

  async function refresh(message = '') {
    status.textContent = message;
    try {
      const copies = await listCopies();
      list.replaceChildren(...copies.map(row));
      if (!copies.length && !message) status.textContent = 'No saves yet. The game also saves by itself as you play.';
    } catch (error) {
      console.error('Could not list saves', error);
      status.textContent = 'Your saves could not be read.';
    }
  }

  return {
    async open() {
      if (dialog.open) return;
      name.value = suggestName();
      dialog.showModal();
      name.select();
      await refresh();
    },
  };
}
