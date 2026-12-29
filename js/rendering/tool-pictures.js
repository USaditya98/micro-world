import { FISH } from '../data/fish.js';
import { SPECIES } from '../data/species.js';
import { TREES } from '../data/trees.js';
import { createAnimalPictures } from './animal-pictures.js';

// Pictures of animals, fish and trees for the tools, from their own models. Each is drawn
// once, and kept for as long as the page is open.
const SIZE = 104;
const kept = new Map();
let waiting = [], busy = false;

async function work() {
  if (busy) return;
  busy = true;
  let camera = null;
  try {
    camera = createAnimalPictures(SIZE);
    while (waiting.length) {
      const id = waiting.shift();
      if (!kept.has(id)) {
        await new Promise((resolve) => { setTimeout(resolve, 8); });
        kept.set(id, (id in SPECIES ? camera.take(id) : id in FISH ? camera.takeFish(id) : id in TREES ? camera.takeTree(id) : null));
      }
    }
  } catch (error) {
    console.error('The tool pictures could not be drawn', error);
    waiting = [];
  } finally {
    camera?.dispose();
    busy = false;
  }
}

// frames: which picture goes where, as [id, element] pairs.
export async function fillPictures(frames) {
  const left = frames.filter(([, node]) => !node.firstChild);
  if (!left.length) return;
  const show = () => { for (const [id, node] of left) if (kept.get(id) && !node.firstChild) {
    const copy = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
    copy.getContext('2d').drawImage(kept.get(id), 0, 0);
    node.append(copy);
  } };
  show();
  waiting.push(...left.map(([id]) => id).filter((id) => !kept.has(id) && !waiting.includes(id)));
  if (!waiting.length) return;
  const timer = setInterval(show, 60);
  await work();
  // Another page may have begun the work, and is still at it.
  while (busy) await new Promise((resolve) => { setTimeout(resolve, 60); });
  clearInterval(timer);
  show();
}
