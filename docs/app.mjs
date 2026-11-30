import { pulse, rightStick } from './controller.mjs?v=1.3';
import { clampStick, gradeSwing, simulateShot, surfaces, TARGET_RHYTHM, trackSwing } from './swing.mjs?v=1.3';

const byId = id => document.getElementById(id);
const [field, pad, stick, thumb, grip, lock, phase, trace, map, lie, report, charge, replay] =
  ['field', 'pad', 'stick', 'thumb', 'grip', 'lock', 'phase', 'trace', 'map', 'lie', 'report', 'charge', 'replay'].map(byId);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const zero = { x: 0, y: 0 };
let position = { x: 0.86, y: 1 };
let drag, swing, tracePoints, pointer, flight, lastShot, replayFrame;
let range, gamepad, controllerSwing = false, neutralSince, controllerArmed = true;
let meterFrame, onTarget, mode;
const device = byId('device');
const controllerStatus = () => gamepad ? 'Controller ready · right stick'
  : navigator.getGamepads ? 'Press a controller button to connect.' : 'Controller input unavailable.';
byId('haptics').addEventListener('click', async () => {
  const current = gamepad;
  const success = await pulse(current, true);
  device.textContent = `${current ? 'Controller rumble' : 'Phone vibration'} ${success ? 'sent.' : 'unavailable here.'}`;
});
function configureRange() {
  range?.configure(map.value, surfaces[lie.value]);
}
map.addEventListener('change', configureRange);
lie.addEventListener('change', configureRange);
import('./course.mjs?v=1.2').then(({ createRange }) => {
  range = createRange(byId('course'));
  configureRange();
  if (flight && flight.map === map.value && flight.lie === lie.value) range.play(flight.shot);
}).catch(() => { byId('graphics').hidden = false; });
const keys = new Set();
let frame, lastTime, forward = 0, sideways = 0;
const radius = () => stick.clientWidth * 0.368;

function place(x, y) {
  const bounds = field.getBoundingClientRect();
  const style = getComputedStyle(field);
  const insetX = pad.offsetWidth / 2 + 4;
  const insetY = pad.offsetHeight / 2 + 4;
  const along = (value, size, start, end = start) => Math.max(start, Math.min(size - end, size * value));
  position = { x: along(x, bounds.width, insetX) / bounds.width,
    y: along(y, bounds.height, insetY + parseFloat(style.paddingTop), insetY + parseFloat(style.paddingBottom)) / bounds.height };
  pad.style.left = `${position.x * 100}%`;
  pad.style.top = `${position.y * 100}%`;
}
new ResizeObserver(() => place(position.x, position.y)).observe(field);

function setPhase(text) {
  if (phase.textContent !== text) phase.textContent = text;
}

function meter(power, releasing = false, remaining = 1) {
  charge.style.strokeDashoffset = String(100 - Math.min(100, power) * remaining);
  stick.classList.toggle('releasing', releasing);
  stick.classList.toggle('overpowered', power > 104);
  byId('power').textContent = power ? `${Math.round(power)}%` : '';
}

function animateMeter(time) {
  if (!swing) return;
  const { power, armed, releasing, remaining } = swing.meter(time);
  meter(power, releasing, releasing ? remaining : 1);
  if (releasing) setPhase('SWING THROUGH');
  else if (armed && power >= 100) {
    setPhase(power > 104 ? 'OVERPOWER' : 'SWING NOW');
    if (!onTarget) {
      onTarget = true;
      if (mode === 'controller' || mode === 'touch') void pulse(mode === 'controller' ? gamepad : undefined, false);
    }
  } else setPhase(armed ? 'CHARGING' : 'PULL BACK');
  meterFrame = requestAnimationFrame(animateMeter);
}

function begin(input) {
  mode = input;
  onTarget = false;
  swing = trackSwing();
  tracePoints = [[0, 0]];
  cancelAnimationFrame(replayFrame);
  cancelAnimationFrame(meterFrame);
  report.hidden = true;
  meter(0);
  setPhase('PULL BACK');
  meterFrame = requestAnimationFrame(animateMeter);
}

function finish() {
  cancelAnimationFrame(meterFrame);
  if (swing) {
    setPhase('TRY AGAIN');
    if (lastShot) {
      report.hidden = false;
      replayPath(false);
    }
  }
  swing = undefined;
  meter(0);
  thumb.style.transform = '';
}

function replayPath(animate = true) {
  cancelAnimationFrame(replayFrame);
  trace.setAttribute('points', lastShot.map(point => point.join(',')).join(' '));
  const dot = byId('trace-dot');
  const length = trace.getTotalLength();
  const start = performance.now();
  function draw(now) {
    const progress = !animate || reducedMotion.matches ? 1 : Math.min(1, (now - start) / 750);
    const distance = progress * length;
    trace.style.strokeDasharray = `${length} ${length}`;
    trace.style.strokeDashoffset = length - distance;
    const { x, y } = trace.getPointAtLength(distance);
    dot.setAttribute('cx', x);
    dot.setAttribute('cy', y);
    dot.removeAttribute('visibility');
    if (progress < 1) replayFrame = requestAnimationFrame(draw);
  }
  draw(start);
}
replay.addEventListener('click', () => replayPath());

