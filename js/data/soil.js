// Balancing values for the nutrient cycle. Rates are per hour.
//
// Grass takes nutrients out of the soil. They come back as droppings, dead
// animals, withered grass, fallen leaves and dead wood, which decomposers break down.
export const SOIL = {
  // Nutrients used to grow one full cell of grass.
  uptake: 0.16,
  maxNutrients: 1.3,
  // Soil slowly drifts back to its natural fertility as rock weathers.
  weathering: 0.0015,

  // Share of dead matter broken down each hour without decomposers, and how many
  // times faster it goes where they are thriving.
  decay: 0.008,
  fungiBoost: 5,
  // Decomposers thrive on this much dead matter, and fade without it.
  fungiFood: 0.12,
  fungiGrowth: 0.05,

  // Share of a body that falls apart each hour in warm, damp weather.
  rot: 0.03,
  // A body is gone once this share of it is left.
  bodyGone: 0.15,
  // What a predator leaves behind.
  leftovers: 0.4,
  // Share of food that comes back out as droppings. The rest builds the body.
  droppings: 0.85,
};
