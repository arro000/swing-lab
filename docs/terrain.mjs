import pines from './layouts/pines.mjs?v=2.2';
import dunes from './layouts/dunes.mjs?v=2.2';
import desert from './layouts/desert.mjs?v=2.2';

const layouts = { pines, dunes, desert };
export const layoutFor = hole => hole.layout ?? layouts[hole.map];
export function smooth(a, b, n) {
  const t = Math.max(0, Math.min(1, (n - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// All coordinates and heights are in yards, with the cup at (0, -hole.length).
export function oval({ x, z, rx, rz, angle = 0 }, px, pz) {
  const dx = px - x, dz = pz - z;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return Math.hypot((dx * cos + dz * sin) / rx, (dz * cos - dx * sin) / rz);
}

export const bump = (feature, x, z) => feature.height * Math.exp(-(oval(feature, x, z) ** 2));
export const greenRadius = (hole, x, z) => Math.hypot(x / 17, (z + hole.length) / 14);
export function fairwayEdge(hole, x, z) {
  const [center, width] = layoutFor(hole).fairway(z);
  return Math.max(Math.abs(x - center) - width, z - 6, -hole.length - 11 - z);
}

export function heightAt(hole, x, z) {
  const { land, green, bunkers, water } = layoutFor(hole);
  const along = z + hole.length;
  const blend = 1 - smooth(0.85, 1.7, greenRadius(hole, x, z));
  let height = land(x, z);
  if (blend > 0) {
    const grade = land(0, -hole.length) + hole.slope.x * x + hole.slope.z * along + (green?.(x, along) ?? 0);
    height += (grade - height) * blend;
  }
  for (const trap of bunkers) {
    if (Math.abs(z - trap.z) > Math.max(trap.rx, trap.rz)) continue;
    height -= (trap.depth ?? 1) * (1 - smooth(0.25, 1, oval(trap, x, z)));
  }
  for (const hazard of water) {
    if (Math.abs(z - hazard.z) > 1.32 * Math.max(hazard.rx, hazard.rz)) continue;
    const r = oval(hazard, x, z);
    if (r >= 1.32) continue;
    const bed = hazard.level + hazard.depth * (Math.max(0.25, r) ** 2 - 1);
    height += (bed - height) * (1 - smooth(1, 1.32, r));
  }
  return height;
}

export const waterAt = (hole, x, z) => layoutFor(hole).water.find(hazard => oval(hazard, x, z) < 1);
export const surfaceHeight = (hole, x, z) => waterAt(hole, x, z)?.level ?? heightAt(hole, x, z);

export function slopeAt(hole, x, z) {
  const step = 0.3;
  return { x: (heightAt(hole, x + step, z) - heightAt(hole, x - step, z)) / (2 * step),
    z: (heightAt(hole, x, z + step) - heightAt(hole, x, z - step)) / (2 * step) };
}

export function lieAt(hole, { x, z }) {
  if (waterAt(hole, x, z)) return 'water';
  if (greenRadius(hole, x, z) < 1) return 'green';
  if (layoutFor(hole).bunkers.some(trap => oval(trap, x, z) < 1)) return 'sand';
  return fairwayEdge(hole, x, z) <= 0 ? 'fairway' : 'rough';
}
