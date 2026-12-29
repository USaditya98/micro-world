// The tutorial: lessons made of small steps. Each lesson can be played on its own, in a
// practice world that is never saved.
//
// text: what to do or know. touch: the same for fingers, where it differs.
// target: what to point at. done(now, before): the step is finished, where before is how
// things were when it began. Steps without done are only read.
// needs: something that has to be so for the step to make sense, and what to say if it is not.

const turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const SELECTED = { when: (now) => now.selected, text: 'Click an animal first, to open its card.' };
const GOD = { when: (now) => now.god, text: 'Click one of the tools on the left, such as Fauna.', target: '#rail' };
const LAYERS = { when: (now) => now.blueprint, text: 'Click Maps to open Blueprint Mode again.', target: '#blueprint-button' };
const GOAL = { when: (now) => now.goal, text: 'Click Quests to open the goal card.', target: '#rail [data-tool="quests"]' };
const FLORA = { when: (now) => now.shop === 'flora' || now.picked, text: 'Click Flora to open the shop again.', target: '#rail [data-tool="flora"]' };
const FAUNA = { when: (now) => now.shop === 'fauna', text: 'Click Fauna to open the shop again.', target: '#rail [data-tool="fauna"]' };
const MENU = { when: (now) => now.menu, text: 'Click the menu button to open the menu.', target: '#more' };
const WALKING = { when: (now) => now.walking, text: 'You left the forest. Press V to walk again.', touch: 'You left the forest. Tap Walk to go back.', target: '#walk-button' };

