import { GENES, HEREDITY, OLD_FROM, TRAITS } from '../data/traits.js';

// A number from 0 to 1 that belongs to one name, and never changes.
export function ownNumber(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  // Mixed once more, or animals born one after another would be alike.
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// Two copies with this middle, as different as they can well be.
const around = (middle) => { const apart = Math.min(middle, 1 - middle) * 0.8; return [middle - apart, middle + apart]; };

// Genes of an animal without known parents come from its id, so animals in saves from
// before there were genes have them too. Only traits it has are listed.
function founderGenes(id) {
  const own = ownNumber(id);
  const genes = { size: around(own), shade: around((own * 7) % 1) };
  let roll = own;
  const found = Object.entries(TRAITS).find(([, { chance }]) => { roll -= chance; return roll < 0; });
  if (found) genes[found[1].gene] = [found[0], ''];
  genes.line = founderLine(id);
  return genes;
}

// Marks that no two unrelated animals share.
const founderLine = (id) => Array.from({ length: HEREDITY.marks }, (_, k) => [0, 1].map((side) => Math.floor(ownNumber(`${id}:${k}:${side}`) * 9973)));
const lineOf = (animal) => genesOf(animal).line ?? founderLine(animal.id);

// Share of its genes that came to an animal twice from the same ancestor: 0 for the young of strangers.
export const inbreedingOf = (animal) => lineOf(animal).filter(([a, b]) => a === b).length / HEREDITY.marks;

// How inbred the young of two animals would be on average.
export function kinship(one, other) {
  const theirs = lineOf(other);
  return lineOf(one).reduce((sum, pair, k) => sum + pair.flatMap((a) => theirs[k].map((b) => (a === b ? 0.25 : 0))).reduce((p, q) => p + q, 0), 0) / HEREDITY.marks;
}

// From 0 when all are alike to nearly 1 when every family differs.
export function diversityOf(animals) {
  if (!animals.length) return 0;
  let alike = 0;
  const lines = animals.map(lineOf);
  for (let k = 0; k < HEREDITY.marks; k++) {
    const counts = new Map();
    for (const line of lines) for (const copy of line[k]) counts.set(copy, (counts.get(copy) ?? 0) + 1);
    for (const n of counts.values()) alike += (n / (animals.length * 2)) ** 2;
  }
  return 1 - alike / HEREDITY.marks;
}

export const genesOf = (animal) => animal.genes ?? founderGenes(animal.id);
export const generationOf = (animal) => animal.generation ?? 1;

// The traits that show. Copies of two different ones cancel out.
const showing = (genes) => GENES.flatMap((gene) => {
  const kinds = [...new Set(genes[gene]?.filter(Boolean))];
  return kinds.length === 1 ? kinds : [];
});

const NEUTRAL = { extraStep: 0, alarm: 0, catching: 1, harm: 1, effort: 1, cold: 1, heat: 1, coldHunger: 1, hotThirst: 1, roams: 1 };
const known = new WeakMap();

// Everything its genes do to an animal, worked out once.
export function natureOf(animal) {
  let nature = known.get(animal);
  if (nature) return nature;
  const genes = genesOf(animal);
  const mean = ([a, b]) => (a + b) / 2;
  nature = { ...NEUTRAL, traits: showing(genes), size: mean(genes.size), shade: mean(genes.shade) };
  for (const id of nature.traits) {
    const { extraStep = 0, alarm = 0, ...rest } = TRAITS[id];
    nature.extraStep += extraStep;
    nature.alarm += alarm;
    for (const key of Object.keys(NEUTRAL)) if (key in rest) nature[key] *= rest[key];
  }
  nature.inbreeding = inbreedingOf(animal);
  nature.harm *= 1 + nature.inbreeding * HEREDITY.weaker;
  known.set(animal, nature);
  return nature;
}

// Whether both copies are the same trait, so that all of its young get one.
export const isPure = (animal, trait) => (genesOf(animal)[TRAITS[trait].gene] ?? []).every((copy) => copy === trait);

// Remembers the father until the young are born, for he may be gone by then.
export const fatherOf = (male) => ({ genes: { ...genesOf(male), line: lineOf(male) }, generation: generationOf(male) });

// Gives a newborn one copy of each gene from either parent. Chance comes from the names of
// the world and the animal, which leaves the rest of the simulation's luck alone.
export function inherit(world, baby, mother, father) {
  // Young that were on the way in older saves have an unknown father.
  const parents = [genesOf(mother), father?.genes ?? founderGenes(`father_of_${baby.id}`)];
  let draws = 0;
  const luck = () => ownNumber(`${world.seed}:${baby.id}:${draws++}`);
  const genes = {};
  for (const key of ['size', 'shade']) {
    genes[key] = parents.map((parent) => {
      const copy = parent[key][luck() < 0.5 ? 0 : 1];
      const moved = luck() < HEREDITY.drift ? copy + (luck() - 0.5) * 2 * HEREDITY.by : copy;
      return Math.round(Math.min(1, Math.max(0, moved)) * 1000) / 1000;
    });
  }
  for (const gene of GENES) {
    const copies = parents.map((parent) => {
      const copy = parent[gene]?.[luck() < 0.5 ? 0 : 1] ?? '';
      if (luck() >= HEREDITY.mutation) return copy;
      const kinds = Object.keys(TRAITS).filter((id) => TRAITS[id].gene === gene);
      return luck() < HEREDITY.becomesTrait ? kinds[Math.floor(luck() * kinds.length)] : '';
    });
    if (copies.some(Boolean)) genes[gene] = copies;
  }
  const lines = [lineOf(mother), father?.genes?.line ?? founderLine(`father_of_${baby.id}`)];
  genes.line = Array.from({ length: HEREDITY.marks }, (_, k) => lines.map((line) => line[k][luck() < 0.5 ? 0 : 1]));
  baby.genes = genes;
  baby.generation = 1 + Math.max(generationOf(mother), father?.generation ?? 1);
  if (baby.lifespan) baby.lifespan = Math.round(baby.lifespan * (1 - inbreedingOf(baby) * HEREDITY.shorter));
}

export const isValidGenes = (genes) => genes === undefined || (['size', 'shade'].every((key) => genes[key].length === 2 && genes[key].every(Number.isFinite))
  && (genes.line === undefined || (genes.line.length === HEREDITY.marks && genes.line.every((pair) => pair.length === 2 && pair.every(Number.isInteger))))
  && GENES.every((gene) => genes[gene] === undefined || (genes[gene].length === 2 && genes[gene].every((copy) => copy === '' || TRAITS[copy]?.gene === gene))));

// Swift animals take one more step in some hours.
export const stepsFor = (animal, speed) => speed + (natureOf(animal).extraStep > ownNumber(`${animal.id}${animal.age}`) ? 1 : 0);

// 0 until an animal is old, then up to 1 at the end of its life.
export const oldness = ({ age, lifespan }) => Math.min(1, Math.max(0, (age / lifespan - OLD_FROM) / (1 - OLD_FROM)));

// How far off a hunter spots an animal, next to the usual distance: pale coats vanish in
// snow, and dark ones everywhere else.
export const visibility = (world, animal) => 1 + (natureOf(animal).shade - 0.5) * HEREDITY.camouflage * (world.weather.snow > 0.3 ? -1 : 1);

// Whether it is up to breeding today, which depends on how its coat suits the air.
export function isReady(world, animal) {
  const { temperature } = world.weather, { traits } = natureOf(animal);
  const air = temperature < HEREDITY.cold ? 1 : temperature > HEREDITY.hot ? -1 : 0;
  if (!air) return true;
  const fit = traits.includes('thick') ? air : traits.includes('thin') ? -air : 0;
  return ownNumber(`${animal.id}:${world.clock.day}`) < HEREDITY.ready[fit];
}

// What the living animals of each kind are like, taken together.
export function describeKinds(world) {
  const kinds = {};
  for (const animal of world.organisms) {
    if (!animal.alive) continue;
    const kind = kinds[animal.speciesId] ??= { count: 0, generation: 0, size: 0, shade: 0, traits: {} };
    const nature = natureOf(animal);
    kind.count += 1;
    kind.generation += generationOf(animal);
    kind.size += nature.size;
    kind.shade += nature.shade;
    for (const id of nature.traits) kind.traits[id] = (kind.traits[id] ?? 0) + 1;
  }
  const short = (value) => Math.round(value * 1000) / 1000;
  for (const kind of Object.values(kinds)) {
    for (const key of ['generation', 'size', 'shade']) kind[key] = short(kind[key] / kind.count);
    for (const id of Object.keys(kind.traits)) kind.traits[id] = short(kind.traits[id] / kind.count);
  }
  return kinds;
}

// Keeps a record now and then, to compare with later.
export function recordEvolution(world) {
  world.evolution ??= [];
  const last = world.evolution.at(-1);
  if (last && world.clock.day - last.day < HEREDITY.every) return;
  const kinds = Object.fromEntries(Object.entries(describeKinds(world)).filter(([, { count }]) => count >= HEREDITY.group));
  if (!last && !Object.keys(kinds).length) return;
  world.evolution.push({ day: world.clock.day, kinds });
  if (world.evolution.length > HEREDITY.records) world.evolution.shift();
}
