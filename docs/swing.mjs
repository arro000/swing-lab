// Practice targets, not timing values from the game.
export const CHARGE_MS = 720;
export const TARGET_RHYTHM = 240;
const contactDepth = 0.84;

export const surfaces = {
  fairway: { name: 'Fairway', carry: 1, roll: 0.055, color: 0xa6c776 },
  green: { name: 'Green', carry: 1, roll: 0.075, color: 0xadd179 },
  rough: { name: 'Heavy rough', carry: 0.78, roll: 0.025, color: 0x527540 },
  sand: { name: 'Bunker', carry: 0.56, roll: 0.015, color: 0xe8d5a7 },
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
      if (released !== undefined && point.y <= -contactDepth) {
        done = true;
        const into = (previous.y + contactDepth) / (previous.y - point.y);
        const impact = { x: previous.x + (point.x - previous.x) * into, y: -contactDepth };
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

export function gradeSwing({ path, contact, rhythm, transition }, target = 100) {
  const angle = value => Math.abs(value) <= 3 ? 'Perfect' : value < 0 ? 'Left' : 'Right';
  return {
    contact: angle(contact), path: angle(path),
    transition: Math.abs(transition - target) <= 4 ? 'Perfect' : transition < target ? 'Early' : 'Late',
    rhythm: Math.abs(rhythm - TARGET_RHYTHM) <= 35 ? 'Perfect' : rhythm < TARGET_RHYTHM ? 'Fast' : 'Slow',
  };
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
