import { lieAt, slopeAt, surfaceHeight } from './terrain.mjs?v=2.5';
export { lieAt };
import { surfaces, swingEfficiency, swingMiss, TARGET_RHYTHM } from './swing.mjs?v=2.5';

export const holes = [
  { map: 'pines', name: 'Pine Valley', par: 3, length: 145, width: 29, wind: [5, 0], slope: { x: 0.011, z: -0.018 } },
  { map: 'dunes', name: 'Coastal Dunes', par: 4, length: 332, width: 34, wind: [-9, 4], slope: { x: -0.014, z: 0.009 } },
  { map: 'desert', name: 'Desert Ridge', par: 5, length: 465, width: 23, wind: [7, -5], slope: { x: 0.008, z: 0.016 } },
];
export const clubs = {
  driver: { name: 'Driver', yards: 245, loft: .55, group: 'Woods & hybrid' },
  wood3: { name: '3 Wood', yards: 225, loft: .58, group: 'Woods & hybrid' },
  wood5: { name: '5 Wood', yards: 207, loft: .62, group: 'Woods & hybrid' },
  hybrid4: { name: '4 Hybrid', yards: 192, loft: .65, group: 'Woods & hybrid' },
  iron4: { name: '4 Iron', yards: 180, loft: .59, group: 'Irons' },
  iron5: { name: '5 Iron', yards: 168, loft: .62, group: 'Irons' },
  iron6: { name: '6 Iron', yards: 156, loft: .65, group: 'Irons' },
  iron: { name: '7 Iron', yards: 145, loft: .68, group: 'Irons' },
  iron8: { name: '8 Iron', yards: 134, loft: .74, group: 'Irons' },
  iron9: { name: '9 Iron', yards: 122, loft: .80, group: 'Irons' },
  pitching: { name: 'Pitching Wedge', yards: 108, loft: .87, group: 'Wedges' },
  gap: { name: 'Gap Wedge', yards: 96, loft: .94, group: 'Wedges' },
  wedge: { name: 'Sand Wedge', yards: 85, loft: 1, group: 'Wedges' },
  lob: { name: 'Lob Wedge', yards: 70, loft: 1.11, group: 'Wedges' },
  putter: { name: 'Putter', yards: 26, loft: 0, group: 'Putter' },
};
export const shots = {
  normal: { name: 'Normal', distance: 1, height: 1, roll: 1 },
  punch: { name: 'Punch', distance: 0.76, height: 0.42, roll: 2.1 },
  chip: { name: 'Chip', distance: 0.20, height: 0.55, roll: 3.5 },
  flop: { name: 'Flop', distance: 0.37, height: 1.65, roll: 0.2 },
  putt: { name: 'Putt', distance: 1, height: 0, roll: 0 },
};
export const distanceToPin = (hole, { x, z }) => Math.hypot(x, z + hole.length);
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

export function shotProfile({ hole, from, club, type, lie, aim, wind, strike = { x: 0, y: 0 } }) {
  const putting = club === clubs.putter;
  const { bearing, cross, tail } = windAt(hole, from, aim, wind);
  const spin = putting ? 0 : strike.y;
  const apex = type.height * (1 + spin * 0.32);
  const air = putting ? 0 : apex * Math.sqrt(club.yards / 145);
  const grade = putting ? slopeAt(hole, from.x, from.z) : { x: 0, z: 0 };
  const downhill = Math.max(-0.045, Math.min(0.045, -grade.x * Math.sin(bearing) + grade.z * Math.cos(bearing)));
  const carry = putting ? 0 : maxYards(club, type, lie) * Math.max(0.3, 1 + tail * air * 0.012) * (1 - spin * 0.075);
  const roll = putting
    ? maxYards(club, type, lie, distanceToPin(hole, from)) * (1 + 4 * downhill)
    : carry * surfaces[lie].roll * type.roll * (1 - spin * 0.62);
  return { putting, bearing, cross, apex, air, carry, roll };
}

export const ballLift = putting => putting ? 0.17 : 0.38;

