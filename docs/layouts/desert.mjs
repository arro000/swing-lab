function ramp(start, end, value) {
  const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

function mesa(x, z, centerX, centerZ, rx, rz, height) {
  const r = Math.hypot((x - centerX) / rx, (z - centerZ) / rz);
  return height * (1 - .23 * ramp(.25, .52, r) - .53 * ramp(.54, .99, r) - .24 * ramp(.96, 1.56, r));
}

const pool = { x: -51, z: -386, rx: 13, rz: 19, level: -5.4, depth: 1.65 };

function land(x, z) {
  const shelf = 16 * ramp(-156, -36, z) * (1 - ramp(28, 92, Math.abs(x + 6)));
  const floor = 1.5 - 3.4 * ramp(-110, -390, z);
  const washX = -54 + 8 * Math.sin((z + 397) * .016);
  const washDepth = (4.6 - 2.5 * ramp(-388, -150, z)) * ramp(-435, -382, z) * (1 - ramp(-163, -113, z));
  const wash = washDepth * (1 - ramp(4, 25, Math.abs(x - washX)));
  const greenPad = 5.1 * Math.exp(-((x / 43) ** 2 + ((z + 465) / 54) ** 2));
  const grade = shelf + floor - wash + greenPad + .55 * Math.sin(x * .073 + z * .038) * Math.sin(z * .061)
    + mesa(x, z, -138, -149, 61, 84, 29)
    + mesa(x, z, 146, -297, 71, 114, 46)
    + mesa(x, z, -176, -432, 72, 115, 51)
    + mesa(x, z, 93, -630, 101, 92, 61);
  // Ease the wash into the pool at water level before the engine cuts the bed.
  const r = Math.hypot((x - pool.x) / pool.rx, (z - pool.z) / pool.rz);
  return grade + (pool.level + .4 + 1.4 * (r - 1) - grade) * (1 - ramp(1.05, 2.3, r));
}

export default {
  seed: 381, vegetation: 'desert', trees: 102,
  palette: {
    sky: 0xd6b39d, rough: 0xa76543, fairway: [0x7b8c45, 0x87964c],
    green: 0x9bb55b, sand: 0xe2b181, water: 0x3c7774,
  },
  fairway: z => {
    const landing = ramp(-412, -306, z) * (1 - ramp(-209, -128, z));
    const bend = ramp(-218, -150, z) * (1 - ramp(-121, -24, z));
    return [5 * landing - 3 * bend, 21 + 5 * landing];
  },
  land,
  green: (x, dz) => .00055 * (x * x - dz * dz) + .00045 * x * dz,
  bunkers: [
    { x: -29, z: -244, rx: 9, rz: 17, angle: -.24, depth: 1.15 },
    { x: 28, z: -422, rx: 8, rz: 14, angle: .36, depth: .95 },
    { x: -26, z: -455, rx: 7.5, rz: 11, angle: -.17, depth: .85 },
  ],
  water: [pool],
  groves: [
    { x: -42, z: -63, rx: 13, rz: 34 },
    { x: -60, z: -195, rx: 19, rz: 55 },
    { x: 50, z: -284, rx: 16, rz: 64 },
    { x: -59, z: -371, rx: 25, rz: 56 },
    { x: 42, z: -460, rx: 14, rz: 36 },
  ],
};
