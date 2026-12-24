import { migrate } from '../world/migrate.js';
import { isValidWorld } from '../world/validate.js';

const DB_NAME = 'micro-world';
const STORE = 'saves';
const SLOTS = ['slot-a', 'slot-b'];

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
    const world = migrate(record.world);
    return isValidWorld(world) ? world : null;
  } catch (error) {
    console.error('Skipping an unreadable save', error);
    return null;
  }
}

// Returns the newest save that passes validation, or null when there is none.
export async function loadWorld() {
  const db = await open();
  const records = await new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  revision = Math.max(0, ...records.map((r) => r.revision || 0));
  records.sort((a, b) => b.revision - a.revision);
  for (const record of records) {
    const world = openSave(record);
    if (world) return world;
  }
  return null;
}

// Saves alternate between two slots, so a bad write never destroys the only copy.
export function saveWorld(world) {
  const snapshot = structuredClone(world);
  const write = async () => {
    const db = await open();
    const next = revision + 1;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put({ revision: next, savedAt: Date.now(), world: snapshot }, SLOTS[next % 2]);
      tx.oncomplete = resolve;
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
    revision = next;
  };
  const result = queue.then(write);
  queue = result.catch(() => {});
  return result;
}
