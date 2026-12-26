// What can take light, in every zone. A zone definition may override any field, or add kinds.
// time: seconds of pouring. power/range: the real light. drain: share of the robot's lamp it costs. reach: metres.
// needs: must all be lit first (hush: until then the robot cannot even aim at it). optional: never part of the way forward.
export const KINDS = {
  snack: { match: /^snack_\d+$/, time: 1.5, color: 0xffa552, power: 2.1, range: 7.5, optional: true, reach: 3.8, drain: .002 },
  keylamp: { match: /^keylamp_\d+$/, time: 2.0, color: 0xffa24a, power: 3.6, range: 11, halo: 3.4, reach: 5, drain: .03 },
  biglamp: { match: /^biglamp_\d+$/, time: 3.2, color: 0xffb35e, power: 7, range: 22, halo: 6, reach: 6.5, drain: .10 },
  greatlamp: { match: /^greatlamp$/, time: 3.0, color: 0xffc27a, power: 6, range: 24, halo: 7, reach: 7.5, drain: .05, dud: true },
  chain: { color: 0xffae60, power: 3.0, range: 12, halo: 2.6 },
};