export function playStroke(metrics, setup, random = Math.random) {
  const { hole, from, club, strike = { x: 0 } } = setup;
  const profile = shotProfile(setup);
  const { putting, bearing, cross, apex, air } = profile;
  const power = Math.max(0, Math.min(putting ? 1 : 1.12, metrics.transition / 100));
  const quality = putting ? 1 - Math.min(0.1, Math.abs(metrics.rhythm - TARGET_RHYTHM) / 1800) : swingEfficiency(metrics);
  const miss = swingMiss(metrics, setup.lie, random);
  const plannedCarry = profile.carry * power * quality * miss.quality;
  const plannedRoll = (putting ? maxYards(club, setup.type, setup.lie, distanceToPin(hole, from)) : profile.roll) * power * quality * miss.quality;
  const lateral = miss.offset * (plannedCarry + plannedRoll) * (putting ? 0.48 : 1);
  const drift = cross * air * plannedCarry * 0.009;
  const curve = putting ? 0 : strike.x * plannedCarry * 0.10;
  const sin = Math.sin(bearing), cos = Math.cos(bearing);
  const lift = ballLift(putting);
  const onSurface = (x, z) => ({ x, z, y: surfaceHeight(hole, x, z) + lift });
  const flatFlight = t => {
    const side = lateral * (0.55 * t + 0.45 * t * t) + (drift + curve) * t * t;
    return { x: from.x + sin * plannedCarry * t + cos * side, z: from.z - cos * plannedCarry * t + sin * side };
  };
  const start = onSurface(from.x, from.z);
  const target = flatFlight(1);
  const targetY = surfaceHeight(hole, target.x, target.z) + lift;
  const flight = t => ({ ...flatFlight(t), y: start.y + (targetY - start.y) * t + club.loft * apex * plannedCarry * t * (1 - t) });
  let airEnd = putting ? 0 : 1;
  // Find first contact, not just the nominal carry point on the other side of a hill.
  const steps = Math.max(1, Math.ceil(plannedCarry / 1.25));
  const hits = t => {
    const point = flight(t);
    return point.y <= surfaceHeight(hole, point.x, point.z) + lift;
  };
  for (let i = 1; i < steps; i++) {
    if (!hits(i / steps)) continue;
    let lo = (i - 1) / steps, hi = i / steps;
    for (let j = 0; j < 10; j++) {
      const mid = (lo + hi) / 2;
      if (hits(mid)) hi = mid;
      else lo = mid;
    }
    airEnd = hi;
    break;
  }
  const carry = plannedCarry * airEnd;
  const touchdown = putting ? from : flatFlight(airEnd);
  const impact = onSurface(touchdown.x, touchdown.z);
  const path = [impact];
  let finish = impact, rolled = 0, holed = false, water = lieAt(hole, impact) === 'water';
  const resistance = putting ? 3.3 : 7;
  const speed = Math.sqrt(2 * resistance * plannedRoll) * (airEnd === 1 || putting ? 1 : 0.52);
  const side = putting && plannedRoll > 0 ? lateral / plannedRoll : 0;
  const length = Math.hypot(1, side);
  let vx = (sin + cos * side) * speed / length, vz = (-cos + sin * side) * speed / length;
  for (let i = 0; i < 240 && !water; i++) {
    const velocity = Math.hypot(vx, vz);
    if (velocity < 0.02) break;
    const lie = lieAt(hole, finish);
    let friction = resistance;
    if (lie === 'rough') friction *= 1.42;
    if (lie === 'sand') friction *= 2.65;
    if (!putting && lie === 'green') friction *= .79;
    const grade = slopeAt(hole, finish.x, finish.z);
    const component = v => Math.max(-0.62, Math.min(0.62, -10.72 * v / friction));
    const ax = friction * (component(grade.x) - vx / velocity);
    const az = friction * (component(grade.z) - vz / velocity);
    const step = 1 / 30;
    const dt = Math.min(step, velocity ** 2 / -(ax * vx + az * vz));
    const dx = (vx + ax * dt / 2) * dt, dz = (vz + az * dt / 2) * dt;
    const nearest = Math.max(0, Math.min(1, (-finish.x * dx - (finish.z + hole.length) * dz) / (dx * dx + dz * dz || 1)));
    const gap = Math.hypot(finish.x + dx * nearest, finish.z + dz * nearest + hole.length);
    holed = gap < 0.30 && velocity < (putting ? 3.35 : 2.9);
    const next = holed ? onSurface(0, -hole.length) : onSurface(finish.x + dx, finish.z + dz);
    rolled += Math.hypot(next.x - finish.x, next.z - finish.z);
    path.push(next);
    finish = next;
    water = lieAt(hole, finish) === 'water';
    if (holed || dt < step) break;
    vx += ax * dt;
    vz += az * dt;
  }
  const ground = t => {
    const step = t * (path.length - 1);
    const p = path[Math.floor(step)], q = path[Math.ceil(step)];
    if (p === q) return p;
    const f = step % 1;
    return onSurface(p.x + (q.x - p.x) * f, p.z + (q.z - p.z) * f);
  };
  function at(t) {
    if (t === 0) return start;
    if (putting || t === 1) return impact;
    return flight(t * airEnd);
  }
  return { at, ground, finish, holed, water, carry, total: carry + rolled,
    lateral: (finish.x - from.x) * cos + (finish.z - from.z) * sin, putting, mishit: miss.mishit };
}


