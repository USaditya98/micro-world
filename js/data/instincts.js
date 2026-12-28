// How animals deal with danger, and with each other. Distances are in squares.
export const INSTINCTS = {
  // Hunters creep up until they are this close, unless they are starving.
  rush: 3, creep: 2, desperate: 92,
  // How much later prey notices a hunter that creeps over open ground, and through tall grass.
  creeping: 1, hidden: 2,
  // Out of this many squares an alarm is heard by others of its kind. They run too when the
  // hunter is no further than this beyond where they would have seen it themselves.
  earshot: 7, beyond: 2,
  // Too hungry or thirsty to heed a warning.
  needy: 65,
  // Thunder and falling trees scare animals this close.
  startled: 7,

  // A mother stands up to hunters no more than this much heavier, this close to her young.
  heavier: 1.45, defends: 3, youngWithin: 6,
  // Chance that she drives one off, hours it then stays away, and what a failed charge costs her.
  drives: 0.55, daunted: 8, hurt: 8,

  // Members of a pack join a hunt from this far, and each one beside the prey helps this much.
  joins: 12, beside: 3, helps: 0.15, helped: 1.35,
  // Prey at least this heavy feeds the others nearby too, this well.
  feast: 0.6, share: 30, feastReach: 5,

  // How close a herd keeps to the one that leads it.
  herd: 4,
  // Share of the hours that young spend playing beside their mother.
  plays: 0.3,
};
