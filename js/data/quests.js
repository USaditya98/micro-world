// The quests of Village mode, one after another. now and need count what they ask for, from what
// js/simulation/village.js knows about the village. gold: the reward.
const built = (...kinds) => ({ finished }) => finished.filter(({ kind }) => kinds.includes(kind)).length;
export const VILLAGE_QUESTS = [
  { id: 'well', text: 'Build a Well for fresh water', now: built('well'), need: 1, gold: 20 },
  { id: 'lumber', text: 'Build a Lumber Camp to get wood', now: built('lumber'), need: 1, gold: 20 },
  { id: 'food', text: 'Build two places that bring food', now: built('garden', 'fisher', 'hunter', 'wheat', 'sheep'), need: 2, gold: 30 },
  { id: 'shelter', text: 'Give 8 villagers a home', now: ({ housed }) => housed, need: 8, gold: 30 },
  { id: 'market', text: 'Build a Market Stall to trade food', now: built('market'), need: 1, gold: 40 },
  { id: 'plant', text: "Plant 10 trees with a Forester's Hut", now: ({ total }) => total.planted ?? 0, need: 10, gold: 40 },
  { id: 'grow15', text: 'Grow to 15 villagers', now: ({ people }) => people.length, need: 15, gold: 60 },
  { id: 'stone', text: 'Bring in 30 stone from a Quarry', now: ({ total }) => total.stone ?? 0, need: 30, gold: 40 },
  { id: 'bread', text: 'Bake 20 bread from your own wheat', now: ({ total }) => Math.floor(total.bread ?? 0), need: 20, gold: 80 },
  { id: 'variety', text: 'Have 4 kinds of food in store', now: ({ variety }) => variety, need: 4, gold: 60 },
  { id: 'church', text: 'Build a Church', now: built('church'), need: 1, gold: 100 },
  { id: 'grow30', text: 'Grow to 30 villagers', now: ({ people }) => people.length, need: 30, gold: 120 },
  { id: 'gold', text: 'Save 800 gold', now: ({ goods }) => Math.floor(goods.gold), need: 800, gold: 100 },
  { id: 'happy', text: 'Raise Happiness to 85%', now: ({ happy }) => Math.round(happy), need: 85, gold: 150 },
  { id: 'grow48', text: 'Grow to 48 villagers', now: ({ people }) => people.length, need: 48, gold: 200 },
];
