// Wildflowers and insects of each place, as they are in nature. form is the shape of the
// flower, tall its usual height in centimetres, and blooms the seasons it is open in.
const ALL = ['spring', 'summer', 'autumn', 'winter'];
const flower = (name, latin, form, colour, tall, blooms, about) => ({ name, latin, form, colour, tall, blooms, about });
const wings = (name, latin, colour, wide, about) => ({ name, latin, colour, wide, about });
const bee = (name, latin, long, about) => ({ name, latin, long, bee: true, about });

const HOME = {
  flowers: {
    daisy: flower('Oxeye daisy', 'Leucanthemum vulgare', 'daisy', '#f7f4ec', 50, ['spring', 'summer'], 'What looks like one flower is hundreds of tiny ones, packed together in the yellow middle.'),
    dandelion: flower('Dandelion', 'Taraxacum officinale', 'daisy', '#f4c62b', 20, ['spring', 'summer', 'autumn'], 'One of the first foods of the year for bees. Each seed flies off on its own parachute.'),
    poppy: flower('Common poppy', 'Papaver rhoeas', 'cup', '#d8382c', 50, ['summer'], 'Its seeds can wait in the ground for many years until something stirs the soil.'),
    harebell: flower('Harebell', 'Campanula rotundifolia', 'bell', '#8595e0', 30, ['summer', 'autumn'], 'It nods on stems as thin as wire, which bend in the wind and do not break.'),
    aster: flower('New England aster', 'Symphyotrichum novae-angliae', 'daisy', '#9560c4', 90, ['autumn'], 'It opens late in the year, and feeds monarch butterflies on their way south.'),
  },
  insects: {
    honey_bee: bee('Western honey bee', 'Apis mellifera', '1.2–1.5 cm long', 'A bee that finds good flowers dances in the hive, to show the others which way to fly.'),
    monarch: wings('Monarch', 'Danaus plexippus', '#ea7a22', 9.5, 'Its caterpillars eat only milkweed, which makes them taste bad to birds.'),
    small_white: wings('Small white', 'Pieris rapae', '#f4f1e4', 4.7, 'Gardeners call it the cabbage white, after the plants that its caterpillars eat.'),
    red_admiral: wings('Red admiral', 'Vanessa atalanta', '#a8402a', 6, 'It likes fallen fruit as much as flowers, and rests with its wings in the sun.'),
  },
};
const PLACES = {
  temperate: {
    flowers: {
      bluebell: flower('Common bluebell', 'Hyacinthoides non-scripta', 'bell', '#6a6fd8', 35, ['spring'], 'It flowers before the trees have their leaves, while light still reaches the woodland floor.'),
      wood_anemone: flower('Wood anemone', 'Anemonoides nemorosa', 'star', '#f8f5f2', 18, ['spring'], 'It spreads so slowly that a wood full of it is likely to be very old.'),
      foxglove: flower('Foxglove', 'Digitalis purpurea', 'spike', '#c65ba6', 120, ['summer'], 'Bumblebees climb right inside. The plant is poisonous, and gave medicine a drug for the heart.'),
      meadow_buttercup: flower('Meadow buttercup', 'Ranunculus acris', 'cup', '#f5cd1f', 60, ['spring', 'summer'], 'Its petals shine because light bounces back from a smooth layer inside them.'),
      scabious: flower('Devil’s-bit scabious', 'Succisa pratensis', 'daisy', '#7a68c8', 60, ['summer', 'autumn'], 'An important late flower, and food for the caterpillars of the marsh fritillary.'),
    },
    insects: {
      buff_bumblebee: bee('Buff-tailed bumblebee', 'Bombus terrestris', '1.1–2.2 cm long', 'It shivers its flight muscles to warm up, so it can fly on days too cold for honey bees.'),
      peacock: wings('Peacock', 'Aglais io', '#b2432c', 6.5, 'It flashes the eyes on its wings to scare birds, and sleeps through winter as an adult.'),
      brimstone: wings('Brimstone', 'Gonepteryx rhamni', '#e9e04e', 6, 'One of the first butterflies of spring. At rest it looks just like a leaf.'),
      common_blue: wings('Common blue', 'Polyommatus icarus', '#6f93e6', 3.2, 'Ants guard its caterpillars, which feed them a sweet liquid in return.'),
    },
  },
  ghats: {
    flowers: {
      glory_lily: flower('Glory lily', 'Gloriosa superba', 'star', '#e2482c', 120, ['summer', 'autumn'], 'It climbs with the curled tips of its leaves. Every part of it is poisonous.'),
      balsam: flower('Garden balsam', 'Impatiens balsamina', 'cup', '#e878ac', 50, ['summer', 'autumn'], 'Ripe pods burst at a touch and throw their seeds. The Western Ghats has dozens of balsams found nowhere else.'),
      smithia: flower('Mickey Mouse flower', 'Smithia hirsuta', 'star', '#f3c71f', 40, ['summer', 'autumn'], 'In the monsoon it turns the plateaus of the northern Ghats yellow.'),
      bladderwort: flower('Purple bladderwort', 'Utricularia purpurascens', 'spike', '#8b6cd0', 15, ['summer', 'autumn'], 'It eats meat. Tiny traps on its stems suck in water creatures too small to see.'),
      crossandra: flower('Firecracker flower', 'Crossandra infundibuliformis', 'spike', '#f0803c', 60, ALL, 'Its dry pods burst with a crack when they get wet. People wear the flowers in their hair.'),
    },
    insects: {
      cerana: bee('Asian honey bee', 'Apis cerana', '1–1.1 cm long', 'It nests in hollow trees. Many together can surround a hornet and kill it with their heat.'),
      birdwing: wings('Southern birdwing', 'Troides minos', '#f0c11e', 16.5, 'One of the largest butterflies in India, found only in the south of the country.'),
      blue_mormon: wings('Blue mormon', 'Papilio polymnestor', '#5f98dc', 13.5, 'The state butterfly of Maharashtra. It often drinks from wet mud beside streams.'),
      banded_peacock: wings('Malabar banded peacock', 'Papilio buddha', '#35b9a4', 9.8, 'The state butterfly of Kerala, found only in the Western Ghats.'),
    },
  },
  savanna: {
    flowers: {
      fireball_lily: flower('Fireball lily', 'Scadoxus multiflorus', 'daisy', '#e0402e', 45, ['spring'], 'After the first rains it sends up one red ball of up to 200 small flowers.'),
      flame_lily: flower('Flame lily', 'Gloriosa superba', 'star', '#e8582c', 120, ['spring', 'summer'], 'It climbs with the curled tips of its leaves. It is the national flower of Zimbabwe.'),
      wild_foxglove: flower('African foxglove', 'Ceratotheca triloba', 'spike', '#cf9ad0', 130, ['summer', 'autumn'], 'It is a relative of sesame, not of the true foxglove.'),
      gerbera: flower('Barberton daisy', 'Gerbera jamesonii', 'daisy', '#e8603a', 35, ['spring', 'summer', 'autumn'], 'The wild parent of the gerberas in flower shops all over the world.'),
      impala_lily: flower('Impala lily', 'Adenium multiflorum', 'star', '#ea7f9e', 100, ['autumn', 'winter'], 'It flowers in the dry season, when it has no leaves and lives from the water in its thick stem.'),
    },
    insects: {
      african_bee: bee('African honey bee', 'Apis mellifera scutellata', '1.2–1.4 cm long', 'Elephants keep away from its nests, so farmers hang up hives as fences.'),
      plain_tiger: wings('African monarch', 'Danaus chrysippus', '#e58a2e', 7.5, 'Its poison comes from the milkweeds it ate as a caterpillar. Harmless butterflies copy its colours.'),
      citrus_swallowtail: wings('Citrus swallowtail', 'Papilio demodocus', '#ecdc7c', 10.5, 'Its young caterpillars look like bird droppings, so nothing eats them.'),
      yellow_pansy: wings('Yellow pansy', 'Junonia hierta', '#f0a91f', 4.8, 'It sits on bare ground with open wings, and guards its place against others.'),
    },
  },
  amazon: {
    flowers: {
      parrot_heliconia: flower('Parrot’s beak', 'Heliconia psittacorum', 'spike', '#f0762c', 100, ALL, 'The bright parts are leaves. The real flowers sit inside, shaped for the beaks of hummingbirds.'),
      red_passion: flower('Red passion flower', 'Passiflora coccinea', 'daisy', '#d8283c', 120, ALL, 'Heliconia caterpillars eat its leaves, poison and all, and keep the poison for themselves.'),
      amazon_lily: flower('Amazon lily', 'Urceolina × grandiflora', 'bell', '#f8f6ee', 50, ['spring', 'autumn', 'winter'], 'It flowers in deep shade, and its scent is strongest at night.'),
      spiral_ginger: flower('Indian head ginger', 'Costus spicatus', 'spike', '#d8382e', 110, ['spring', 'summer', 'winter'], 'Its leaves wind around the stem like a staircase, so that none shades the next.'),
    },
    insects: {
      stingless_bee: bee('Stingless bee', 'Melipona seminigra', '0.9–1.1 cm long', 'It cannot sting. People of the Amazon have kept such bees for honey for centuries.'),
      morpho: wings('Menelaus blue morpho', 'Morpho menelaus', '#2583ea', 13, 'There is no blue colour in its wings. Tiny ridges on the scales bend the light.'),
      julia: wings('Julia', 'Dryas iulia', '#ee6a24', 8.6, 'It drinks the tears of caimans and turtles, for the salt in them.'),
      sulphur: wings('Cloudless sulphur', 'Phoebis sennae', '#f0dc3e', 6.7, 'It flies fast and far, and gathers in groups on wet river sand.'),
    },
  },
  himalaya: {
    flowers: {
      drumstick: flower('Drumstick primrose', 'Primula denticulata', 'daisy', '#a884dc', 25, ['spring'], 'It pushes up through the ground as soon as the snow melts.'),
      blue_poppy: flower('Himalayan blue poppy', 'Meconopsis aculeata', 'cup', '#5c94e0', 45, ['summer'], 'Few flowers are a true blue. Its stems and leaves are covered in sharp hairs.'),
      cinquefoil: flower('Ruby cinquefoil', 'Potentilla argyrophylla', 'star', '#cc2f34', 45, ['summer', 'autumn'], 'Silver hairs under its leaves protect it from strong sun and cold wind.'),
      edelweiss: flower('Himalayan edelweiss', 'Leontopodium himalayanum', 'star', '#f0eee2', 18, ['summer', 'autumn'], 'The white star is made of woolly leaves, around flowers that are small and yellow.'),
      gentian: flower('Ornate gentian', 'Gentiana ornata', 'cup', '#4673dc', 10, ['autumn'], 'It closes in dull weather, and opens again when the sun comes out.'),
    },
    insects: {
      cliff_bee: bee('Himalayan giant honey bee', 'Apis laboriosa', 'Up to 3 cm long', 'The largest honey bee in the world. It hangs its combs from cliffs.'),
      apollo: wings('Common red Apollo', 'Parnassius epaphus', '#f1eee2', 5.5, 'Dark, furry and low to the ground, it warms up quickly in thin mountain air.'),
      tortoiseshell: wings('Indian tortoiseshell', 'Aglais caschmirensis', '#d86a2c', 6, 'It is on the wing for most of the year, from the foothills to the high passes.'),
      clouded_yellow: wings('Dark clouded yellow', 'Colias fieldii', '#f0962a', 5.5, 'It flies fast and low over open slopes, and rarely stops for long.'),
    },
  },
  australia: {
    flowers: {
      everlasting: flower('Golden everlasting', 'Xerochrysum bracteatum', 'daisy', '#f0be22', 60, ['spring', 'summer', 'autumn'], 'Its petals feel like paper, and keep their colour for years after they are picked.'),
      bluebell_aus: flower('Tall bluebell', 'Wahlenbergia stricta', 'bell', '#7b96e4', 40, ['spring', 'summer'], 'It comes back from its deep root after drought and fire.'),
      flannel: flower('Flannel flower', 'Actinotus helianthi', 'daisy', '#f3f0e4', 50, ['spring', 'summer'], 'It is soft as cloth, from fine hairs that save water.'),
      common_heath: flower('Common heath', 'Epacris impressa', 'spike', '#e2688c', 60, ['autumn', 'winter', 'spring'], 'The floral emblem of Victoria. Honeyeaters visit it through the winter.'),
    },
    insects: {
      blue_banded: bee('Blue-banded bee', 'Amegilla cingulata', '1–1.3 cm long', 'It holds on to a flower and shakes it until the pollen falls out, which honey bees cannot do.'),
      australian_lady: wings('Australian painted lady', 'Vanessa kershawi', '#dd7c34', 4.8, 'In some springs, huge numbers fly south together.'),
      caper_white: wings('Caper white', 'Belenois java', '#f2efe2', 5.5, 'It travels in clouds far beyond the caper bushes that its caterpillars need.'),
      grass_blue: wings('Common grass-blue', 'Zizina labradus', '#8fa4e2', 2.3, 'It is one of the smallest and most common butterflies in Australia.'),
    },
  },
  tundra: {
    flowers: {
      purple_saxifrage: flower('Purple saxifrage', 'Saxifraga oppositifolia', 'star', '#bb4fae', 5, ['spring', 'summer'], 'It flowers further north than almost any other plant, often beside melting snow.'),
      arctic_poppy: flower('Arctic poppy', 'Papaver radicatum', 'cup', '#f3df5a', 15, ['summer'], 'Its flowers turn with the sun all day, and are warm inside for the insects that visit.'),
      mountain_avens: flower('Mountain avens', 'Dryas octopetala', 'star', '#f7f5ea', 10, ['spring', 'summer'], 'The cold time called the Younger Dryas is named after it.'),
      river_beauty: flower('Dwarf fireweed', 'Chamaenerion latifolium', 'spike', '#d556a4', 30, ['summer', 'autumn'], 'The national flower of Greenland, where its name means “young woman”.'),
    },
    insects: {
      arctic_bumblebee: bee('Arctic bumblebee', 'Bombus polaris', '1.6–2.2 cm long', 'Its thick fur and shivering muscles keep it far warmer than the air around it.'),
      arctic_fritillary: wings('Arctic fritillary', 'Boloria chariclea', '#e0822e', 3.8, 'Its caterpillars may need two short summers before they can fly.'),
      hecla: wings('Hecla sulphur', 'Colias hecla', '#f0a03a', 4.2, 'It sits sideways to the sun with closed wings, to soak up the heat.'),
      arctic_blue: wings('Arctic blue', 'Agriades glandon', '#93a8d8', 2.5, 'It keeps close to the ground, out of the wind.'),
    },
  },
  desert: {
    flowers: {
      desert_hyacinth: flower('Desert hyacinth', 'Cistanche tubulosa', 'spike', '#f2cf3c', 60, ['spring'], 'It has no green leaves, and lives from the roots of desert bushes.'),
      harra: flower('Wall rocket', 'Diplotaxis harra', 'star', '#f3dc48', 30, ALL, 'It hurries to flower after rain, before the ground is dry again.'),
      asphodel: flower('Onionweed', 'Asphodelus tenuifolius', 'star', '#f3efec', 35, ['winter', 'spring'], 'Its seeds wait in the sand until enough rain has fallen.'),
      storksbill: flower('Desert stork’s-bill', 'Erodium crassifolium', 'star', '#bf7ec8', 15, ['winter', 'spring'], 'Its seeds are corkscrews. They twist when they get wet, and drill into the ground.'),
    },
    insects: {
      yemeni_bee: bee('Arabian honey bee', 'Apis mellifera jemenitica', '1–1.2 cm long', 'It is small and pale, and carries water to cool its nest in great heat.'),
      painted_lady: wings('Painted lady', 'Vanessa cardui', '#e08748', 5.6, 'It crosses the whole Sahara on its journeys between Africa and Europe.'),
      desert_white: wings('Desert white', 'Pontia glauconome', '#f0ede0', 4.2, 'It can wait as a pupa for a long time, until rain brings its plants back.'),
      desert_tiger: wings('Plain tiger', 'Danaus chrysippus', '#e08a30', 7.5, 'People drew it in Egypt about 3,500 years ago.'),
    },
  },
};
export const meadowOf = (biome) => PLACES[biome] ?? HOME;

const everywhere = [HOME, ...Object.values(PLACES)];
export const FLOWERS_OF = Object.assign({}, ...everywhere.map((place) => place.flowers));
export const INSECTS_OF = Object.assign({}, ...everywhere.map((place) => place.insects));
