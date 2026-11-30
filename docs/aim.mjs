const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const aimAngle = degrees => clamp(degrees, -35, 35);
export const aimPower = percent => clamp(percent, 5, 100);

export function dragTarget(start, dx, dy, width, height) {
  // Ignore tap jitter independently on each axis so straight drags stay straight.
  const travel = pixels => Math.sign(pixels) * Math.max(0, Math.abs(pixels) - 6);
  return {
    angle: aimAngle(start.angle + 64 * travel(dx) / width),
    power: aimPower(start.power - 110 * travel(dy) / height),
  };
}

export function stickTarget(start, { x, y }, seconds) {
  return { angle: aimAngle(start.angle + 58 * x * seconds), power: aimPower(start.power - 85 * y * seconds) };
}
