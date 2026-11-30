export default {
  seed: 117, vegetation: 'scrub', trees: 95,
  palette: { sky: 0x79afcb, rough: 0x9f985e, fairway: [0x829648, 0x8d9d4c], green: 0x9aba5a, sand: 0xe6cd9b, water: 0x367b91 },
  fairway: z => [0, 34 + 2 * Math.sin(z * 0.04)],
  land: (x, z) => 3 * Math.sin(z * 0.022) + 1.2 * Math.sin(x * 0.031 + z * 0.018),
  bunkers: [{ x: -22, z: -332 + 15, rx: 7, rz: 10 }],
  water: [{ x: 55, z: -332 + 30, rx: 16, rz: 22, level: -4, depth: 3 }],
};
