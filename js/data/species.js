// Balancing values, not biology. Rates are per tick (one simulated hour).
export const SPECIES = {
  rabbit: {
    id: 'rabbit',
    name: 'Rabbit',
    speed: 2,
    perception: 40,
    hungerRate: 2.5,
    hungryAt: 40,
    fullAt: 8,
    biteSize: 0.22,
    hungerPerGrass: 90,
    energyPerStep: 1.1,
    energyRest: 9,
    tiredAt: 25,
    restedAt: 85,
    starveDamage: 4,
    healRate: 1,
  },
};

export const GRASS = {
  id: 'grass',
  growth: 0.045,
  // A grazed cell keeps its roots, so it can always recover.
  roots: 0.04,
  edibleAt: 0.5,
};
