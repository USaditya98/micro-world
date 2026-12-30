// Balancing values for the trails that animals wear into the ground by walking the same way often.
export const TRAILS = {
  // Worn runs from 0 to 1 for each square. An animal whose body counts as 1 wears this much on
  // each square it crosses, and lighter ones less.
  wears: 0.05,
  lightest: 0.12,
  // Share that grows over again, once in this many hours. Without feet on it, half of a trail is
  // gone within four days.
  every: 6,
  heals: 0.042,
  // Grass gets thinner from the first of these on, and at the second only this share still grows.
  thins: [0.3, 0.75],
  bare: 0.12,
  // From here on the ground shows as a trail, and no seed takes root on it.
  shows: 0.4,
};
