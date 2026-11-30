import { clubs, distanceToPin, holes, lieAt, maxYards, playStroke, shots, windAt } from './golf.mjs?v=1.6';
import { controllerActions, pulse, rightStick } from './controller.mjs?v=1.8.1';
import { clampStick, gradeSwing, surfaces, TARGET_RHYTHM, trackSwing } from './swing.mjs?v=1.5';

const byId = id => document.getElementById(id);
const [field, pad, stick, thumb, grip, lock, phase, trace, map, lie, report, charge, replay] =
  ['field', 'pad', 'stick', 'thumb', 'grip', 'lock', 'phase', 'trace', 'map', 'lie', 'report', 'charge', 'replay'].map(byId);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const zero = { x: 0, y: 0 };
let position = { x: 0.86, y: 1 };
let drag, swing, tracePoints, pointer, lastShot, replayFrame;
let range, gamepad, controllerSwing = false, neutralSince, controllerArmed = true;
let meterFrame, onTarget, mode;
const device = byId('device');
const controls = byId('controls');
controls.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !controls.open) return;
  controls.open = false;
  controls.querySelector('summary').focus();
});
document.addEventListener('pointerdown', event => {
  if (!controls.contains(event.target)) controls.open = false;
});
const controllerStatus = () => gamepad ? 'Controller ready · right stick'
  : navigator.getGamepads ? 'Press a controller button to connect.' : 'Controller input unavailable.';
byId('haptics').addEventListener('click', async () => {
  const current = gamepad;
  const success = await pulse(current, true);
  device.textContent = `${current ? 'Controller rumble' : 'Phone vibration'} ${success ? 'sent.' : 'unavailable here.'}`;
});
const [modeSelect, club, type, wind, aim, advance] = ['mode', 'club', 'shot', 'wind', 'aim', 'advance'].map(byId);
for (const [select, options] of [[club, clubs], [type, shots]]) {
  for (const [key, option] of Object.entries(options)) select.add(new Option(option.name, key));
}
const powerMeter = byId('power-meter');
const shapePanel = byId('shape');
const pill = byId('shot-pill');
let reportTimer;
function revealReport() {
  clearTimeout(reportTimer);
  report.hidden = false;
  pill.hidden = true;
  reportTimer = setTimeout(() => {
    if (!report.hidden) { report.hidden = true; pill.hidden = Boolean(lastShot); }
  }, 7000);
}
pill.addEventListener('click', revealReport);
const resetCamera = byId('reset-camera');
resetCamera.addEventListener('click', () => {
  range?.resetCamera();
  resetCamera.hidden = true;
  stick.focus({ preventScroll: true });
});
const strikeBall = byId('strike-ball');
let strike = zero;
function strikeLabel() {
  return [strike.x < -0.1 ? 'Draw' : strike.x > 0.1 ? 'Fade' : '',
    strike.y < -0.1 ? 'Topspin' : strike.y > 0.1 ? 'Backspin' : ''].filter(Boolean).join(' · ') || 'Center';
}
function setStrike(x, y) {
  strike = clampStick(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
  const dot = byId('strike-dot');
  dot.style.left = `${50 + 42 * strike.x}%`;
  dot.style.top = `${50 + 42 * strike.y}%`;
  byId('strike-label').textContent = strikeLabel();
  strikeBall.setAttribute('aria-label', `Ball strike: ${strikeLabel()}`);
}
function pickStrike(event) {
  const bounds = strikeBall.getBoundingClientRect();
  setStrike((event.clientX - bounds.left - bounds.width / 2) / (bounds.width * 0.42),
    (event.clientY - bounds.top - bounds.height / 2) / (bounds.height * 0.42));
}
strikeBall.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  strikeBall.setPointerCapture(event.pointerId);
  pickStrike(event);
});
strikeBall.addEventListener('pointermove', event => {
  if (strikeBall.hasPointerCapture(event.pointerId)) pickStrike(event);
});
strikeBall.addEventListener('keydown', event => {
  const delta = arrows[event.key];
  if (!Array.isArray(delta)) return;
  event.preventDefault();
  setStrike(strike.x + delta[0] * 0.2, strike.y + delta[1] * 0.2);
});
byId('strike-reset').addEventListener('click', () => setStrike(0, 0));

