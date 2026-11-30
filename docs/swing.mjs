const angle = Math.atan2(32, 59);
export const axis = { x: Math.sin(angle), y: -Math.cos(angle) };
const contactDepth = 0.84;

export function clampStick(x, y) {
  const length = Math.max(1, Math.hypot(x, y));
  return { x: x / length, y: y / length };
}

export function trackSwing() {
  let turn = { x: 0, y: 0, depth: 0, time: 0 };
  let previous = turn;
  let done = false;
  const deviation = (point, sign) => Math.round(
    (Math.atan2(point.x, Math.abs(point.y)) - sign * angle) * 180 / Math.PI
  );

  return {
    sample(point, time) {
      if (done) return;
      const depth = point.x * axis.x + point.y * axis.y;
      if (depth < turn.depth) turn = { ...point, depth, time };
      if (turn.depth <= -0.45 && depth >= contactDepth) {
        done = true;
        const into = (contactDepth - previous.depth) / (depth - previous.depth);
        const impact = {
          x: previous.x + (point.x - previous.x) * into,
          y: previous.y + (point.y - previous.y) * into,
        };
        return {
          path: deviation(turn, -1),
          transition: Math.round(-100 * turn.depth),
          rhythm: Math.round(previous.time + (time - previous.time) * into - turn.time),
          contact: deviation(impact, 1),
        };
      }
      previous = { ...point, depth, time };
    },
    phase: () => turn.depth <= -0.45 ? 'SWEEP FORWARD' : 'PULL BACK',
  };
}

// shortcut: a tuned practice trajectory, not aerodynamics; revisit if club or wind controls are added.
export function simulateShot({ transition, rhythm, path, contact }) {
  const tempoError = Math.min(0.35, Math.abs(rhythm - 270) / 1000);
  const impactError = Math.min(0.30, Math.abs(contact) / 130);
  const carry = Math.round(145 * Math.min(1.12, transition / 84) * (1 - tempoError) * (1 - impactError));
  const lateral = Math.round(carry * (contact * 0.012 - path * 0.004));
  const launch = lateral * 0.45 + path * carry * 0.003;
  return {
    carry, lateral,
    at(t) {
      return { x: launch * t + (lateral - launch) * t * t,
        y: 0.38 + 0.68 * carry * t * (1 - t), z: -carry * t };
    },
  };
}
