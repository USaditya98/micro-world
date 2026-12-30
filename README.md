# MICRO WORLD

A low-poly 3D ecosystem sandbox that runs in the browser.

**Status:** living ecosystem. A river falls from snowy mountains through a valley to the lakes and open grassland. Rabbits, deer and mountain goats graze, squirrels gather nuts and ducks live on the water. Foxes, owls and wolves hunt them, through changing weather and seasons. Minnows, carp and perch live in the lakes and streams. Trees sprout, grow, age and die. Animals dig burrows and dens, nest in trees and raise their young. It works on computers, tablets and phones.

## Start screens

The game opens on an island floating in the sky. Any key, click or tap goes on to the menu, over a living forest. Real World Biomes opens a map of eight islands: picking one shows its card, with climate, difficulty and number of species, and nothing starts until its button is pressed. Difficulty says how harsh the climate is. `js/rendering/diorama.js` builds the islands from the trees and animals of the game itself, as `js/data/dioramas.js` describes them. "Less movement" in the settings keeps the camera, weather and menus calmer. `RELEASE` in `js/config.js` and the number in `service-worker.js` go up together.

## Village

A way to play of its own. Six people settle by a fire between forest and water, and you build their village: cottages, a well, a market stall, a lumber camp, gardens, fishers, hunters, fields, mills, a sheep farm, a church and bridges.

- **Village** opens the Village Builder. Choose a building and click the land: a yellow grid shows the ground it takes, **R** turns it, and the label at the mouse says why when it cannot stand there. Villagers then build it. Hold **Shift** to place several.
- **Zoning** marks where cottages may be added by the villagers themselves, where trees are felled or planted, and which woods are protected.
- **Resources** lists the goods. A Market Stall with a trader sells and buys them for gold.
- **Villagers** shows what makes people happy, who works where, and everyone by name. Click someone on the land to see what they are doing.
- **Quests** give gold, and the next one is always at the bottom of the screen. **Diorama** clears the screen for a picture.

Everything comes from the same living forest as in the other modes: woodcutters fell real trees, hunters and fishers take real animals and leave enough to breed, animals keep away from people, and feet wear paths into the grass. Homes, food, water, different food, a healthy forest, a market and a church make people happy. Happy villages with free beds grow, and people without a home or food move away. Gardens and fields rest in winter.

## Real World Biomes

The Western Ghats is the fullest of them, with 31 animals, four fish and 15 trees. Rainforest, semi-evergreen woods, deciduous woods and riverbanks each have trees of their own, which fruit at different times of the year. Monkeys and squirrels live in the treetops, hornbills and barbets come for the fruit, frogs and thrushes pick insects, and snakes and a monitor lizard hunt among them.

A way to play next to Levels and Free Play. Pick one of eight real places and its own ecosystem loads into the same simulation: Western Ghats, African Savanna, Amazon Rainforest, Himalayan Forest, Temperate Forest, Australian Woodland, Arctic Tundra and Desert. `js/data/biomes.js` describes the land, soil, climate and seasons of each, and `js/data/natives.js` its animals, fish and trees. Every native names the forest species that it lives like, and lists only what is different. Food chains follow from that. Plants and animals feel the temperature compared with what they are used to, so a hot day in the desert is an ordinary one for a camel.

## Play

**Play online:** https://usaditya98.github.io/micro-world/

Every push to `main` updates that page. To run it on your own computer, you need Node.js 20 or later.

```
npm start
```

Then open http://localhost:5173. There is no build step, and `npm install` is not needed to play.