function sample({ x, y }, time) {
  thumb.style.transform = `translate(${x * radius()}px, ${y * radius()}px)`;
  if (!swing) return;
  const result = swing.sample({ x, y }, time);
  const point = result?.impact ?? { x, y };
  const next = [Math.round(80 * point.x), Math.round(80 * point.y)];
  if (tracePoints.length > 360) tracePoints = tracePoints.filter((_, i) => i % 2 === 0);
  if (tracePoints.at(-1).some((value, i) => value !== next[i])) tracePoints.push(next);
  if (!result) return;
  const degrees = n => `${Math.abs(n)}°${n ? (n < 0 ? ' L' : ' R') : ''}`;
  const grades = gradeSwing(result);
  const metric = (id, details) => {
    const element = byId(id);
    element.textContent = grades[id];
    element.classList.toggle('off-target', grades[id] !== 'Perfect');
    byId(`${id}-detail`).textContent = details;
  };
  metric('path', degrees(result.path));
  metric('transition', `${result.transition}% · target 100%`);
  metric('rhythm', `${result.rhythm} ms · target ${TARGET_RHYTHM}`);
  metric('contact', degrees(result.contact));
  if (mode === 'controller' || mode === 'touch') void pulse(mode === 'controller' ? gamepad : undefined, true);
  const shot = simulateShot(result, surfaces[lie.value]);
  flight = { shot, map: map.value, lie: lie.value };
  lastShot = tracePoints;
  const miss = Math.abs(shot.lateral);
  const side = shot.lateral < 0 ? 'left' : 'right';
  byId('carry').textContent = `${shot.carry} yd`;
  byId('total').textContent = `${shot.carry + shot.roll} yd`;
  byId('offline').textContent = miss ? `${miss} yd ${side}` : '0 yd';
  const outcome = byId('outcome');
  outcome.textContent = miss <= 3 ? 'On line' : shot.lateral < 0 ? 'Missed left' : 'Missed right';
  outcome.classList.toggle('off-target', miss > 3);
  byId('shot-context').textContent = `${map.selectedOptions[0].text} · ${surfaces[lie.value].name}`;
  range?.play(shot);
  report.hidden = false;
  replayPath();
  setPhase('SHOT COMPLETE');
  cancelAnimationFrame(meterFrame);
  swing = undefined;
  meter(0);
}

stick.addEventListener('pointerdown', event => {
  if (event.button !== 0 || pointer !== undefined || keys.size || drag || controllerSwing) return;
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  stick.setPointerCapture(pointer.id);
  begin(event.pointerType);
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
  if (event.button !== 0 || pointer !== undefined || keys.size || drag || controllerSwing) return;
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
  sample(clampStick(sideways, -forward), time);
  frame = keys.size && swing ? requestAnimationFrame(tick) : undefined;
  if (!swing) thumb.style.transform = '';
}
stick.addEventListener('keydown', event => {
  if (!Object.hasOwn(arrows, event.key)) return;
  event.preventDefault();
  if (pointer !== undefined || drag || controllerSwing || event.repeat) return;
  if (!swing && keys.size) return;
  if (!swing) {
    if (event.key !== 'ArrowDown') return;
    forward = sideways = 0;
    begin('keyboard');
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
  if (pointer === undefined && !controllerSwing) finish();
});

// The browser exposes a standard-mapped pad after a physical input on the focused page.
function pollController(time) {
  let pads;
  try { pads = navigator.getGamepads(); } catch { return; }
  const next = Array.from(pads).find(pad => pad?.connected && pad.mapping === 'standard' && pad.axes.length >= 4);
  if (next?.index !== gamepad?.index) {
    if (controllerSwing) finish();
    controllerSwing = false;
    controllerArmed = false;
    neutralSince = undefined;
    gamepad = next;
    device.textContent = controllerStatus();
  }
  gamepad = next;
  if (gamepad && !pointer && !keys.size && !drag && (!swing || controllerSwing)) {
    const point = rightStick(gamepad);
    if (!point.x && !point.y) {
      controllerArmed = true;
      neutralSince ??= time;
    } else neutralSince = undefined;
    if (!controllerSwing && controllerArmed && point.y >= 0.22) {
      controllerArmed = false;
      controllerSwing = true;
      begin('controller');
    }
    if (controllerSwing) {
      sample(point, time);
      if (!swing || (neutralSince !== undefined && time - neutralSince >= 220)) {
        controllerSwing = false;
        controllerArmed = false;
        finish();
      }
    }
  }
  requestAnimationFrame(pollController);
}
if (navigator.getGamepads) requestAnimationFrame(pollController);
else device.textContent = controllerStatus();
document.addEventListener('visibilitychange', () => {
  if (document.hidden && controllerSwing) {
    controllerSwing = false;
    controllerArmed = false;
    finish();
  }
});
