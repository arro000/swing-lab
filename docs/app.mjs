import { axis, clampStick, simulateShot, trackSwing } from './swing.mjs';

const byId = id => document.getElementById(id);
const [field, pad, stick, thumb, grip, lock, phase, trace, summary] =
  ['field', 'pad', 'stick', 'thumb', 'grip', 'lock', 'phase', 'trace', 'summary'].map(byId);
const zero = { x: 0, y: 0 };
let position = { x: 0.86, y: 0.5 };
let drag, swing, tracePoints, pointer;
let playShot, lastShot;
import('./course.mjs').then(({ createRange }) => {
  playShot = createRange(byId('course'));
  if (lastShot) playShot(lastShot);
}).catch(() => { byId('graphics').hidden = false; });
const keys = new Set();
let frame, lastTime, forward = 0, sideways = 0;
const radius = () => stick.clientWidth * 0.368;

function place(x, y) {
  const bounds = field.getBoundingClientRect();
  const insetX = pad.offsetWidth / 2 + 4;
  const insetY = pad.offsetHeight / 2 + 4;
  const along = (value, size, inset) => Math.max(inset, Math.min(size - inset, size * value));
  position = { x: along(x, bounds.width, insetX) / bounds.width,
    y: along(y, bounds.height, insetY) / bounds.height };
  pad.style.left = `${position.x * 100}%`;
  pad.style.top = `${position.y * 100}%`;
}
new ResizeObserver(() => place(position.x, position.y)).observe(field);

function setPhase(text) {
  if (phase.textContent !== text) phase.textContent = text;
}

function begin() {
  swing = trackSwing();
  tracePoints = ['0,0'];
  trace.removeAttribute('points');
  setPhase('PULL BACK');
}

function finish() {
  if (swing) {
    setPhase('TRY AGAIN');
    trace.removeAttribute('points');
  }
  swing = undefined;
  thumb.style.transform = '';
}

function sample({ x, y }, time) {
  thumb.style.transform = `translate(${x * radius()}px, ${y * radius()}px)`;
  if (!swing) return;
  const point = `${Math.round(80 * x)},${Math.round(80 * y)}`;
  if (tracePoints.at(-1) !== point) {
    tracePoints.push(point);
    if (tracePoints.length > 400) tracePoints.shift();
    trace.setAttribute('points', tracePoints.join(' '));
  }
  const result = swing.sample({ x, y }, time);
  if (!result) {
    setPhase(swing.phase());
    return;
  }
  const degrees = n => `${Math.abs(n)}°${n ? (n < 0 ? ' L' : ' R') : ''}`;
  byId('path').textContent = degrees(result.path);
  byId('transition').textContent = `${result.transition}%`;
  byId('rhythm').textContent = `${result.rhythm} ms`;
  byId('contact').textContent = degrees(result.contact);
  lastShot = simulateShot(result);
  byId('carry').textContent = `${lastShot.carry} yd`;
  const { lateral } = lastShot;
  summary.textContent = `Carry · ${lateral ? `${Math.abs(lateral)} yd ${lateral < 0 ? 'left' : 'right'}` : 'on line'}`;
  playShot?.(lastShot);
  setPhase('LAST SHOT');
  swing = undefined;
}

stick.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointer !== undefined || keys.size || drag) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  stick.setPointerCapture(pointer.id);
  begin();
});
function samplePointer(event) {
  sample(clampStick((event.clientX - pointer.x) / radius(),
    (event.clientY - pointer.y) / radius()), event.timeStamp);
}
stick.addEventListener('pointermove', event => {
  if (event.pointerId !== pointer?.id) return;
  for (const entry of event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]) {
    samplePointer(entry);
  }
});
stick.addEventListener('pointerup', event => {
  if (event.pointerId === pointer?.id) samplePointer(event);
});
stick.addEventListener('lostpointercapture', event => {
  if (event.pointerId !== pointer?.id) return;
  pointer = undefined;
  finish();
});

lock.addEventListener('click', () => {
  const locked = lock.getAttribute('aria-pressed') === 'false';
  if (drag) grip.releasePointerCapture(drag.id);
  drag = undefined;
  lock.setAttribute('aria-pressed', locked);
  lock.textContent = locked ? 'Stick locked' : 'Lock stick';
  grip.hidden = locked;
});
grip.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointer !== undefined || keys.size || drag) return;
  const bounds = pad.getBoundingClientRect();
  drag = { id: event.pointerId, x: event.clientX - bounds.left - bounds.width / 2,
    y: event.clientY - bounds.top - bounds.height / 2 };
  grip.setPointerCapture(drag.id);
});
grip.addEventListener('pointermove', event => {
  if (event.pointerId !== drag?.id) return;
  const bounds = field.getBoundingClientRect();
  place((event.clientX - bounds.left - drag.x) / bounds.width,
    (event.clientY - bounds.top - drag.y) / bounds.height);
});
grip.addEventListener('lostpointercapture', event => {
  if (event.pointerId === drag?.id) drag = undefined;
});

const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
grip.addEventListener('keydown', event => {
  if (!Object.hasOwn(arrows, event.key)) return;
  event.preventDefault();
  const [x, y] = arrows[event.key];
  place(position.x + 16 * x / field.clientWidth, position.y + 16 * y / field.clientHeight);
});
function tick(time) {
  const step = Math.min(50, Math.max(0, time - lastTime)) * 0.0062;
  lastTime = time;
  const pressed = key => Number(keys.has(key));
  forward = Math.max(-1, Math.min(1, forward + step * (pressed('ArrowUp') - pressed('ArrowDown'))));
  sideways = Math.max(-1, Math.min(1, sideways + step * (pressed('ArrowRight') - pressed('ArrowLeft'))));
  sample(clampStick(axis.x * forward - axis.y * sideways,
    axis.y * forward + axis.x * sideways), time);
  frame = keys.size && swing ? requestAnimationFrame(tick) : undefined;
  if (!swing) thumb.style.transform = '';
}
stick.addEventListener('keydown', event => {
  if (!Object.hasOwn(arrows, event.key)) return;
  event.preventDefault();
  if (pointer !== undefined || drag || event.repeat) return;
  if (!swing && keys.size) return;
  if (!swing) {
    if (event.key !== 'ArrowDown') return;
    forward = sideways = 0;
    begin();
    sample(zero, performance.now());
  }
  keys.add(event.key);
  if (frame === undefined) {
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  }
});
stick.addEventListener('keyup', event => {
  keys.delete(event.key);
  if (!keys.size && frame !== undefined) {
    cancelAnimationFrame(frame);
    frame = undefined;
  }
});
stick.addEventListener('blur', () => {
  keys.clear();
  cancelAnimationFrame(frame);
  frame = undefined;
  if (pointer === undefined) finish();
});