- The **start screen** continues your world, starts a new one and holds the volume settings. Start screen in the menu returns to it
- **Levels** start on a 20 by 20 map with only rabbits, and you manage it. Every kind of animal has a healthy range: too many fall ill, and too few hold up the goal. Droughts, storms and bitter cold are announced three days ahead and need watering, trees or hay by then. Losing three hearts restarts the goal. Bio-Points come in every day, more for each kind within its range, and the shop sells animals, tree species, land care and more land, opening level by level. A kind that dies out must be researched before it can come back. Ten expansions add 8 squares each, up to 100 by 100.
- **Wildfires** can start in hot, dry weather, mostly in summer droughts. They spread slowly through dry grass and trees, stop at water, rock and rain, and leave ash that makes the soil richer and the grass grow back faster. Watering puts them out
- **Crows**, vultures or ravens gather on dead animals, and hungry foxes and wolves eat them too, mostly in winter
- **Every animal is a little different** in size, shade and character. Antlers grow with age, and old animals turn grey
- **Young take after both parents.** Each has two copies of every gene and passes on one, and now and then something new appears. Traits that help spread over the generations: thick coats in the cold, thin ones in the heat, swift and shy animals where hunters are common. Click a species in the Animals list to see how it is changing
- **Free Play** starts as empty land with grass and water. Everything else is brought in with the tools on the left.
- **The screen** keeps the land free. The top shows the day, time, temperature, speed, Eco-Health, number of animals and, in Levels, Bio-Points. The tools on the left (Build, Fauna, Flora, Terrain, Weather, Quests) open one panel at a time, and fold away with the arrow. The buttons below are the quickest way to inspect, plant, dig a pond, bring in animals, open the maps, walk or take a photo
- **Quests** suggest what to do next in Free Play and Real World Biomes, such as bringing back a species that is nearly gone. They give no reward, and closing the card hides it until there is a new one. In Levels the same card shows the goal
- **Photo Mode** (**P**) clears the screen and saves a picture of your world
- **Drag** to rotate, **right-drag** or two fingers to move, **scroll** or pinch to zoom. On a phone, one finger uses the tool in hand and two turn and zoom the view
- **Graphics** in the settings sets the quality: Auto, Low, Medium or High, or each part by itself, such as shadows, water reflections and a limit on frames.
- **Explore Animals** on the start screen shows every species up close in 3D, standing, walking, running, flying, eating or resting. Search the list by name or place, compare animals on a six-sided diagram, read about their habitat, hear their calls (made by the game, not recorded) and see a few of them on a piece of the place where they live
- **Tutorial**, on the start screen, teaches the whole game in seven short lessons. They take place in a practice world, so your own is not changed
- **Settings, Time** sets how long a day lasts (12 seconds to 10 minutes), how quickly nights pass, and how long seasons and years last (10 to 25 days a season). Levels keep seasons of 15 days
- **Walk in the forest** (Walk, or V) to explore the same living world as a hiker, seen from behind or through their eyes: W A S D or arrows to walk, mouse to look, Shift to run, Space to jump, X or Z to crouch, E to observe an animal, T to light or put out the lantern (it is lit by itself when it gets dark), F to photograph it, B for binoculars, L to listen, M for a map, J for the field journal, R to sit down on a bench, K to make a camp, C to switch the camera, the wheel to move it closer or further away, Esc to leave. H shows all keys. Each kind takes you in its own way: deer look up and run, elephants spread their ears, big cats stare and growl, and ducks or camels carry on until you are almost too close. They forget you when you stand still. On phones the left thumb walks and the right one looks around
- **On the water** you wade as far as your chest and swim where it is deeper: slowly and quietly, or faster and with splashes while you hold Shift. A canoe lies on the shore of up to three larger lakes, marked on the compass and the map. R beside it gets in, W A S D paddles, and R again steps ashore, or into the water in the middle of the lake. It stays where you leave it until the walk ends, and freezes in with the lake
- **A camp** (**K**) is a campfire, a tent or both, on any dry, open and fairly even ground. A fire near a bench uses the ring of stones there; elsewhere a log is rolled up to it. It lights up the night, never spreads, and hard rain puts it out. R at the door of the tent lets you sleep until sunrise. Neither changes the forest, and both are gone when the walk ends
- **Safari** (**G**) is a drive through the same forest in an open jeep. You are at the wheel: W is gas, S brakes and backs up, A and D steer, Space is the hand brake and Q the horn. On phones the left thumb drives. The jeep leaves the road wherever the ground allows it, but not through deep water, up cliffs or through trees, and it never runs over an animal. T hands the wheel to a driver who follows the road: 1, 2 and 3 pause, drive slowly or cruise, and R stops for a photo. C changes between the seat, behind the jeep and a free look around it. Everything else works as on foot
- **Click** an animal to see how it is doing, or click the paw in the top bar for a list of every species and their graphs
- **Click** a tree to see its health, size, light, water and soil. **Click** open ground or a home to see the soil and who lives there, or water to see its oxygen, cleanliness, temperature and fish
- **Eco-Health** is the average health of the whole land. Click it (**D**) to open the **dashboard**: vegetation, forest, water, animals, health, environment and activity. Click a figure for details, or to show it on the map
- **Maps** (**B**) opens **Blueprint Mode**: 17 heatmaps over the forest. Click an area to inspect it. It changes nothing, and time keeps running or stays paused as you had it
- **In Free Play and Real World Biomes** the tools change anything at no cost: place animals, fish, grass and seven kinds of tree, paint the ground, raise or lower land, dig ponds, remove things, and hold the weather, from drizzle to storm. Right-drag rotates while editing, **Ctrl+Z** and **Ctrl+Y** undo and redo, and **Esc** finishes. In Levels they are the shop
- **Space** plays and pauses. The menu at the top right mutes the music, or nature sounds: wind, rain, thunder, birds and crickets
- Save or open a world in the menu (**Ctrl+S**) keeps named copies of a world, which you can open or delete later
- The world saves on pause, every 30 seconds while running, and when the page is hidden. No time passes while it is closed or while the start screen is open.

