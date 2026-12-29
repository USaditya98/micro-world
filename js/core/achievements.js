import { BRINK, FOUND, GOALS, SAFE, SAFE_SHARE, STORIES, TIERS, VISITED } from '../data/achievements.js';
import { biomeOf } from '../data/biomes.js';
import { FACTS } from '../data/facts.js';
import { SPECIES } from '../data/species.js';
import { countPopulation } from '../simulation/organism.js';
import { PLACES, placeKey } from './journal.js';
import { isStory } from './story.js';

// Medals of the player, for all worlds together. counts only ever grow, earned holds the day
// each medal was won, and stories are the lives that have ended.
const COUNTS = ['walked', 'driven', 'stars', 'own', 'level', 'trouble', 'rescue'];
const THREATENED = ['VU', 'EN', 'CR'];
const finite = Number.isFinite;

const LANDS = PLACES.map((place) => ({ id: `land-${placeKey(place)}`, place }));
export const ALL = (GOALS.length + LANDS.length) * TIERS.length;
const isMedal = (key) => { const [id, tier] = key.split(':'); return TIERS.includes(tier) && (GOALS.some((goal) => goal.id === id) || LANDS.some((land) => land.id === id)); };

// Photos of the journal worth three stars.
export const shiningIn = (journal) => Object.values(journal.found).flatMap((page) => page.photos ?? []).filter((photo) => photo.stars === 3).length;

export const isRecord = (saved) => {
  try {
    return COUNTS.every((id) => saved.counts[id] === undefined || (finite(saved.counts[id]) && saved.counts[id] >= 0))
      && Object.entries(saved.earned).every(([key, at]) => typeof key === 'string' && finite(at))
      && Array.isArray(saved.stories);
  } catch {
    return false;
  }
};

const storyKey = ({ seed, id }) => `${seed}:${id}`;
// A kind with room for only a few is safe a little sooner.
export const safeAt = (speciesId) => Math.min(SAFE, Math.max(BRINK + 1, Math.ceil((SPECIES[speciesId].maxPopulation ?? SAFE) * SAFE_SHARE)));

