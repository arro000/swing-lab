export default {
  seed: 381, vegetation: 'desert', trees: 95,
  palette: { sky: 0xc0a39b, rough: 0xa06843, fairway: [0x829652, 0x8e9e51], green: 0x9aba5a, sand: 0xdba06e, water: 0x418489 },
  fairway: z => [0, 23 + 2 * Math.sin(z * 0.04)],
  land: (x, z) => 3 * Math.sin(z * 0.022) + 1.2 * Math.sin(x * 0.031 + z * 0.018),
  bunkers: [{ x: -22, z: -465 + 15, rx: 7, rz: 10 }],
  water: [{ x: 55, z: -465 + 30, rx: 16, rz: 22, level: -4, depth: 3 }],
};