let holeIndex = 0, from = { x: 0, z: 0 }, strokes = 0, cards = [], pending, targetPower = 100;
const inRound = () => modeSelect.value === 'round';
const puttingPractice = () => modeSelect.value === 'putting';
const currentHole = () => inRound() ? holes[holeIndex] : holes.find(hole => hole.map === map.value);
const scoreLabel = n => n === 0 ? 'E' : n > 0 ? `+${n}` : String(n);

function setupView() {
  const hole = currentHole();
  const distance = distanceToPin(hole, from);
  const putting = club.value === 'putter';
  const max = maxYards(clubs[club.value], shots[type.value], lie.value, distance);
  const expectedTotal = max * (1 + (putting ? 0 : surfaces[lie.value].roll * shots[type.value].roll));
  targetPower = Math.max(5, Math.min(100, Math.round(100 * distance / expectedTotal)));
  const localWind = windAt(hole, from, Number(aim.value), Number(wind.value));
  const cross = Math.round(localWind.cross), tail = Math.round(localWind.tail);
  const speed = Math.hypot(localWind.cross, localWind.tail);
  const direction = Math.atan2(localWind.cross, localWind.tail) * 180 / Math.PI;
  byId('wind-fill').style.strokeDashoffset = String(100 - Math.min(100, speed * 5));
  const arrow = byId('wind-arrow');
  arrow.style.visibility = speed ? 'visible' : 'hidden';
  arrow.setAttribute('transform', `rotate(${direction})`);
  byId('wind-speed').textContent = `${Math.round(speed)} mph`;
  const compass = ['Tailwind', 'Tail ↗', 'Crosswind →', 'Head ↘', 'Headwind', 'Head ↙', 'Crosswind ←', 'Tail ↖'];
  byId('wind-direction').textContent = putting ? 'Off for putts' : speed ? compass[Math.round((direction + 360) / 45) % 8] : 'Calm';
  byId('strike').disabled = putting || Boolean(pending);
  byId('timing-mark').setAttribute('r', String(42 * targetPower / 100));
  byId('hole-info').textContent = `${inRound() ? `Hole ${holeIndex + 1}/${holes.length} · Par ${hole.par}` : puttingPractice() ? 'Putting practice' : 'Practice'} · ${formatDistance(distance, putting)} to pin`;
  const running = cards.reduce((sum, score, index) => sum + score - holes[index].par, 0);
  byId('round-score').textContent = inRound() ? `${scoreLabel(running)} · ${strokes} ${strokes === 1 ? 'stroke' : 'strokes'}` : '';
  byId('aim-value').textContent = `${Math.abs(aim.value)}°${Number(aim.value) ? (aim.value < 0 ? ' L' : ' R') : ''}`;
  const crossText = cross ? `${Math.abs(cross)} mph ${cross < 0 ? '←' : '→'}` : '';
  const tailText = tail ? `${Math.abs(tail)} mph ${tail < 0 ? 'head' : 'tail'}` : '';
  const windText = putting ? 'Wind off for putts' : [crossText, tailText].filter(Boolean).join(' · ') || 'Calm';
  byId('shot-plan').textContent = `${targetPower}% target · ${windText}`;
  byId('shot-hud').textContent = `${targetPower}% target · 100% full`;
}

function formatDistance(yards, feet = false) {
  const meters = yards * 0.9144;
  return feet ? `${(yards * 3).toFixed(1)} ft · ${meters.toFixed(1)} m` : `${Math.round(yards)} yd · ${meters.toFixed(0)} m`;
}

function configureRange() {
  resetCamera.hidden = true;
  const hole = currentHole();
  range?.configure(hole, surfaces[lie.value], from, club.value === 'putter', Number(aim.value));
  setupView();
}

function resetHole() {
  const hole = currentHole();
  map.value = hole.map;
  lie.value = puttingPractice() ? 'green' : inRound() ? 'fairway' : lie.value;
  from = lie.value === 'green' ? { x: 0, z: -hole.length + 8 } : { x: 0, z: 0 };
  strokes = 0;
  setStrike(0, 0);
  pending = undefined;
  aim.value = 0;
  club.value = lie.value === 'green' ? 'putter' : hole.par === 3 ? 'iron' : 'driver';
  type.value = club.value === 'putter' ? 'putt' : 'normal';
  report.hidden = true;
  setPlayControls(false);
  configureRange();
  setPhase('READY');
}

