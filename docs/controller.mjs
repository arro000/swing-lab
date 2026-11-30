import { clampStick } from './swing.mjs?v=1.3';

export function readStick(gamepad, index, deadzone) {
  const [x, y] = gamepad.axes.slice(index, index + 2);
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length <= deadzone) return { x: 0, y: 0 };
  const scale = (length - deadzone) / (length * (1 - deadzone));
  return clampStick(x * scale, y * scale);
}

export const rightStick = gamepad => readStick(gamepad, 2, 0.10);

export async function pulse(gamepad, impact) {
  const actuator = gamepad?.vibrationActuator;
  if (!gamepad) return navigator.vibrate?.(impact ? 55 : 26) === true;
  if (!actuator?.playEffect) return false;
  try {
    return await actuator.playEffect('dual-rumble', {
      duration: impact ? 95 : 38,
      strongMagnitude: impact ? 0.75 : 0.25,
      weakMagnitude: impact ? 0.65 : 0.45,
    }) === 'complete';
  } catch {
    return false;
  }
}

export function controllerActions(buttons, previous) {
  const pressed = index => Number(Boolean(buttons[index]?.pressed && !previous[index]));
  return { club: pressed(13) - pressed(12), shot: pressed(15) - pressed(14),
    advance: Boolean(pressed(0) || pressed(2)), shape: pressed(4) };
}