export const previewStroke = (setup, transition) => playStroke({ transition, rhythm: TARGET_RHYTHM, path: 0, contact: 0 }, setup);

function forwardYards({ hole, from, aim, wind }, { finish }) {
  const { bearing } = windAt(hole, from, aim, wind);
  return (finish.x - from.x) * Math.sin(bearing) - (finish.z - from.z) * Math.cos(bearing);
}

export function recommendShot(setup) {
  if (setup.lie === 'green') return { club: 'putter', type: 'putt', aim: 0 };
  const distance = distanceToPin(setup.hole, setup.from);
  const options = [['wedge', 'chip'], ['wedge', 'flop'], ['wedge', 'normal']];
  if (setup.lie !== 'sand') {
    const bag = Object.keys(clubs).reverse();
    options.push(...bag.filter(club => club !== 'wedge' && club !== 'putter').map(club => [club, 'normal']));
  }
  let best = -Infinity, choice;
  for (const [club, type] of options) {
    // Try either side on long shots: the straight line to the pin can cross a hazard or miss a dogleg.
    const angles = distance > 150 && clubs[club].yards >= 145 ? [0, -12, 12] : [0];
    for (const aim of angles) {
      const trial = { ...setup, aim, club: clubs[club], type: shots[type] };
      const shot = previewStroke(trial, 100);
      if (!shot.water && aim === 0 && forwardYards(trial, shot) >= distance - 1) return { club, type, aim };
      const landing = lieAt(setup.hole, shot.finish);
      const bonus = { green: 20, fairway: 10, rough: 0, sand: -16, water: -500 }[landing];
      const score = bonus - distanceToPin(setup.hole, shot.finish);
      if (score > best) { best = score; choice = { club, type, aim }; }
    }
  }
  return choice;
}

export function planShot(setup, manualPower) {
  if (manualPower !== undefined) {
    const power = Math.round(manualPower);
    return { power, shot: previewStroke(setup, power) };
  }
  const distance = distanceToPin(setup.hole, setup.from);
  let power = 100, shot = previewStroke(setup, power);
  const miss = trial => Math.abs(distance - forwardYards(setup, trial));
  let closest = miss(shot);
  if (forwardYards(setup, shot) < distance && !shot.water) return { power, shot };
  // shortcut: refine along the aim line, not a search of every power across every obstacle.
  let low = 5, high = 99;
  while (low <= high) {
    const test = (low + high) >> 1;
    const preview = previewStroke(setup, test);
    const error = miss(preview);
    if (shot.water !== preview.water ? !preview.water : error < closest) {
      power = test;
      shot = preview;
      closest = error;
    }
    if (preview.water || forwardYards(setup, preview) >= distance) high = test - 1;
    else low = test + 1;
  }
  return { power, shot };
}