## Test

```
npm test
```

## How it fits together

| Folder | Purpose |
|---|---|
| `js/world` | Seeded world generation, grid, pathfinding, save validation |
| `js/simulation` | One tick = one simulated hour. No graphics code. |
| `js/data` | Balancing values for land, species, fish, trees, nests, climate, rain, soil, water, levels and Bio-Points, and the heatmap colours |
| `js/ui` | Menus, cards, graphs, the dashboard and Blueprint Mode |
| `js/audio` | Music, weather, birds and crickets, all made in code |
| `js/rendering` | Three.js scene, built entirely from code-made models |
| `js/storage` | IndexedDB saves: automatic ones alternating between two slots, and named copies |
| `vendor/three` | Bundled Three.js, so the game works offline |

## Balance

The numbers live in `js/data/species.js`, `js/data/climate.js`, `js/data/soil.js` and `js/data/levels.js`. A year is 60 days, 15 per season. Small changes can wipe out a species weeks later, so test over at least 180 simulated days (three years) and many seeds, including seeds you did not tune on. `tests/survival.test.js` is a quick guard, not a full check.

If every survivor of a species is the same sex, a mate may wander in from the edge of the map. The last three or fewer of a species may also be joined by another. A species that dies out completely stays gone.

Saves are versioned. When the saved data changes shape, raise `SAVE_VERSION` and add a step to `js/world/migrate.js`.

Anything that edits the world should go through `js/world/editor.js`, which keeps undo, pathfinding and animals consistent.

When you add a file the game loads, also add it to `FILES` in `service-worker.js`.

## Land

A new world gets a mountain range on one side and grassland across from it. A river starts at a high spring and takes the easiest way down to a lake, cutting its valley and dropping over waterfalls where the ground is steep. Shallow fords let animals cross. Peaks above the snow line stay white, and the line moves with the seasons. The numbers are in `js/data/land.js`, and `js/world/mountains.js` shapes the land.

Each square has one ground type, but `js/rendering/terrain.js` blends them so that the squares do not show.

Worlds saved before version 12 keep their land and their animals. Add the newer animals to them with **Edit world**.

## Nutrient cycle

Grass uses up nutrients as it grows. They return as droppings, bodies, withered grass, fallen leaves and dead wood, which decomposers (mushrooms) break down fastest where it is warm and damp. Worn out soil grows grass slowly, so overgrazing leads to hunger later. The numbers are in `js/data/soil.js`.

## Water and fish

Rain raises lakes and streams, and drought lowers them until parts of the bed dry out and can be walked on. Warm, dirty, low or crowded water holds less oxygen, and wind, rain and running water add some. Waterweed feeds minnows and carp, perch hunt minnows, and dead fish feed the weed. The numbers are in `js/data/water.js` and `js/data/fish.js`.

Streams are made with new worlds. Older saves keep their land as it was and only gain fish.

