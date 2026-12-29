// How each kind takes a person who comes near. Those that are not listed are shy: they look up
// from far off, and run. Distances are in squares, on top of those in walker.js.
// closer: how much nearer it lets people come than shy animals do.
// calm: carries on, and only looks up when someone is almost too close.
// stares: watches without moving, low to the ground, instead of only looking up.
// steady: walks away when someone comes too close. It only runs from a runner or a horn.
// warns: what it does to keep people away before it leaves, and from: from how much further off.
// giant: does not even run from a runner.
const giant = (warns) => ({ closer: 2, from: 3, warns, steady: true, giant: true });
const cat = { closer: 1, from: 2, warns: 'growl', stares: true, steady: true };
const wolf = { closer: 0, stares: true, steady: true };
const calm = (closer, more) => ({ closer, calm: true, ...more });
const each = (ids, temper) => Object.fromEntries(ids.split(' ').map((id) => [id, temper]));

const TEMPERS = {
  ...each('asian_elephant african_elephant', giant('ears')),
  ...each('gaur bison yak muskox', giant('horns')),
  sloth_bear: { closer: 1, from: 2, warns: 'huff', steady: true },
  ...each('tiger lion leopard jaguar snow_leopard', cat),
  ...each('wolf dhole jackal grey_wolf arctic_wolf arabian_wolf dingo', wolf),
  ...each('ocelot quoll', { closer: 0, stares: true }),
  king_cobra: { closer: 1, from: 2, warns: 'hood', steady: true },
  ...each('pit_viper rock_python', { closer: 2, from: 1, warns: 'hiss', calm: true, steady: true }),
  // Used to company, or trusting that nobody sees them.
  ...each('camel koala red_panda', calm(2, { steady: true })),
  giraffe: calm(1, { steady: true }),
  ...each('macaque nilgiri_langur vervet squirrel_monkey kangaroo emu monitor', calm(1)),
  ...each('duck spotbill mallard wood_duck marbled_duck muscovy egyptian_goose bar_headed_goose snow_goose', calm(1)),
  ...each('owl himalayan_owl tawny_owl snowy_owl eagle_owl', calm(1)),
  ...each('gliding_frog purple_frog torrent_toad', calm(2)),
};
const SHY = { closer: 0 };
export const temperOf = (speciesId) => TEMPERS[speciesId] ?? SHY;

// A mother warns people from this much further off while her young are this close.
export const MOTHERS = { from: 1, within: 6 };

// What a walker is told.
export const WARNINGS = {
  ears: 'spreads its ears', horns: 'lowers its horns', growl: 'growls', huff: 'huffs', hood: 'rises and spreads its hood', hiss: 'hisses',
};