export function createAchievements(onChange = () => {}) {
  let counts = Object.fromEntries(COUNTS.map((id) => [id, 0])), earned = {}, stories = [];
  const record = () => ({ counts, earned, stories });
  const most = (id, value) => { counts[id] = Math.max(counts[id], value); };

  function valuesOf(journal, story) {
    const animals = Object.entries(journal.found).filter(([key]) => key.startsWith('animals:'));
    const lives = [...stories, ...(story ? [story] : [])], ended = stories.filter((one) => one.ended && !['left', 'stopped'].includes(one.ended.cause));
    return {
      walk: counts.walked / 1000, drive: counts.driven / 1000, photos: counts.stars,
      rare: animals.filter(([key, page]) => page.photos?.length && THREATENED.includes(FACTS[key.slice(8)]?.status)).length,
      seasons: animals.filter(([, page]) => page.seasons?.length === 4).length,
      lands: LANDS.filter(({ place }) => foundIn(journal, place).found >= VISITED).length,
      own: counts.own, levels: counts.level, trouble: counts.trouble, rescue: counts.rescue,
      lives: ended.length, old: ended.filter((one) => one.ended.cause === 'age').length,
      family: Math.max(0, ...lives.map((one) => one.had + one.grand)),
    };
  }

  function list(journal, story) {
    const values = valuesOf(journal, story);
    const medals = (id) => TIERS.map((tier) => earned[`${id}:${tier}`] ?? null);
    return {
      goals: GOALS.map((goal) => ({ ...goal, value: values[goal.id], medals: medals(goal.id) })),
      lands: LANDS.map(({ id, place }) => { const { found, all } = foundIn(journal, place); return { id, place, value: found, all, steps: FOUND.map((share) => Math.ceil(all * share)), medals: medals(id) }; }),
    };
  }

  return {
    get counts() { return counts; },
    get stories() { return stories; },
    get won() { return Object.keys(earned).filter(isMedal).length; },
    record,
    // Whatever was done before the record could be read is added to it.
    load(saved) {
      if (!isRecord(saved)) return;
      for (const id of COUNTS) counts[id] = ['own', 'level'].includes(id) ? Math.max(counts[id], saved.counts[id] ?? 0) : counts[id] + (saved.counts[id] ?? 0);
      earned = { ...earned, ...saved.earned };
      const mine = new Set(stories.map(storyKey));
      stories = [...stories, ...saved.stories.filter((one) => isStory(one) && !mine.has(storyKey(one)))];
    },
    add(id, amount = 1) { counts[id] += amount; },
    // After every hour of the player's own world. What belongs to one world is kept in
    // world.feats, so opening an older copy of it counts from there.
    follow(world) {
      const { levels, clock } = world, feats = world.feats ??= { days: 0, most: {}, low: [], passed: 0 };
      if (levels) {
        most('level', levels.number - (levels.ready ? 0 : 1));
        const news = levels.care?.news;
        if (news?.type === 'passed' && news.day > feats.passed) { feats.passed = news.day; counts.trouble += 1; }
      }
      if (clock.hour !== 0) return;
      const living = countPopulation(world), kinds = biomeOf(world).animals;
      feats.days = kinds.every((id) => living[id] > 0) ? feats.days + 1 : 0;
      if (!levels && !world.biome) most('own', feats.days);
      // The lands of the world rise and fall by themselves, so nobody is to thank there.
      if (world.biome) return;
      for (const id of kinds) {
        const now = living[id], safe = safeAt(id);
        feats.most[id] = Math.max(feats.most[id] ?? 0, now);
        const low = feats.low.includes(id);
        if (!low && now > 0 && now <= BRINK && feats.most[id] >= safe) feats.low.push(id);
        else if (low && (now >= safe || !now)) {
          feats.low = feats.low.filter((other) => other !== id);
          if (now) counts.rescue += 1;
          else feats.most[id] = 0;
        }
      }
    },
    // The same life can end twice when an older copy of its world is opened.
    keep(story) {
      if (!story) return;
      stories = [story, ...stories.filter((one) => storyKey(one) !== storyKey(story))].slice(0, STORIES);
      onChange(record());
    },
    forget(story) {
      stories = stories.filter((one) => one !== story);
      onChange(record());
    },
    list,
    // Hands out the medals that are due. Returns the best of each goal, and how many it won.
    check(journal, story, at = Date.now()) {
      const fresh = [], { goals, lands } = list(journal, story);
      for (const goal of [...goals, ...lands]) {
        let best = null;
        goal.steps.forEach((need, i) => {
          if (goal.medals[i] !== null || goal.value < need) return;
          earned[`${goal.id}:${TIERS[i]}`] = at;
          best = { goal, tier: TIERS[i], need, medals: (best?.medals ?? 0) + 1 };
        });
        if (best) fresh.push(best);
      }
      if (fresh.length) onChange(record());
      return fresh;
    },
  };
}

function foundIn(journal, place) {
  return Object.values(journal.counts(place)).reduce((sum, one) => ({ found: sum.found + one.found, all: sum.all + one.all }), { found: 0, all: 0 });
}

const isDay = (n) => Number.isInteger(n) && n >= 0;
// Marks that a damaged save may have broken are dropped, and never keep a world from opening.
export function mendFeats(world) {
  const { feats, story } = world;
  if (feats !== undefined && !(feats && isDay(feats.days) && isDay(feats.passed) && Array.isArray(feats.low) && feats.most && Object.values(feats.most).every(isDay))) delete world.feats;
  if (story !== undefined && !(isStory(story) && story.young && story.ended === null && story.biome === (world.biome ?? null))) delete world.story;
}
