export default {
  seed: 739, vegetation: 'pine', trees: 95,
  palette: { sky: 0x7696a8, rough: 0x4d653d, fairway: [0x77a548, 0x83ac4a], green: 0x9aba5a, sand: 0xdac498, water: 0x357277 },
  fairway: z => [0, 29 + 2 * Math.sin(z * 0.04)],
  land: (x, z) => 3 * Math.sin(z * 0.022) + 1.2 * Math.sin(x * 0.031 + z * 0.018),
  bunkers: [{ x: -22, z: -145 + 15, rx: 7, rz: 10 }],
  water: [{ x: 55, z: -145 + 30, rx: 16, rz: 22, level: -4, depth: 3 }],
};