function setPlayControls(waiting) {
  map.disabled = inRound() || puttingPractice() || waiting;
  lie.disabled = inRound() || puttingPractice() || waiting;
  for (const field of [club, type, wind, aim]) field.disabled = waiting;
  byId('strike').disabled = waiting || club.value === 'putter';
  advance.hidden = !waiting;
}

modeSelect.addEventListener('change', () => {
  finish();
  holeIndex = 0;
  cards = [];
  resetHole();
});
for (const field of [map, lie]) field.addEventListener('change', () => {
  finish();
  resetHole();
});
club.addEventListener('change', () => {
  if (club.value === 'putter') {
    type.value = 'putt';
    if (!inRound() && lie.value !== 'green') {
      lie.value = 'green';
      from = { x: 0, z: -currentHole().length + 8 };
    }
  } else if (type.value === 'putt') type.value = 'normal';
  configureRange();
});
type.addEventListener('change', () => {
  if (type.value === 'putt') {
    club.value = 'putter';
    club.dispatchEvent(new Event('change'));
  } else {
    if (club.value === 'putter') club.value = 'wedge';
    configureRange();
  }
});
wind.addEventListener('change', setupView);
aim.addEventListener('input', configureRange);
advance.addEventListener('click', () => {
  if (!pending) return;
  if (pending.holed) {
    if (++holeIndex === holes.length) {
      holeIndex = 0;
      cards = [];
    }
    resetHole();
  } else {
    from = pending.finish;
    pending = undefined;
    lie.value = lieAt(currentHole(), from);
    if (lie.value === 'green') {
      club.value = 'putter';
      type.value = 'putt';
    } else if (club.value === 'putter') {
      club.value = 'wedge';
      type.value = 'chip';
    }
    aim.value = 0;
    setPlayControls(false);
    configureRange();
    setPhase('READY');
  }
  stick.focus({ preventScroll: true });
});
import('./course.mjs?v=1.8.1').then(({ createRange }) => {
  range = createRange(byId('course'));
  configureRange();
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
  charge.setAttribute('r', String(42 * Math.min(100, power) * remaining / 100));
  powerMeter.classList.toggle('releasing', releasing);
  powerMeter.classList.toggle('overpowered', power > targetPower + 4);
  byId('power').textContent = `${Math.round(power)}%`;
}

function animateMeter(time) {
  if (!swing) return;
  const { power, armed, releasing, remaining } = swing.meter(time);
  meter(power, releasing, releasing ? remaining : 1);
  if (releasing) setPhase('SWING THROUGH');
  else if (armed && power >= targetPower) {
    setPhase(power > targetPower + 4 ? 'PAST TARGET' : 'SWING NOW');
    if (!onTarget) {
      onTarget = true;
      if (mode === 'controller' || mode === 'touch') void pulse(mode === 'controller' ? gamepad : undefined, false);
    }
  } else setPhase(armed ? 'CHARGING' : 'PULL BACK');
  meterFrame = requestAnimationFrame(animateMeter);
}

function begin(input) {
  controls.open = false;
  mode = input;
  onTarget = false;
  swing = trackSwing();
  tracePoints = [[0, 0]];
  cancelAnimationFrame(replayFrame);
  cancelAnimationFrame(meterFrame);
  clearTimeout(reportTimer);
  report.hidden = true;
  pill.hidden = !lastShot;
  meter(0);
  setPhase('PULL BACK');
  meterFrame = requestAnimationFrame(animateMeter);
}

function finish() {
  cancelAnimationFrame(meterFrame);
  if (swing) {
    setPhase('TRY AGAIN');
    if (lastShot) {
      revealReport();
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
  const grades = gradeSwing(result, targetPower);
  const metric = (id, details) => {
    const element = byId(id);
    element.textContent = grades[id];
    element.classList.toggle('off-target', grades[id] !== 'Perfect');
    byId(`${id}-detail`).textContent = details;
  };
  metric('path', degrees(result.path));
  metric('transition', `${result.transition}% · target ${targetPower}%`);
  metric('rhythm', `${result.rhythm} ms · target ${TARGET_RHYTHM}`);
  metric('contact', degrees(result.contact));
  if (mode === 'controller' || mode === 'touch') void pulse(mode === 'controller' ? gamepad : undefined, true);
  const hole = currentHole();
  const shot = playStroke(result, { hole, from, club: clubs[club.value], type: shots[type.value],
    lie: lie.value, aim: Number(aim.value), wind: Number(wind.value), strike });
  lastShot = tracePoints;
  const miss = Math.abs(shot.lateral);
  const side = shot.lateral < 0 ? 'left' : 'right';
  byId('carry').textContent = shot.putting ? '—' : formatDistance(shot.carry);
  byId('total').textContent = formatDistance(shot.total, shot.putting);
  byId('offline').textContent = miss > (shot.putting ? 0.08 : 0.5) ? `${formatDistance(miss, shot.putting)} ${side}` : '—';
  const outcome = byId('outcome');
  const remaining = distanceToPin(hole, shot.finish);
  outcome.textContent = shot.holed ? 'Holed!' : `${formatDistance(remaining, shot.putting || remaining < 13)} left`;
  outcome.classList.toggle('off-target', !shot.holed && miss > 3);
  byId('shot-context').textContent = `${clubs[club.value].name} · ${surfaces[lie.value].name}${!shot.putting && strikeLabel() !== 'Center' ? ` · ${strikeLabel()}` : ''}`;
  resetCamera.hidden = true;
  range?.play(shot, () => { resetCamera.hidden = false; });
  if (inRound()) {
    strokes++;
    pending = shot;
    if (shot.holed) cards.push(strokes);
    const roundComplete = shot.holed && holeIndex === holes.length - 1;
    advance.textContent = roundComplete ? 'Play another round' : shot.holed ? 'Next hole' : 'Play from here';
    setupView();
    if (roundComplete) outcome.textContent = `Round complete · ${cards.join(' / ')} strokes`;
    setPlayControls(true);
  }
  revealReport();
  replayPath();
  setPhase('SHOT COMPLETE');
  cancelAnimationFrame(meterFrame);
  swing = undefined;
  meter(0);
}

stick.addEventListener('pointerdown', event => {
  if (pending || event.button !== 0 || pointer !== undefined || keys.size || drag || controllerSwing) return;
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
  if (pending || pointer !== undefined || drag || controllerSwing || event.repeat) return;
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

let previousButtons = [];
function useControllerButtons() {
  const buttons = gamepad?.buttons ?? [];
  const actions = controllerActions(buttons, previousButtons);
  previousButtons = Array.from(buttons, button => button.pressed);
  if (swing || pointer !== undefined || drag || document.hidden) return;
  if (actions.shape) {
    shapePanel.open = !shapePanel.open;
    if (shapePanel.open) shapePanel.querySelector('summary').focus();
  }
  if (pending) {
    if (actions.advance) advance.click();
    return;
  }
  const change = (select, direction) => {
    if (!direction || select.disabled) return;
    select.selectedIndex = (select.selectedIndex + direction + select.length) % select.length;
    select.dispatchEvent(new Event('change'));
  };
  change(club, actions.club);
  change(type, actions.shot);
}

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
    previousButtons = Array.from(next?.buttons ?? [], button => button.pressed);
    gamepad = next;
    device.textContent = controllerStatus();
  }
  gamepad = next;
  useControllerButtons();
  if (gamepad && !pending && !pointer && !keys.size && !drag && (!swing || controllerSwing)) {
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

resetHole();

// Drag on the course to steer the ground aim cursor.
let aimDrag;
document.querySelector('.range').addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('#pad,button,select,details,.report,.controls')) return;
  aimDrag = { id: event.pointerId, x: event.clientX, aim: Number(aim.value) };
});
document.querySelector('.range').addEventListener('pointermove', event => {
  if (event.pointerId !== aimDrag?.id) return;
  const width = document.querySelector('.range').clientWidth;
  aim.value = String(Math.max(-35, Math.min(35, aimDrag.aim + (event.clientX - aimDrag.x) / width * 70)));
  aim.dispatchEvent(new Event('input'));
});
document.querySelector('.range').addEventListener('pointerup', event => {
  if (event.pointerId === aimDrag?.id) aimDrag = undefined;
});
