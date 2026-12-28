// Wildfire. Rates are per hour.
export const FIRE = {
  // Ground water below which land can burn, and how much further it dries to burn freely.
  dryBelow: 0.45, drySpan: 0.25,
  // Air in °C from which it matters, and how many more make it worst.
  warmFrom: 18, warmSpan: 12,
  // Chance of dry lightning in the worst conditions, and how many times more in a storm before its rain.
  strike: 0.022, stormy: 6,
  // Days before the land can burn again.
  rest: 14,
  // Cells that one fire can burn, and the largest share of the land it may take.
  smallest: 25, largest: 90, share: 0.08,
  // Hours that grass and trees burn.
  grassHours: 2, treeHours: 6,
  // Chance of reaching the next cell when all is dry, and what is left of it on a cool night.
  spread: 2, night: 0.15,
  // Rain above this puts flames out.
  rain: 0.12, putOut: 0.6,
  // Damp ground near water, beside dry ground.
  damp: 0.12,
  // Share of grown trees that a fire kills. The rest are hurt.
  kills: 0.8, hurt: 45,
  // Share of plants and dead matter that turns to food for the soil at once.
  ash: 0.8, woodAsh: 0.25,
  // Days until ash has washed in, and how much faster grass grows on fresh ash.
  ashDays: 14, flush: 1.2,
  // Chance of a seed from each grown tree that burns. Cones open in the heat.
  cones: 0.85, seeds: 0.35, seedReach: 3,
  // How far off animals notice, and health lost in the flames and beside them.
  seen: 5, burns: 30, scorches: 5,
};
