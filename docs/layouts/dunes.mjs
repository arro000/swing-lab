function ease(start, end, z) {
  const t = Math.max(0, Math.min(1, (z - start) / (end - start)));
  return t * t * (3 - 2 * t);
}

const dune = (offset, width) => Math.exp(-((offset / width) ** 2));

export default {
  seed: 117, vegetation: 'scrub', trees: 120,
  palette: { sky: 0x8eafbd, rough: 0xa09a61, fairway: [0x849450, 0x899854], green: 0x9caf60, sand: 0xe5cfa1, water: 0x437d85 },
  groves: [
    { x: -33, z: -64, rx: 10, rz: 48 },
    { x: 51, z: -135, rx: 12, rz: 62 },
    { x: 66, z: -257, rx: 12, rz: 55 },
    { x: -82, z: -202, rx: 11, rz: 69 },
    { x: -18, z: -360, rx: 25, rz: 10 },
  ],
  fairway(z) {
    // The landing shelf is right of the tee; the approach turns back left to the cup.
    const shoulder = ease(-54, -222, z) * (1 - ease(-252, -327, z));
    return [34 * shoulder, 15 + 5 * shoulder + 3 * dune(z, 49)];
  },
  land(x, z) {
    const roll = 4.6 + 1.5 * Math.sin(z / 27) + 0.8 * Math.cos(z / 13 + x / 24);
    const inlandRidge = (7.5 + 2.1 * Math.sin(z / 29)) * dune(x - 52 - 11 * Math.cos(z / 56), 15) * dune(z + 165, 180);
    const seawardRidge = (5.2 + 1.7 * Math.cos(z / 20)) * dune(x + 83 + 8 * Math.sin(z / 44), 14) * dune(z + 160, 210);
    const foredune = 5.3 * dune(x + 34 - 5 * Math.sin(z / 23), 11) * dune(z + 58, 58);
    const ditch = 2.9 * dune(x + 10 + 5 * Math.sin(z / 35), 6.5) * dune(z + 191, 70);
    const ground = roll + inlandRidge + seawardRidge + foredune - ditch;
    const greenApron = dune(x, 35) * dune(z + 332, 26);
    return ground + (5.6 - ground) * greenApron;
  },
  green: (x, dz) => 0.11 * Math.sin(x / 8 + dz / 7) + 0.09 * (Math.cos(x / 6 - dz / 9) - 1),
  bunkers: [
    { x: 8, z: -244, rx: 5.3, rz: 7, angle: -0.44, depth: 3.1 },
    { x: 53, z: -263, rx: 5.7, rz: 7.5, angle: 0.43, depth: 3.3 },
    { x: -21, z: -314, rx: 5.9, rz: 6.8, angle: 0.41, depth: 2.8 },
    { x: 21, z: -323, rx: 4.6, rz: 6.4, angle: -0.54, depth: 2.9 },
    { x: -10, z: -351, rx: 5.3, rz: 4.4, angle: 0.33, depth: 2.5 },
  ],
  water: [{ x: -52, z: -202, rx: 22, rz: 101, angle: 0.12, level: 0, depth: 2.2 }],
};