The surface is one shader in `js/rendering/water.js`. Reflections are drawn into a small picture every few frames, and less often on a slow computer.

## Rain

Rain has a strength from drizzle to downpour, and a storm is the hardest. Harder rain brings less light, more wind and more water. It soaks into the ground, runs downhill and gathers as puddles in the low spots, which dry up over about half a day. In heavy rain and storms animals take cover and birds stay in their trees. The numbers are in `js/data/rain.js`, and `js/simulation/runoff.js` moves the water.

Drops, splashes and snow are single meshes whose shaders work out where every drop is, in `js/rendering/precipitation.js`. Wet surfaces and puddles are in `js/rendering/wet.js`.

## Groundwater and erosion

Part of the rain sinks below the reach of grass. This groundwater creeps downhill, feeds the lakes and rivers for weeks after the rain, and keeps old trees with deep roots alive in a drought. Where much of it gathers above a slope, springs rise and run down as small streams. They dry up when the groundwater sinks.

Roots, grass and fallen leaves hold the soil. On bare slopes, heavy rain washes it away: the ground gets poorer and paler, the river turns brown, and the soil settles again on flat ground further down. Rivers also wear away the outside of their bends. All this is slow, so a healthy forest loses almost nothing, and cleared land slowly recovers once plants grow back. Blueprint Mode has a map for each, **Groundwater** and **Soil Depth**.

The rules are in `js/simulation/ground.js` and the numbers in `js/data/ground.js`.

## Animal trails

Where animals walk the same way often, their feet wear a trail: first the grass gets thin, then the earth lies bare. Heavy animals wear the ground sooner than light ones, and birds not at all. Of two ways that are equally long an animal takes the trodden one, so a few lucky first steps turn into a trail to the water. No seed takes root on it, and on a slope the rain can wash its bare soil away. Half of a trail is grown over four days after the last feet have passed.

Trails show from above and on the walk, where they are firm ground to follow. Click one to see who uses it most, or open the map **Animal Trails** in Blueprint Mode. The rules are in `js/simulation/trails.js`, the numbers in `js/data/trails.js`, and `js/rendering/worn.js` draws them.

## Zones

In Free Play and Real World Biomes, **Build** has three zones to paint over the land. Each goes on by itself until you clear it:

- **Woodland**: every morning young trees of the kinds that suit the place are planted, until the wood is thick
- **Meadow**: young trees are taken out, no seed takes root, and wildflowers spread
- **Rest area**: herds stay away, unless they are starving, so that worn grass and soil recover

The colours of the zones only show while one is being painted. The rules are in `js/simulation/zones.js` and the numbers in `js/data/zones.js`.

## The shape of the land

New worlds have rounded hills and lakes, and their trees stand in groves with open meadows between them. Worlds that were saved earlier keep the land they have.

## Sky, ice and snow

Clouds drift with the wind. Cirrus is the first sign of a change, cumulus heaps up on fine afternoons, stratus covers grey skies, and cumulonimbus towers before storms and heavy rain. They gather some hours before the rain, which cannot fall without them. Thick cloud takes light from plants, and keeps days cooler and nights milder. The sun and moon stand on the side the light comes from, and the moon goes through its phases once each season. Nights are dark: the moon and the stars are the only light, so a full moon shows far more than a new one, and on foot a lantern, a campfire or the headlights of the jeep make the difference. Tilt the view down to see them.

In lasting frost still water freezes, while streams stay open. Thick ice carries animals. They then drink more slowly through holes in it, or eat snow. Fish live on below with less oxygen. The numbers are in `js/data/water.js`. Animals leave footprints in snow, which fade or are buried by fresh snow.

## Forest

Storms tear off branches, which grow back over the following weeks, and can blow over trees that are old or weak. Now and then lightning kills a tall tree, more often in a large forest than among a few trees. No two trees look quite the same: saplings have few limbs, old trees are stout and thinner on top.

Oaks and maples want rich soil, willows and alders wet ground, birches light, and pines and larches stand on the heights. Larches turn gold and maples red in autumn. A tree starts as a seed and becomes a sapling, a young, a mature and then an old tree. Trees compete with each other and with grass. Drought, shade, poor soil and disease weaken them, and dead ones rot back into the soil. The numbers are in `js/data/trees.js`. Each tree is worked out once a day, spread over the hours.

