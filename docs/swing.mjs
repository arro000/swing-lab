export const TARGET_PULL = 84;
export const TARGET_RHYTHM = 270;
const contactDepth = TARGET_PULL / 100;

export const surfaces = {
  fairway: { name: 'Fairway', carry: 1, roll: 0.055, color: 0xa6c776 },
  rough: { name: 'Heavy rough', carry: 0.78, roll: 0.025, color: 0x527540 },
  sand: { name: 'Bunker', carry: 0.56, roll: 0.015, color: 0xe8d5a7 },
};

export function clampStick(x, y) {
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

export function trackSwing() {
  let turn = { x: 0, y: 0, depth: 0, time: 0 };
  let previous = turn;
  let done = false;
  const deviation = point => Math.round(Math.atan2(point.x, Math.abs(point.y)) * 180 / Math.PI);

  return {
    sample(point, time) {
      if (done) return;
      const depth = -point.y;
      if (depth < turn.depth) turn = { ...point, depth, time };
      if (turn.depth <= -0.45 && depth >= contactDepth) {
        done = true;
        const into = (contactDepth - previous.depth) / (depth - previous.depth);
        const impact = {
          x: previous.x + (point.x - previous.x) * into,
          y: previous.y + (point.y - previous.y) * into,
        };
        return {
          path: deviation(turn),
          transition: Math.round(-100 * turn.depth),
          rhythm: Math.round(previous.time + (time - previous.time) * into - turn.time),
          contact: deviation(impact),
          impact,
        };
      }
      previous = { ...point, depth, time };
    },
    meter: () => ({
      pull: Math.max(0, -turn.depth),
      releasing: turn.depth <= -0.45 && previous.depth > turn.depth + 0.015,
    }),
  };
}

// shortcut: a tuned practice trajectory, not aerodynamics; revisit if club or wind controls are added.
export function simulateShot({ transition, rhythm, path, contact }, surface = surfaces.fairway) {
  const tempoError = Math.min(0.35, Math.abs(rhythm - TARGET_RHYTHM) / 1000);
  const impactError = Math.min(0.30, Math.abs(contact) / 130);
  const carry = Math.round(145 * Math.min(1.12, transition / TARGET_PULL) * (1 - tempoError) * (1 - impactError) * surface.carry);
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
