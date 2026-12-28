// What makes one animal a little different from the next. Effects are small on purpose.
// chance: share of animals born with it. Everyone else has nothing special.
export const TRAITS = {
  swift: { name: 'Swift', about: 'often runs a step further than the others', chance: 0.12, extraStep: 0.5 },
  bold: { name: 'Bold', about: 'lets danger come closer, and hunts with more nerve', chance: 0.12, alarm: -1, catching: 1.1 },
  shy: { name: 'Shy', about: 'notices danger sooner', chance: 0.12, alarm: 1, catching: 0.95 },
  hardy: { name: 'Hardy', about: 'bears hunger, cold and heat better', chance: 0.12, harm: 0.8 },
  tireless: { name: 'Tireless', about: 'gets tired more slowly', chance: 0.12, effort: 0.85 },
};
// Share of its life after which an animal is old.
export const OLD_FROM = 0.75;