export const LESSONS = [
  {
    id: 'look', name: 'Look around', about: 'Move the view and control time', world: 'forest',
    steps: [
      { text: 'Welcome! This is a practice forest. Try anything you like: your own world stays as it is.' },
      { text: 'Hold the left mouse button and drag to turn the view.', touch: 'Drag with one finger to turn the view.', done: (now, before) => turned(now.yaw, before.yaw) > 0.3 },
      { text: 'Scroll to zoom in and out.', touch: 'Pinch with two fingers to zoom in and out.', done: (now, before) => Math.abs(Math.log(now.far / before.far)) > 0.15 },
      { text: 'Hold the right mouse button and drag to move across the land.', touch: 'Drag with two fingers to move across the land.', done: (now, before) => Math.hypot(now.x - before.x, now.y - before.y) > 1.5 },
      { text: 'Everything here lives by itself. Click the pause button, or press Space, to stop time.', touch: 'Everything here lives by itself. Tap the pause button to stop time.', target: '#play', done: (now) => !now.running },
      { text: 'You can still look around while time stands still. Now start it again.', target: '#play', done: (now) => now.running },
      { text: 'Click the speed, and choose another one. At 1×, one hour takes a second. Slow speeds are good for watching a hunt, and fast ones for seeing seasons pass.', target: '#pace', done: (now, before) => now.speed !== before.speed },
      { text: 'The day, hour, weather and temperature are always shown here. Point at them to read the season.', target: '#now' },
    ],
  },
  {
    id: 'animals', name: 'Meet the animals', about: 'Cards, following and family traits', world: 'forest',
    steps: [
      { text: 'Click any animal. Pause or zoom in if it is hard to catch.', touch: 'Tap any animal. Pause or zoom in if it is hard to catch.', done: (now) => now.selected },
      { text: 'The card says what the animal is doing and how it feels. High health and energy are good. High hunger and thirst are not.', target: '#animal', needs: SELECTED },
      { text: 'Click the target button to follow this animal with the camera.', target: '#follow', needs: SELECTED, done: (now) => now.following },
      { text: 'Watch it for a while: animals eat, drink, sleep, look after their young and run from danger. Click the cross to let it go.', target: '#deselect', done: (now) => !now.selected },
      { text: 'Now click some open ground, a tree or a lake. A card shows how the soil, the tree or the water is doing.', done: (now) => now.ground },
      { text: 'Click the paw to see every kind that lives here, and how many there are.', target: '#animals', done: (now) => now.list },
      { text: 'Click one of them. Its graph shows how its number changes, and which traits its families pass on.', target: '#population', done: (now) => now.graph },
      { text: 'Each young animal takes after both parents. Traits that help an animal survive become more common over the generations.' },
    ],
  },
  {
    id: 'nature', name: 'How nature works', about: 'Food, seasons, and reading the land', world: 'forest',
    steps: [
      { text: 'Grass feeds rabbits, deer and goats. Foxes, owls and wolves hunt. Too few hunters, and plant eaters eat the land bare. Too many, and their prey runs out.' },
      { text: 'Nothing is wasted. Crows and mushrooms clear up what dies, and that feeds the soil for new grass and trees.' },
      { text: 'Seasons change everything. Grass grows best in the warm months. Winter brings snow, ice and hunger. Fires can start in dry times.' },
      { text: 'Eco-Health sums up how your world is doing. Click it to see why.', target: '#eco', done: (now) => now.dashboard },
      { text: 'Open a line to learn more about it.', target: '#dashboard', needs: { when: (now) => now.dashboard, text: 'Click Eco-Health to open the dashboard again.', target: '#eco' }, done: (now, before) => now.lines !== before.lines },
      { text: 'Now click Maps. Blueprint Mode colours the land by what you want to know.', target: '#blueprint-button', done: (now) => now.blueprint },
      { text: 'Choose another map, such as Water, Food or Predators.', target: '#blueprint .layers', needs: LAYERS, done: (now, before) => now.layer !== before.layer },
      { text: 'Click any place on the map to read what it is like there. Then close Blueprint Mode.', target: '#blueprint .shut', done: (now) => !now.blueprint },
    ],
  },
  {
    id: 'shape', name: 'Shape your world', about: 'Animals, trees, land and weather', world: 'forest',
    steps: [
      { text: 'In Free Play and Real World Biomes you can change anything with the tools on the left. Click Fauna for the animals.', target: '#rail [data-tool="fauna"]', done: (now) => now.tab === 'fauna' },
      { text: 'Pick an animal in the list, then click open land to add it.', target: '#god-mode', needs: GOD, done: (now, before) => now.edits > before.edits && now.tab === 'fauna' },
      { text: 'Click Flora. You can sow grass and plant trees there.', target: '#rail [data-tool="flora"]', done: (now) => now.tab === 'flora' },
      { text: 'Pick grass or a tree, then drag across the land.', target: '#god-mode', needs: GOD, done: (now, before) => now.edits > before.edits && now.tab === 'flora' },
      { text: 'Terrain raises and lowers the land. Low ground fills with water. Build digs ponds, sets rocks and clears things away.', target: '#rail' },
      { text: 'Made a mistake? This button takes back your last change.', target: '#god-mode .heading button', needs: GOD },
      { text: 'Click Weather, then choose rain or a storm.', target: '#rail [data-tool="weather"], #god-mode', done: (now) => now.wet },
      { text: 'It stays that way until you choose Natural. Close the panel to watch what happens.', target: '#god-mode .heading button:last-child', done: (now) => !now.god },
      { text: 'Free Play begins with empty land. Start with grass and trees, then plant eaters, and add hunters last. Your quest at the top right suggests what to do next.' },
      { text: 'The buttons below are the quickest way to plant a tree, dig a pond, or take a photo of your world.', target: '#dock' },
    ],
  },
  {
    id: 'walk', name: 'Walk in the forest', about: 'See your world on foot', world: 'forest',
    steps: [
      { text: 'Click Walk, or press V, to step into the forest.', touch: 'Tap Walk to step into the forest.', target: '#walk-button', done: (now) => now.walking },
      { text: 'Move the mouse to look around. If that does nothing, hold the button and drag.', touch: 'Swipe on the right side of the screen to look around.', needs: WALKING, done: (now, before) => turned(now.gaze, before.gaze) > 0.6 },
      { text: 'Walk with W A S D or the arrow keys.', touch: 'Walk with your left thumb, in the circle.', target: '.walk-stick', needs: WALKING, done: (now, before) => Math.hypot(now.atX - before.atX, now.atY - before.atY) > 1.5 },
      { text: 'Hold Shift while you walk to run. Animals hear a runner from much further away.', touch: 'Push your thumb all the way out to run. Animals hear a runner from much further away.', needs: WALKING, done: (now) => now.pace === 2 },
      { text: 'Press C to see through your own eyes, and again to see yourself from behind. The mouse wheel moves the camera closer or further away.', touch: 'Tap the button beside the cross to see through your own eyes. Tap it again to see yourself from behind.', target: '.walk-swap', needs: WALKING, done: (now, before) => now.third !== before.third },
      { text: 'Press Space to jump.', touch: 'Tap Jump.', needs: WALKING, done: (now) => now.jumping },
      { text: 'Go slowly towards an animal, and stand still when it looks up. When its name appears, press E to observe it.', touch: 'Go slowly towards an animal, and stand still when it looks up. When its name appears, tap Observe.', needs: WALKING, done: (now) => now.selected },
      { text: 'Press K to light a campfire or to pitch a tent. In the tent you can sleep until sunrise.', touch: 'Tap the tent at the top to light a campfire or to pitch a tent. In the tent you can sleep until sunrise.', needs: WALKING },
      { text: 'You swim where the water is deep. A canoe lies on the shore of every larger lake: press R beside it, and paddle with W A S D.', touch: 'You swim where the water is deep. A canoe lies on the shore of every larger lake: tap the button beside it, and paddle with your left thumb.', needs: WALKING },
      { text: 'Press Esc to return to the view from above.', touch: 'Tap the cross to return to the view from above.', target: '.walk-leave', done: (now) => !now.walking },
    ],
  },
  {
    id: 'levels', name: 'Play the Levels', about: 'Goals, Bio-Points and the shop', world: 'levels',
    steps: [
      { text: 'Levels begin with a small piece of land and ten rabbits. You keep nature in balance, and pay for what you add.' },
      { text: 'This card shows your goal. When you reach it, the next animal is unlocked.', target: '#goal', needs: GOAL },
      { text: 'These are your Bio-Points. You earn some every day, and more for each kind of animal in its healthy range.', target: '#points' },
      { text: 'Click Flora to open the shop for trees.', target: '#rail [data-tool="flora"]', done: (now) => now.shop === 'flora' },
      { text: 'Pick a tree you can afford, then click brown or green ground to plant it.', target: '#shop', needs: FLORA, done: (now, before) => now.bought > before.bought },
      { text: 'Click Fauna. Here you buy animals and see how each kind is doing.', target: '#rail [data-tool="fauna"]', done: (now) => now.shop === 'fauna' },
      { text: 'Click Food chain to see who eats whom before you buy a new animal.', target: '#shop .chain-button', needs: FAUNA, done: (now) => now.chain },
      { text: 'Watch the healthy range of every animal. Too few may die out. Too many fall ill, so bring in a hunter or move some away.', target: '#shop', needs: FAUNA },
      { text: 'From level 2, storms, dry spells and cold are announced three days ahead. Do what the card asks in time. If animals die because you were not ready, you lose a heart.', target: '#goal .hearts', needs: GOAL },
      { text: 'Lose all three hearts and the goal starts again, with half your points. If a kind dies out, you can research it and bring it back.' },
      { text: 'When a goal is reached, glowing areas appear around your land. Buy one to grow, up to ten times.' },
    ],
  },
  {
    id: 'keep', name: 'Sound, saves and settings', about: 'Make the game yours', world: 'forest',
    steps: [
      { text: 'Click the menu button.', target: '#more', done: (now) => now.menu },
      { text: 'Click here to turn the music on or off.', target: '#music', needs: MENU, done: (now, before) => now.music !== before.music },
      { text: 'This one does the same for wind, rain and birds.', target: '#sound', needs: MENU, done: (now, before) => now.nature !== before.nature },
      { text: 'Your world saves by itself while you play. This button also keeps named copies that you can open later. It rests during the tutorial.', target: '#saves-button', needs: MENU },
      { text: 'The house takes you to the start screen. There you can begin a new world, or see every species up close in Explore Animals.', target: '#home', needs: MENU },
      { text: 'Settings on the start screen has the volume, the length of days, nights and seasons, and helpful tips.' },
      { text: 'That is all you need. Levels gives you goals, Free Play an empty land, and Real World Biomes eight real places. Have fun!' },
    ],
  },
];
