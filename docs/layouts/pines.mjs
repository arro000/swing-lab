const bell = t => Math.exp(-(t ** 2));
const mound = (x, z, cx, cz, rx, rz) => bell((x - cx) / rx) * bell((z - cz) / rz);

export default {
  seed: 511, vegetation: 'pine', trees: 280,
  palette: { sky: 0x8099a5, rough: 0x405a36, fairway: [0x668947, 0x73954b], green: 0x91ad5a, sand: 0xd8c19a, water: 0x315e59 },
  groves: [
    { x: -34, z: -30, rx: 16, rz: 43 }, { x: 47, z: -38, rx: 14, rz: 44 },
    { x: -43, z: -123, rx: 18, rz: 35 }, { x: 60, z: -131, rx: 24, rz: 43 },
    { x: 0, z: -190, rx: 44, rz: 16 },
    { x: -74, z: -189, rx: 49, rz: 43 }, { x: 77, z: -213, rx: 50, rz: 37 },
  ],
  fairway: z => [4.5 * Math.sin(z * .051), 18 + 3 * Math.cos((z + 118) * .06) - 5 * bell(z / 26)],
  land(x, z) {
    const valley = 15 * mound(x, z, -1, 2, 36, 64)
      + 2.7 * mound(x, z, -7, -51, 27, 21)
      - 2.3 * mound(x, z, -9, -85, 31, 21)
      + 2.7 * mound(x, z, 13, -105, 25, 16)
      + .047 * x * mound(x, z, 0, -64, 54, 75);
    const woodland = 8.5 * mound(x, z, -49, -68, 22, 56)
      + 7 * mound(x, z, 52, -77, 25, 29)
      + 8 * mound(x, z, 42, -170, 33, 21)
      - 2 * mound(x, z, 40, -126, 19, 24)
      + 2.2 * Math.sin(x * .086 + z * .048) * (1 - bell(x / 34));
    const skyline = 42 * mound(x, z, -105, -310, 103, 84)
      + 53 * mound(x, z, 122, -420, 123, 112);
    const ground = valley + woodland + skyline;
    const dz = z + 145;
    const rim = Math.hypot(x / 17, dz / 14);
    const pad = 4.4 + .01 * x - .02 * dz;
    return ground + (pad - ground) * bell(Math.max(0, rim - 1) / .62);
  },
  green: (x, dz) => -.123 * (Math.tanh((dz + .22 * x - 3) / 5.4) + Math.tanh(3 / 5.4)) + .00022 * x * x,
  bunkers: [
    { x: -22, z: -131, rx: 7.8, rz: 5.9, angle: -.42, depth: 1.15 },
    { x: 21.5, z: -158, rx: 8.4, rz: 5.4, angle: .48, depth: 1.5 },
  ],
  water: [
    { x: -27, z: -92, rx: 3.8, rz: 17.5, angle: -.35, level: -1.4, depth: .8 },
    { x: 40, z: -126, rx: 14.5, rz: 23, angle: .47, level: -2, depth: 2.6 },
  ],
};
