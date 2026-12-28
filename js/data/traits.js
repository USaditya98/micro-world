// What makes one animal a little different from the next. Effects are small on purpose.
// Every animal has two copies of each gene, one from each parent, and passes on one of
// them. A trait shows with a single copy.
// chance: share of the animals without known parents that carry it.
export const TRAITS = {
  swift: { gene: 'speed', name: 'Swift', about: 'often runs a step further, but tires sooner', chance: 0.12, extraStep: 0.5, effort: 1.1 },
  bold: { gene: 'nerve', name: 'Bold', about: 'lets danger come closer, and hunts with more nerve', chance: 0.12, alarm: -1, catching: 1.1 },
  shy: { gene: 'nerve', name: 'Shy', about: 'notices danger sooner', chance: 0.12, alarm: 1, catching: 0.95 },
  hardy: { gene: 'body', name: 'Hardy', about: 'bears hunger, thirst and weather better', chance: 0.12, harm: 0.8 },
  tireless: { gene: 'stamina', name: 'Tireless', about: 'gets tired more slowly', chance: 0.12, effort: 0.85 },
  thick: { gene: 'coat', name: 'Thick coat', about: 'suits the cold, but not the heat', chance: 0.1, cold: 0.7, heat: 1.3, coldHunger: 0.9, hotThirst: 1.15 },
  thin: { gene: 'coat', name: 'Thin coat', about: 'suits the heat, but not the cold', chance: 0.1, cold: 1.3, heat: 0.7, coldHunger: 1.1, hotThirst: 0.85 },
  curious: { gene: 'roaming', name: 'Curious', about: 'wanders far, and finds more', chance: 0.07, roams: 1.6 },
  homely: { gene: 'roaming', name: 'Homely', about: 'stays close to home or herd', chance: 0.07, roams: 0.6 },
};
export const GENES = [...new Set(Object.values(TRAITS).map(({ gene }) => gene))];

export const HEREDITY = {
  // Chance that a copy changes on its way to the young, and that it then becomes a trait
  // rather than a plain copy.
  mutation: 0.02, becomesTrait: 0.3,
  // Size and shade change more often, by up to this much.
  drift: 0.08, by: 0.25,
  // Small to large, and dark to pale: how much each differs from the middle.
  size: 0.1, shade: 0.16,
  // Large animals eat this much more, and win this much more often. Small ones the reverse.
  appetite: 0.05, strength: 0.1,
  // How much nearer hunters must come to spot a coat that matches the ground.
  camouflage: 0.2,
  // Real air in °C below which a thick coat helps, and above which a thin one does. Then
  // animals are not up to breeding every day: the share of days for the right, an ordinary
  // and the wrong coat. Where land is full, the ones that suit it take the room.
  cold: 6, hot: 23, ready: { 1: 1, 0: 0.6, '-1': 0.2 },
  // Share of its largest number from which that counts. Below it, every birth is needed.
  full: 0.6,
  // Places in the genes that only tell families apart, and what it costs to have the same
  // copy twice everywhere: harm, and share of life.
  marks: 8, weaker: 0.5, shorter: 0.15,
  // From here on an animal counts as inbred. Below this diversity a stranger may join a small group.
  inbred: 0.25, narrow: 0.45, smallGroup: 12, joining: 0.02,
  // Days between records of how a species is changing, how many are kept, and the
  // smallest group that says anything.
  every: 15, records: 40, group: 4,
};
// Share of its life after which an animal is old.
export const OLD_FROM = 0.75;
