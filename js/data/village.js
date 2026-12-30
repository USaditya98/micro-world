// Balancing values for Village mode: what can be built, what people need, and what things are worth.
// Sizes are in squares, times in hours, and building work in hours of one pair of hands.

export const GOODS = {
  wood: { name: 'Wood', price: 2 },
  stone: { name: 'Stone', price: 3 },
  wheat: { name: 'Wheat', price: 1 },
  bread: { name: 'Bread', price: 3, food: true },
  vegetables: { name: 'Vegetables', price: 2, food: true },
  fish: { name: 'Fish', price: 3, food: true },
  meat: { name: 'Meat', price: 4, food: true },
  cheese: { name: 'Cheese', price: 4, food: true },
  wool: { name: 'Wool', price: 5 },
};
export const FOODS = Object.keys(GOODS).filter((id) => GOODS[id].food);

// wide, deep: the ground it takes, with its front to the south. cost: goods and gold. open: people walk
// about in it, but a fence keeps animals out. jobs: how many work there. from: how far they go for
// what they need. about: what it is for, in a few words.
export const BUILDINGS = {
  cottage: { name: 'Cottage', wide: 3, deep: 3, cost: { wood: 20, stone: 10 }, work: 16, homes: 4, about: 'A home for four villagers.' },
  well: { name: 'Well', wide: 2, deep: 2, cost: { stone: 10 }, work: 8, about: 'Fresh water, so nobody has to walk to the river.' },
  market: { name: 'Market Stall', wide: 2, deep: 2, cost: { wood: 15 }, work: 6, jobs: 1, job: 'Trader', about: 'Villagers buy food here, and you trade goods for gold.' },
  lumber: { name: 'Lumber Camp', wide: 4, deep: 3, cost: { wood: 30 }, work: 12, jobs: 2, job: 'Woodcutter', from: 18, about: 'Woodcutters fell grown trees of the forest.' },
  forester: { name: "Forester's Hut", wide: 3, deep: 2, cost: { wood: 15 }, work: 8, jobs: 1, job: 'Forester', from: 12, about: 'Plants young trees where the forest was cut.' },
  quarry: { name: 'Quarry', wide: 3, deep: 3, cost: { wood: 20 }, work: 12, jobs: 2, job: 'Mason', from: 12, near: 'rock', about: 'Masons break stone from the rocks nearby.' },
  hunter: { name: "Hunter's Lodge", wide: 3, deep: 3, cost: { wood: 20 }, work: 10, jobs: 1, job: 'Hunter', from: 24, about: 'Hunts wild animals, but spares kinds that are few.' },
  fisher: { name: "Fisher's Hut", wide: 3, deep: 2, cost: { wood: 20 }, work: 10, jobs: 2, job: 'Fisher', from: 10, near: 'lake', about: 'Catches real fish, and leaves enough to breed.' },
  garden: { name: 'Vegetable Garden', wide: 4, deep: 3, cost: { wood: 10 }, work: 8, jobs: 1, job: 'Gardener', open: true, crop: 'vegetables', about: 'Vegetables from spring to autumn.' },
  wheat: { name: 'Wheat Field', wide: 6, deep: 5, cost: { wood: 15 }, work: 12, jobs: 2, job: 'Farmer', open: true, crop: 'wheat', about: 'Wheat for a mill, which bakes it into bread.' },
  windmill: { name: 'Windmill', wide: 3, deep: 3, cost: { wood: 35, stone: 20, gold: 40 }, work: 26, jobs: 1, job: 'Miller', about: 'Turns wheat into bread, faster in strong wind.' },
  watermill: { name: 'Watermill', wide: 3, deep: 3, cost: { wood: 40, stone: 25, gold: 40 }, work: 28, jobs: 1, job: 'Miller', near: 'river', about: 'Turns wheat into bread, faster in high water.' },
  sheep: { name: 'Sheep Farm', wide: 6, deep: 6, cost: { wood: 30, stone: 10, gold: 30 }, work: 20, jobs: 1, job: 'Shepherd', open: true, about: 'Cheese to eat, and wool to sell.' },
  church: { name: 'Church', wide: 4, deep: 6, cost: { wood: 40, stone: 60, gold: 120 }, work: 48, jobs: 1, job: 'Priest', about: 'A place to meet, which makes everyone happier.' },
  bridge: { name: 'Stone Bridge', wide: 2, deep: 0, cost: { stone: 25 }, work: 16, about: 'Carries people and animals over the water.' },
  // The place where the village began. It is there from the start, and cannot be built.
  hearth: { name: 'Village Fire', wide: 3, deep: 3, cost: {}, work: 1, first: true, about: 'Where the village began. Goods are kept here, and newcomers sleep by the fire.' },
};
// The pages of the Village Builder.
export const PAGES = {
  housing: { name: 'Housing', title: 'Housing & Public', list: ['cottage', 'well', 'market', 'lumber'] },
  food: { name: 'Food', title: 'Food', list: ['garden', 'fisher', 'hunter', 'wheat', 'windmill', 'watermill', 'sheep'] },
  industry: { name: 'Industry', title: 'Wood & Stone', list: ['lumber', 'forester', 'quarry'] },
  public: { name: 'Public', title: 'Public', list: ['well', 'market', 'church', 'bridge'] },
};