## Air: humidity, fog and dew

`js/simulation/atmosphere.js` works out how damp the air is each hour from the season, temperature, rain, wind and water. Fog, mist over water, dew and frost follow from that, so fog gathers on clear, still nights and lifts as the morning warms. It only reads the rest of the world and uses no random numbers, so animals, plants and weather are the same with or without it. The numbers are in `js/data/atmosphere.js`, and `js/rendering/air.js` draws it, together with the shafts of sunlight between the trees. The dashboard shows humidity under Environment.

## Small details

These are drawn only, and the simulation does not know about them:

- `js/rendering/contact.js` shades the ground under trees, beside stones and in hollows, and keeps the map of grass that animals press down
- `js/rendering/tracks.js` leaves footprints in snow, mud and wet sand
- `js/rendering/particles.js` draws pollen, dust, smoke from struck trees and splashes
- `js/rendering/songbirds.js` lets small birds fly from branch to branch
- Fish jump, leaves land on the water and drift with the wind and the current, and one gust moves trees, grass and waves
- `js/rendering/herd.js` eases animals along their route, tilts them with the slope and blends their poses, so that they never snap from one into another
- `js/core/boat.js` finds the shores where canoes lie and moves the one that is paddled, and `js/core/camp.js` finds the ground for a fire or a tent. `js/rendering/canoe.js` and `js/rendering/camp.js` draw them. They belong to the walk, not to the world
- `js/rendering/skin.js` joins the parts of an animal into one smooth skin that bends over its bones, in three grades: far away, nearby and right in front of someone. Skins are made a little at a time while the game runs. `coats.js` paints fur, feathers, scales, hide and wet skin on them, with layers of standing hair for the nearest, `legs.js` bends each knee so that the feet stay on the ground, and `bodies.js` puts it together for the world, Explore Animals and the pictures

Most of them are left out for people who ask their device for less motion.

## Homes and families

Rabbits share burrows, foxes and wolves dig dens and owls nest in trees. Animals in a burrow or den are out of sight and safe. Mothers feed their young, which stay at the nest at first and then follow her. Foxes, wolves and owls drive rivals off their territory, and deer and goats keep to a herd. Goats climb rock that stops other animals. A squirrel beside a tree and a duck on the water are out of reach of hunters on foot. Bitter cold and great heat harm animals without shelter. The numbers are in `js/data/nests.js`.

Hunters on foot creep up on their prey and rush the last stretch, and tall grass hides them for longer. Packs go after the same animal and share a large catch. Prey warns others of its kind, lightning and falling trees startle animals nearby, and mothers stand up to hunters that are not much heavier than they are. The oldest female leads a herd. The numbers are in `js/data/instincts.js`. Animals avoid breeding with close relatives, because inbred young are weaker and live shorter lives.

`js/data/tempers.js` says how each kind takes a person who comes near, and `js/simulation/walker.js` applies it. The shy ones look up and run. Elephants, gaurs and bison warn from up to 20 metres away, let people come closer than others do, and walk off without running. Big cats stare, then growl, then leave, and run only from someone who runs. Calm kinds only look up when someone is almost too close. Mothers warn from further off, and the young always run. A warning shows in the body (spread ears, a raised trunk, lowered horns, a raised hood), is heard, and tells the walker what to do. Nobody is hurt. Large animals cannot be walked through, and walk around someone who stands in their way.

## Flowers and insects

`js/simulation/insects.js` runs wildflowers and insects, and `js/data/insects.js` holds their numbers. Each square has its share of flowers, which grow in drifts where there is light and water, and open by season. Insects are counted as a share of what each patch of 5 by 5 squares could feed: bees, butterflies, and beetles, ants and others. Visits by bees and butterflies let flowers spread and decide how much fruit and seed many trees set. Oaks, pines and other trees that use the wind do not depend on them. Frogs, bears and birds eat from the insects of a patch, so it can run low. The bees and butterflies on screen follow these numbers and never change them. Nothing here uses the world's random numbers, so the same seed still gives the same world.

## Achievements and life stories

