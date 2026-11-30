import { simulateShot, surfaces, TARGET_RHYTHM } from './swing.mjs?v=1.4';

export const holes = [
  { map: 'pines', name: 'Pine Valley', par: 3, length: 145, width: 29, wind: [5, 0], slope: { x: 0.011, z: -0.018 } },
  { map: 'dunes', name: 'Coastal Dunes', par: 4, length: 332, width: 34, wind: [-9, 4], slope: { x: -0.014, z: 0.009 } },
  { map: 'desert', name: 'Desert Ridge', par: 5, length: 465, width: 23, wind: [7, -5], slope: { x: 0.008, z: 0.016 } },
];
export const clubs = {
  driver: { name: 'Driver', yards: 245, loft: 0.55 },
  iron: { name: '7 Iron', yards: 145, loft: 0.68 },
  wedge: { name: 'Sand Wedge', yards: 85, loft: 1.0 },
  putter: { name: 'Putter', yards: 26, loft: 0 },
};
export const shots = {
  normal: { name: 'Normal', distance: 1, height: 1, roll: 1 },
  punch: { name: 'Punch', distance: 0.76, height: 0.42, roll: 2.1 },
  chip: { name: 'Chip', distance: 0.20, height: 0.55, roll: 3.5 },
  flop: { name: 'Flop', distance: 0.37, height: 1.65, roll: 0.2 },
  putt: { name: 'Putt', distance: 1, height: 0, roll: 0 },
};
export const distanceToPin = (hole, { x, z }) => Math.hypot(x, z + hole.length);
const inside = (x, z, rx, rz) => (x / rx) ** 2 + (z / rz) ** 2 <= 1;

export function lieAt(hole, { x, z }) {
  const y = z * 145 / hole.length;
  if (inside(x, z + hole.length, 17, 14)) return 'green';
  if (inside(x + hole.width * 0.72, y + 130, 7, 8) || inside(x - hole.width * 0.8, y + 151, 7, 10)) return 'sand';
  if (inside(x, y + 92, hole.width, 116)) return 'fairway';
  return 'rough';
}

export function maxYards(club, type, lie, toPin) {
  return club === clubs.putter ? Math.min(club.yards, Math.max(0.6, toPin * 1.65))
    : club.yards * type.distance * surfaces[lie].carry;
}

export function windAt(hole, from, aim, wind) {
  const bearing = Math.atan2(-from.x, hole.length + from.z) + aim * Math.PI / 180;
  const [east, north] = hole.wind;
  return { bearing, cross: wind * (east * Math.cos(bearing) + north * Math.sin(bearing)),
    tail: wind * (east * Math.sin(bearing) + north * Math.cos(bearing)) };
}

export function playStroke(metrics, { hole, from, club, type, lie, aim, wind, strike = { x: 0, y: 0 } }) {
  const putting = club === clubs.putter;
  const { bearing, cross, tail } = windAt(hole, from, aim, wind);
  const base = simulateShot(metrics);
  // Positive vertical strike is backspin; a strike above center adds topspin.
  const spin = putting ? 0 : strike.y;
  const apex = type.height * (1 + spin * 0.32);
  const air = putting ? 0 : apex * Math.sqrt(club.yards / 145);
  const carry = putting ? 0 : Math.max(1, base.carry / 145 * maxYards(club, type, lie) * (1 + tail * air * 0.012) * (1 - spin * 0.075));
  const roll = putting ? maxYards(club, type, lie, distanceToPin(hole, from)) * Math.min(1, metrics.transition / 100) * (1 - Math.min(0.1, Math.abs(metrics.rhythm - TARGET_RHYTHM) / 1800))
    : carry * surfaces[lie].roll * type.roll * (1 - spin * 0.62);
  const lateral = (base.lateral / Math.max(1, base.carry)) * (carry + roll) * (putting ? 0.48 : 1);
  const world = (forward, side, y) => ({
    x: from.x + Math.sin(bearing) * forward + Math.cos(bearing) * side,
    z: from.z - Math.cos(bearing) * forward + Math.sin(bearing) * side,
    y,
  });
  const height = putting ? 0.17 : 0.38;
  const drift = cross * air * carry * 0.009;
  const curve = putting ? 0 : strike.x * carry * 0.10;
  const at = t => world(carry * t, (putting ? 0 : lateral * (0.55 * t + 0.45 * t * t)) + (drift + curve) * t * t,
    height + club.loft * apex * carry * t * (1 - t));
  const slopeBend = putting && hole.slope ? hole.slope.x * roll * 0.9 : 0;
  const ground = t => world(carry + roll * t, lateral * (putting ? t : 1) + drift + curve + slopeBend * t * t, height);
  const startRoll = ground(0);
  const end = ground(1);
  const dx = end.x - startRoll.x;
  const dz = end.z - startRoll.z;
  const closest = Math.max(0, Math.min(1, (-startRoll.x * dx - (startRoll.z + hole.length) * dz) / (dx * dx + dz * dz || 1)));
  const capture = distanceToPin(hole, ground(closest)) <= (putting ? 0.30 : 0.17)
    && roll * (1 - closest) <= (putting ? 1.6 : 0.65);
  const finish = capture ? { x: 0, z: -hole.length } : end;
  return { at, ground: t => ground(t * (capture ? closest : 1)), finish, holed: capture,
    carry, total: carry + roll * (capture ? closest : 1), lateral: lateral + drift + curve, putting };
}