// What the land around the village is for. Painted like the zones of data/zones.js.
export const VILLAGE_ZONES = {
  home: { name: 'Homes', colour: '#f2b731', about: 'Villagers build cottages here by themselves.', note: 'Homes zone: villagers build their cottages here by themselves.' },
  cut: { name: 'Woodcutting', colour: '#e0763a', about: 'Woodcutters only fell trees in these areas.', note: 'Woodcutting zone: woodcutters fell trees only in zones like this.' },
  wood: { name: 'Replanting', colour: '#8ff5c0', about: 'Foresters plant young trees here.', note: 'Replanting zone: foresters plant young trees here.' },
  keep: { name: 'Protected', colour: '#4aa3e8', about: 'Nobody cuts trees or hunts here.', note: 'Protected zone: nobody cuts trees or hunts here.' },
};

export const PEOPLE = {
  // The village starts with these, and never grows beyond the most.
  first: 6, most: 60,
  // Squares in an hour, for grown-ups and children.
  walks: 4, trots: 3,
  // Days until a child works, and until it is seen outdoors.
  grown: 40, crawls: 6,
  // Awake from and until, and the hours of work.
  wakes: 5, sleeps: 21, starts: 6, ends: 18,
  // Per hour, and from where on someone goes to eat or drink. At 100 they suffer.
  hunger: 2.5, thirst: 3.5, wants: 50,
  // How many build one house together.
  builders: 3,
  // Days without a home, or without joy, until someone moves away.
  patience: 9, gloom: 4, sad: 25,
};

export const VILLAGE = {
  start: { wood: 100, stone: 50, bread: 30, vegetables: 30, gold: 150 },
  // Workers rest when there is this much of something, so that nobody fells more than is needed.
  most: 300,
  // Hours of work: felling a tree, breaking stone, a catch, a planting.
  fells: 2, breaks: 3, fishes: 3, plants: 1,
  // What one trip brings home.
  logs: 6, stones: 4,
  // How far an arrow reaches, and how often it hits.
  bow: 3, hits: 0.6,
  // Meat from an animal whose body counts as 1, and fish from a grown one.
  meat: 7, fish: 3,
  // Hunters and fishers leave this share of the most the land can hold.
  spares: 0.4, leaves: 0.4,
  // Days of warm weather until a crop is ripe, what it yields, and how much of it one hour brings in.
  crops: { vegetables: { days: 8, yields: 48 }, wheat: { days: 12, yields: 76 } },
  reaps: 5,
  // A mill grinds this much wheat in an hour of good wind or water, and each gives this much bread.
  grinds: 1.6, bakes: 1.5,
  // Hours for one cheese and one wool.
  cheese: 3, wool: 9,
  // Wood that each home burns on a cold day, and how cold that is.
  burns: 1, cold: 7,
  // How many goods one stall trades in a day. Traders sell at the price of a thing times this.
  trades: 30, dearer: 2,
  // Wells and churches serve homes this close.
  near: 22,
  // From this happiness on newcomers arrive, and children are born.
  welcoming: 55, births: 0.07,
  // The least share of the first forest that must stand for the village to grow.
  forest: 0.45,
  // Building gives back this share when it is taken down.
  returns: 0.5,
  // Trails: how much one person wears the ground on each square.
  treads: 0.075,
};

// What makes people happy. Together these make 100.
export const JOYS = { home: 26, food: 20, water: 14, variety: 12, nature: 12, market: 8, church: 8 };
export const JOY_NAMES = { home: 'A roof overhead', food: 'Enough to eat', water: 'Water nearby', variety: 'Different food', nature: 'A healthy forest', market: 'A market', church: 'A church' };

const NAMES = {
  female: 'Alma Berta Clara Dora Edith Elsa Frida Greta Hanna Hilda Ida Irma Johanna Klara Lena Lotte Mara Marta Mila Nora Olga Petra Rosa Runa Selma Tilda Ulla Vera Wanda Yrsa'.split(' '),
  male: 'Albin Arno Bruno Carl Darian Emil Erik Falk Georg Hans Hugo Ivo Jakob Jon Karl Lars Leo Magnus Nils Olaf Otto Paul Quinn Rolf Rudi Sven Theo Ulf Viktor Willem'.split(' '),
};
export const nameFor = (sex, n) => NAMES[sex][n % NAMES[sex].length];