The menu and the start screen open one window with three pages. **Goals** are long-term aims, each with a bronze, a silver and a gold medal: walking and driving far, good photos, threatened animals, keeping a land of your own alive, completing levels, being ready for trouble, saving a kind that is almost gone, and following whole lives. **Species found** shows how much of each land is in the field journal. **Life stories** is a book about animals that were followed.

To follow a life, click an animal and then the feather on its card, and give it a name. From then on its story is written down: growing up, a home, a mate, young and grandchildren, escapes, catches, winters and the end. One animal is followed at a time in each world, and its story moves to the book when it dies.

`js/data/achievements.js` lists the goals. `js/core/achievements.js` counts and hands out medals, which belong to the player and are shared by all worlds. `js/core/story.js` compares the world before and after each hour to write the story, so the simulation never knows that anybody is followed. What belongs to one world, such as days in a row, is kept in `world.feats` and `world.story`. The practice world of the tutorial does not count.

## Field journal

On a walk, E notes whatever is in the middle of the view and F photographs it. Each first find fills a page in the field journal (J), with its scientific name, size and facts from nature. `js/core/journal.js` keeps the pages, which are shared by all worlds and stored beside the saves. The wildflowers and insects of each place are in `js/data/meadow.js`, and the facts about trees in `js/data/tree-facts.js`.

## On foot and by jeep

What a walker can tell about a place comes from `js/core/field.js`: the name of the place, the footing, the wind and how loud it is. Sounds add up in decibels, as in nature. Animals with a good nose notice someone sooner when the wind blows from them to the animal, and someone who crouches gets closer. Fresh tracks glow, and show who made them and where they went. Every step sounds like the ground it falls on, such as dry leaves, snow, sand, stone or a puddle, where it leaves rings. After dark the hiker carries a lantern, trees drop their blossom in spring, and fireflies (`js/rendering/fireflies.js`) come out on warm, dry nights, each land in its own season. Animals that meet on one square step apart (`js/core/apart.js`). Around someone on foot the land is drawn in finer detail: leaves and bark, undergrowth, fur, reeds, stones and the ground itself, in `js/rendering/undergrowth.js`, `close-up.js`, `near-far.js` and others. The shaders for that are made ready while a curtain is in front (`prepare.js`).

`js/core/safari.js` lays a road through each land. It looks for sights, such as a waterhole, an overlook, deep forest, open grass or a place where a herd crosses, joins them with a way that is not too steep and has room between the trees, and fords shallow rivers. Its driver slows down for animals, stops for those that are not in the journal yet, waits for whoever stands on the road, and after a while goes around them or sounds the horn. Animals keep out of the way of the jeep. `js/core/drive.js` is the jeep in the hands of the player: how it gathers speed, steers, and what stops it. `js/ui/ride.js` hands the wheel over and moves the camera, and `js/rendering/jeep.js` draws the jeep.

## More weather

Besides sun, cloud, rain, storm and drought there are fog, strong wind, hail, snow, blizzards and heatwaves. All of them can be chosen in the Weather tools. In the home forest wind, hail, fog and heatwaves also come by themselves. The top bar shows how fast the wind blows.

## Analysis

`js/simulation/survey.js` works out the heatmaps and `js/simulation/report.js` the dashboard. Both only read the world. `js/simulation/log.js` adds up births, deaths, meals and growth over the last day. It starts empty when a world is opened and is not saved. The simulation has one air temperature, so the temperature map estimates local differences from height, shade, bare ground and water.

## Running smoothly

Nothing that takes long may happen in a single picture:

- `hourOf` in `js/simulation/engine.js` is a generator. `js/core/clockwork.js` works out the coming hour in slices of a few milliseconds before it is needed, and `tick` runs the same steps in one go. Nothing else may change the world in between, so every click or key first settles the hour.
- `js/storage/pieces.js` writes the automatic save piece by piece.
- After each hour, `choresOf` in `js/rendering/renderer.js` repaints the land and plants over several pictures.
- Shaders are made ready behind the start screen (`js/rendering/prepare.js`). A light must never be added, removed or hidden during play, because that rebuilds every shader. Set its intensity to 0 instead.

## Not built yet

Animal illness, moving and cloning animals, editing an animal's stats, and exporting or importing worlds as files.
