// Practice targets, not timing values from the game.
export const CHARGE_MS = 720;
export const TARGET_RHYTHM = 240;
export const contactDepth = 0.84;

export const surfaces = {
  fairway: { name: 'Fairway', carry: 1, roll: 0.055, window: 16 },
  green: { name: 'Green', carry: 1, roll: 0.075, window: 14 },
  rough: { name: 'Heavy rough', carry: 0.78, roll: 0.025, window: 12 },
  sand: { name: 'Bunker', carry: 0.56, roll: 0.015, window: 9 },
};

export function clampStick(x, y) {
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

export function trackSwing() {
  let peak = { x: 0, y: 0 };
  let previous = { ...peak, time: 0 };
  let started, released, done;
  const powerAt = time => started === undefined ? 0
    : Math.min(120, Math.max(0, 100 * ((released ?? time) - started) / CHARGE_MS));
  const deviation = point => Math.round(Math.atan2(point.x, Math.abs(point.y)) * 180 / Math.PI);

  return {
    sample(point, time) {
      if (done) return;
      if (started === undefined && point.y >= 0.40) started = time;
      if (released === undefined) {
        if (point.y > peak.y) peak = point;
        if (peak.y >= 0.40 && point.y < peak.y - 0.035) {
          // Touch may emit no samples during a stationary hold. Do not count the hold as downswing.
          released = Math.max(previous.time, time - 40);
        }
      }
      // A large diagonal can hit the forward semicircle without reaching its top.
      if (released !== undefined && point.y <= -.40 && Math.hypot(point.x, point.y) >= contactDepth) {
        done = true;
        const dx = point.x - previous.x, dy = point.y - previous.y;
        const a = dx * dx + dy * dy;
        const b = previous.x * dx + previous.y * dy;
        const c = previous.x ** 2 + previous.y ** 2 - contactDepth ** 2;
        const ring = a ? (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a : 0;
        const forward = previous.y > -.40 ? (-.40 - previous.y) / dy : 0;
        const into = Math.max(0, Math.min(1, Math.max(ring, forward)));
        const impact = { x: previous.x + dx * into, y: previous.y + dy * into };
        return {
          path: deviation(peak),
          transition: Math.round(powerAt(time)),
          rhythm: Math.round(Math.max(0, previous.time + (time - previous.time) * into - released)),
          contact: deviation(impact), impact,
        };
      }
      previous = { ...point, time };
    },
    meter(time) {
      return { power: powerAt(time), armed: peak.y >= 0.40, releasing: released !== undefined,
        remaining: Math.max(0, Math.min(1, (previous.y + contactDepth) / (peak.y + contactDepth))) };
    },
  };
}

export function gradeSwing({ path, contact, rhythm, transition }, target = 100, lie = 'fairway') {
  function grade(error, [perfect, good, neutral, warning], low, high) {
    const miss = Math.abs(error);
    if (miss <= perfect) return { label: 'Perfect', quality: 'perfect' };
    let quality = 'bad';
    if (miss <= good) quality = 'good';
    else if (miss <= neutral) quality = 'neutral';
    else if (miss <= warning) quality = 'warning';
    return { label: error < 0 ? low : high, quality };
  }
  const angles = [3, 5, 7, surfaces[lie].window];
  return {
    contact: grade(contact, angles, 'Left', 'Right'), path: grade(path, angles, 'Left', 'Right'),
    transition: grade(transition - target, [4, 7, 10, 16], 'Early', 'Late'),
    rhythm: grade(rhythm - TARGET_RHYTHM, [35, 50, 75, 115], 'Fast', 'Slow'),
  };
}

export function swingMiss({ contact, path }, lie, random) {
  const window = surfaces[lie].window;
  const excess = angle => Math.sign(angle) * Math.max(0, Math.abs(angle) - window);
  const impact = excess(contact), backswing = excess(path) * .55;
  const dominant = Math.abs(impact) >= Math.abs(backswing) ? impact : backswing;
  const severity = Math.min(1, Math.abs(dominant) / 18);
  const base = contact * .012 + path * .003;
  if (!severity) return { offset: base, quality: 1, mishit: false };
  return { offset: base + Math.sign(dominant) * severity * (.50 + .28 * random()),
    quality: 1 - severity * (.16 + .22 * random()), mishit: true };
}

export function swingEfficiency({ rhythm, contact }) {
  const tempoError = Math.min(0.35, Math.abs(rhythm - TARGET_RHYTHM) / 1000);
  const impactError = Math.min(0.30, Math.abs(contact) / 130);
  return (1 - tempoError) * (1 - impactError);
}

// shortcut: a tuned practice trajectory, not aerodynamics; revisit if club or wind controls are added.
export function simulateShot({ transition, rhythm, path, contact }, surface = surfaces.fairway) {
  const carry = Math.round(145 * Math.max(0.28, Math.min(1.12, transition / 100)) * swingEfficiency({ rhythm, contact }) * surface.carry);
  const lateral = Math.round(carry * (contact * 0.012 - path * 0.004));
  const launch = lateral * 0.45 + path * carry * 0.003;
  return {
    carry, lateral, roll: Math.round(carry * surface.roll),
    at(t) {
      return { x: launch * t + (lateral - launch) * t * t,
        y: 0.38 + 0.68 * carry * t * (1 - t), z: -carry * t };
    },
  };
}
