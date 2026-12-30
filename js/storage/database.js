import { migrate } from '../world/migrate.js';
import { mendFeats } from '../core/achievements.js';
import { isValidWorld } from '../world/validate.js';
import { joined, piecesOf } from './pieces.js';

const DB_NAME = 'micro-world';
const STORE = 'saves';
const SLOTS = ['slot-a', 'slot-b'];
// Named copies share the store. Each has a small record for the list and a large
// one for the world, so listing them stays quick.
const INFO = 'info-';
const COPY = 'copy-';

let opening = null;
let revision = 0;
let queue = Promise.resolve();

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

function openSave(record) {
  try {
    const world = migrate(record.world ?? joined(record.pieces));
    if (!isValidWorld(world)) return null;
    mendFeats(world);
    return world;
  } catch (error) {
    console.error('Skipping an unreadable save', error);
    return null;
  }
}

const finished = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Runs changes in one transaction, so either all of them are stored or none.
async function write(change) {
  const db = await open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    change(tx.objectStore(STORE));
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

// Returns the newest automatic save that passes validation, or null when there is none.
export async function loadWorld() {
  const db = await open();
  const store = db.transaction(STORE).objectStore(STORE);
  const records = (await Promise.all(SLOTS.map((slot) => finished(store.get(slot))))).filter(Boolean);
  revision = Math.max(0, ...records.map((r) => r.revision || 0));
  records.sort((a, b) => b.revision - a.revision);
  for (const record of records) {
    const world = openSave(record);
    if (world) return world;
  }
  return null;
}

// Saves alternate between two slots, so a bad write never destroys the only copy.
function store(pieces) {
  const put = async () => {
    const next = revision + 1;
    await write((saves) => saves.put({ revision: next, savedAt: Date.now(), pieces }, SLOTS[next % 2]));
    revision = next;
  };
  const result = queue.then(put);
  queue = result.catch(() => {});
  return result;
}
export const saveWorld = (world) => store([...piecesOf(world)]);

// The same in slices. work does so many milliseconds of it, and tells whether all is written down.
// Until then nothing may change the world. saved is kept once it is stored.
export function saveSlowly(world) {
  const steps = piecesOf(world), pieces = [];
  let keep, fail, over = false;
  const saved = new Promise((resolve, reject) => { keep = resolve; fail = reject; });
  return {
    saved,
    work(ms) {
      const until = performance.now() + ms;
      while (!over) {
        const { done, value } = steps.next();
        if (done) { over = true; store(pieces).then(keep, fail); } else pieces.push(value);
        if (performance.now() >= until) break;
      }
      return over;
    },
  };
}

// The field journal is one record, shared by all worlds.
const JOURNAL = 'journal';
export async function loadJournal() {
  const db = await open();
  return finished(db.transaction(STORE).objectStore(STORE).get(JOURNAL));
}
export const saveJournal = (pages) => write((saves) => saves.put(pages, JOURNAL));

// So are the achievements.
const ACHIEVEMENTS = 'achievements';
export async function loadAchievements() {
  const db = await open();
  return finished(db.transaction(STORE).objectStore(STORE).get(ACHIEVEMENTS));
}
export const saveAchievements = (record) => write((saves) => saves.put(structuredClone(record), ACHIEVEMENTS));

// Named copies, newest first.
export async function listCopies() {
  const db = await open();
  const range = IDBKeyRange.bound(INFO, `${INFO}\uffff`);
  const copies = await finished(db.transaction(STORE).objectStore(STORE).getAll(range));
  return copies.sort((a, b) => b.savedAt - a.savedAt);
}

export async function saveCopy(info, world) {
  const id = crypto.randomUUID();
  await write((saves) => {
    saves.put({ ...info, id, savedAt: Date.now() }, INFO + id);
    saves.put({ world }, COPY + id);
  });
}

// Returns null when the copy is missing or damaged.
export async function loadCopy(id) {
  const db = await open();
  const record = await finished(db.transaction(STORE).objectStore(STORE).get(COPY + id));
  return record ? openSave(record) : null;
}

export const deleteCopy = (id) => write((saves) => {
  saves.delete(INFO + id);
  saves.delete(COPY + id);
});
