import { aimAngle, aimPower, dragTarget, stickTarget } from './aim.mjs?v=2.5';
import { clubs, distanceToPin, holes, lieAt, planShot, playStroke, recommendShot, shots, windAt } from './golf.mjs?v=2.5';
import { controllerActions, pulse, readStick, rightStick } from './controller.mjs?v=2.5';
import { clampStick, contactDepth, gradeSwing, surfaces, TARGET_RHYTHM, trackSwing } from './swing.mjs?v=2.5';
import { layoutFor } from './terrain.mjs?v=2.5';
import { setupGuide } from './guide.mjs?v=2.5';

const byId = id => document.getElementById(id);
function setIconAction(button, icon, label) {
  button.querySelector('use').setAttribute('href', `vendor/lucide.svg#${icon}`);
  button.setAttribute('aria-label', label);
  button.title = label;
}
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
  event.stopPropagation();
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
for (const [key, item] of Object.entries(clubs)) {
  if (club.lastElementChild?.label !== item.group) {
    const group = document.createElement('optgroup');
    group.label = item.group;
    club.append(group);
  }
  club.lastElementChild.append(new Option(item.name, key));
}
for (const [key, shot] of Object.entries(shots)) type.add(new Option(shot.name, key));
const powerMeter = byId('power-meter');
const shapeButton = byId('shape');
const shapePanel = byId('shape-panel');
function toggleShape(open) {
  shapePanel.hidden = !open;
  shapeButton.setAttribute('aria-expanded', String(open));
}
shapeButton.addEventListener('click', () => toggleShape(shapePanel.hidden));
shapePanel.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || shapePanel.hidden) return;
  event.stopPropagation();
  toggleShape(false);
  shapeButton.focus();
});
const pill = byId('shot-pill');
const closeReport = byId('close-report');
const restartDialog = byId('restart-round');
const guideDialog = byId('shot-guide');
const modalOpen = () => restartDialog.open || guideDialog.open;
const newRound = byId('new-round');
let reportTimer;
function hideReport() {
  const restoreFocus = report.contains(document.activeElement);
  clearTimeout(reportTimer);
  report.hidden = true;
  pill.hidden = !lastShot;
  if (restoreFocus && !pill.hidden) pill.focus({ preventScroll: true });
}
function revealReport() {
  clearTimeout(reportTimer);
  report.hidden = false;
  pill.hidden = true;
  reportTimer = setTimeout(hideReport, 7000);
}
closeReport.addEventListener('click', hideReport);
pill.addEventListener('click', () => {
  revealReport();
  replayPath(false);
  closeReport.focus({ preventScroll: true });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !report.hidden && !modalOpen()) hideReport();
});
const resetCamera = byId('reset-camera');
const fullPath = byId('full-path');
const shotLive = byId('shot-live');
fullPath.addEventListener('click', () => { if (range?.frameShot()) resetCamera.hidden = false; });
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
function setStrike(x, y, updateAim = true) {
  strike = clampStick(x, y);
  const dot = byId('strike-dot');
  dot.style.left = `${50 + 42 * strike.x}%`;
  dot.style.top = `${50 + 42 * strike.y}%`;
  byId('strike-label').textContent = strikeLabel();
  strikeBall.setAttribute('aria-label', `Ball strike: ${strikeLabel()}`);
  if (updateAim && club.value && !pending) refreshAim();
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
setupGuide(guideDialog, byId('open-guide'), () => {
  if (lie.value === 'sand') return distanceToPin(currentHole(), from) > 55 ? 'fbunker' : 'bunker';
  if (lie.value === 'rough') return 'heavy';
  if (lie.value === 'fairway' && !from.x && !from.z) return 'tee';
  return lie.value;
});
guideDialog.addEventListener('close', () => {
  controllerSwing = controllerArmed = false;
  finish();
});
const scoreLabel = n => n === 0 ? 'E' : n > 0 ? `+${n}` : String(n);

const powerInput = byId('aim-power');
const aimSurface = byId('aim-surface');
let manualPower, aimDrag, aimStickTime;
const setupForShot = () => ({ hole: currentHole(), from, club: clubs[club.value], type: shots[type.value],
  lie: lie.value, aim: Number(aim.value), wind: Number(wind.value), strike });

function updateWind({ hole, from, aim, wind }, putting) {
  const { cross, tail } = windAt(hole, from, aim, wind);
  const speed = Math.hypot(cross, tail);
  const direction = Math.atan2(cross, tail) * 180 / Math.PI;
  byId('wind-fill').style.strokeDashoffset = String(100 - Math.min(100, speed * 5));
  const arrow = byId('wind-arrow');
  arrow.style.visibility = speed ? 'visible' : 'hidden';
  arrow.setAttribute('transform', `rotate(${direction})`);
  byId('wind-speed').textContent = putting ? 'Putting' : `${Math.round(speed)} mph`;
  const compass = ['Tailwind', 'Tail ↗', 'Crosswind →', 'Head ↘', 'Headwind', 'Head ↙', 'Crosswind ←', 'Tail ↖'];
  byId('wind-direction').textContent = putting ? 'Off for putts' : speed ? compass[Math.round((direction + 360) / 45) % 8] : 'Calm';
}

function acceptanceArc(window) {
  const r = 80 * contactDepth;
  const angle = window * Math.PI / 180;
  const x = (r * Math.sin(angle)).toFixed(2);
  const y = (-r * Math.cos(angle)).toFixed(2);
  return `M-${x},${y} A${r},${r} 0 0 1 ${x},${y}`;
}

function refreshAim() {
  const setup = setupForShot();
  const { power, shot } = planShot(setup, manualPower);
  const { bearing } = windAt(setup.hole, from, setup.aim, setup.wind);
  const surface = surfaces[setup.lie];
  const angle = Math.round(setup.aim);
  targetPower = power;
  powerInput.value = power;
  byId('aim-value').textContent = angle ? `${Math.abs(angle)}° ${angle < 0 ? 'L' : 'R'}` : 'Straight';
  byId('aim-power-value').textContent = `${power}%`;
  byId('timing-mark').setAttribute('r', String(42 * power / 100));
  const distance = shot.putting ? `${(shot.total * 3).toFixed(1)} ft` : `${Math.round(shot.total)} yd`;
  byId('shot-hud').textContent = distance;
  byId('shot-meta').textContent = shot.water ? 'Water hazard' : `${(shot.total * .9144).toFixed(shot.putting ? 1 : 0)} m`;
  byId('shot-meta').classList.toggle('off-target', shot.water);
  const lieName = inRound() && !from.x && !from.z ? 'Tee box' : surface.name;
  byId('lie-hud').textContent = shot.putting ? lieName : `${lieName} · ${Math.round(surface.carry * 100)}% carry`;
  byId('target-power').textContent = `${power}%`;
  byId('acceptance-zone').setAttribute('d', `${acceptanceArc(surface.window)} L0,0 Z`);
  byId('acceptance').setAttribute('d', acceptanceArc(surface.window));
  stick.setAttribute('aria-description', `Swing acceptance: plus or minus ${surface.window} degrees.`);
  updateWind(setup, shot.putting);
  if (range && !pending) {
    range.setAim(bearing, shot, distance);
    resetCamera.hidden = true;
    shotLive.hidden = true;
  }
}

function applyAim({ angle, power }) {
  const previousAngle = Number(aim.value);
  aim.value = aimAngle(angle);
  if (power !== undefined) manualPower = aimPower(power);
  if (previousAngle !== Number(aim.value) || power !== undefined) {
    refreshAim();
  }
}

function setupView() {
  const hole = currentHole();
  const putting = club.value === 'putter';
  const distance = distanceToPin(hole, from);
  byId('strike').disabled = putting || Boolean(pending);
  shapeButton.disabled = putting || Boolean(pending);
  if (shapeButton.disabled) toggleShape(false);
  byId('hole-info').textContent = inRound() ? `Hole ${holeIndex + 1} / ${holes.length}` : puttingPractice() ? 'Putting practice' : 'Practice';
  byId('course-name').textContent = hole.name;
  byId('par').textContent = `Par ${hole.par}`;
  byId('pin-distance').textContent = `${(distance * .9144).toFixed(putting ? 1 : 0)} m to pin`;
  const running = cards.reduce((sum, score, index) => sum + score - holes[index].par, 0);
  byId('round-score').textContent = inRound() ? `${scoreLabel(running)} · ${strokes} ${strokes === 1 ? 'stroke' : 'strokes'}` : '';
  if (!pending) refreshAim();
}

function formatDistance(yards, feet = false) {
  const meters = yards * 0.9144;
  return feet ? `${(yards * 3).toFixed(1)} ft · ${meters.toFixed(1)} m` : `${Math.round(yards)} yd · ${meters.toFixed(0)} m`;
}

function configureRange() {
  resetCamera.hidden = true;
  shotLive.hidden = true;
  fullPath.hidden = true;
  const hole = currentHole();
  range?.configure(hole, from, club.value === 'putter');
  setupView();
}

function presetRoundShot() {
  lie.value = lieAt(currentHole(), from);
  const pick = recommendShot(setupForShot());
  club.value = pick.club;
  type.value = pick.type;
  aim.value = pick.aim;
}

function resetHole() {
  const hole = currentHole();
  map.value = hole.map;
  lie.value = puttingPractice() ? 'green' : inRound() ? 'fairway' : lie.value;
  from = { x: 0, z: 0 };
  if (lie.value === 'green') from.z = -hole.length + 8;
  if (lie.value === 'sand') {
    const { x, z } = layoutFor(hole).bunkers[0];
    from = { x, z };
  }
  if (lie.value === 'rough') {
    for (let x = 4; x < 120; x += 4) {
      const point = { x: -x, z: 0 };
      if (lieAt(hole, point) !== 'rough') continue;
      from = point;
      break;
    }
  }
  strokes = 0;
  pending = undefined;
  aim.value = 0;
  manualPower = undefined;
  club.value = lie.value === 'green' ? 'putter' : hole.par === 3 ? 'iron' : 'driver';
  type.value = club.value === 'putter' ? 'putt' : 'normal';
  setStrike(0, 0, false);
  if (inRound()) presetRoundShot();
  lastShot = undefined;
  hideReport();
  setPlayControls(false);
  configureRange();
  setPhase('READY');
}

function setPlayControls(waiting) {
  map.disabled = inRound() || waiting;
  shapeButton.disabled = waiting || club.value === 'putter';
  lie.disabled = inRound() || puttingPractice() || waiting;
  for (const field of [wind, aim, powerInput, byId('auto-aim')]) field.disabled = waiting;
  club.disabled = type.disabled = waiting || puttingPractice();
  byId('strike').disabled = waiting || club.value === 'putter';
  advance.hidden = !waiting;
}

modeSelect.addEventListener('change', () => {
  finish();
  holeIndex = 0;
  cards = [];
  if (!puttingPractice() && lie.disabled) lie.value = 'fairway';
  resetHole();
});
function startRound() {
  controls.open = false;
  modeSelect.value = 'round';
  modeSelect.dispatchEvent(new Event('change'));
  stick.focus({ preventScroll: true });
}
newRound.addEventListener('click', () => {
  if (inRound() && (strokes || cards.length)) {
    restartDialog.returnValue = '';
    restartDialog.showModal();
  } else startRound();
});
restartDialog.addEventListener('close', () => {
  if (restartDialog.returnValue === 'restart') startRound();
});
for (const field of [map, lie]) field.addEventListener('change', () => {
  finish();
  resetHole();
});
club.addEventListener('change', () => {
  if (club.value === 'putter') {
    type.value = 'putt';
    manualPower = undefined;
    if (!inRound() && lie.value !== 'green') {
      lie.value = 'green';
      from = { x: 0, z: -currentHole().length + 8 };
    }
  } else if (type.value === 'putt') { type.value = 'normal'; manualPower = undefined; }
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
wind.addEventListener('change', refreshAim);
aim.addEventListener('input', refreshAim);
powerInput.addEventListener('input', () => applyAim({ angle: Number(aim.value), power: Number(powerInput.value) }));
byId('auto-aim').addEventListener('click', () => { manualPower = undefined; aim.value = 0; refreshAim(); });
advance.addEventListener('click', () => {
  if (!pending) return;
  hideReport();
  if (pending.holed) {
    if (++holeIndex === holes.length) {
      holeIndex = 0;
      cards = [];
    }
    resetHole();
  } else {
    if (!pending.water) from = pending.finish;
    pending = undefined;
    aim.value = 0;
    manualPower = undefined;
    setStrike(0, 0, false);
    presetRoundShot();
    setPlayControls(false);
    configureRange();
    setPhase('READY');
  }
  stick.focus({ preventScroll: true });
});
import('./course.mjs?v=2.5').then(({ createRange }) => {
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
  toggleShape(false);
  shotLive.hidden = true;
  refreshAim();
  stick.classList.remove('outside-arc');
  mode = input;
  onTarget = false;
  swing = trackSwing();
  tracePoints = [[0, 0]];
  cancelAnimationFrame(replayFrame);
  cancelAnimationFrame(meterFrame);
  hideReport();
  meter(0);
  setPhase('PULL BACK');
  meterFrame = requestAnimationFrame(animateMeter);
}

function finish() {
  cancelAnimationFrame(meterFrame);
  if (swing) setPhase('TRY AGAIN');
  swing = undefined;
  meter(0);
  thumb.style.transform = '';
  stick.classList.remove('outside-arc');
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
  const tolerance = surfaces[lie.value].window;
  stick.classList.toggle('outside-arc', point.y < -.45 && Math.abs(point.x) > -point.y * Math.tan(tolerance * Math.PI / 180));
  const next = [Math.round(80 * point.x), Math.round(80 * point.y)];
  if (tracePoints.length > 360) tracePoints = tracePoints.filter((_, i) => i % 2 === 0);
  if (tracePoints.at(-1).some((value, i) => value !== next[i])) tracePoints.push(next);
  if (!result) return;
  const degrees = n => `${Math.abs(n)}°${n ? (n < 0 ? ' L' : ' R') : ''}`;
  const grades = gradeSwing(result, targetPower, lie.value);
  const metric = (id, details) => {
    const element = byId(id);
    const { label, quality } = grades[id];
    element.textContent = label;
    element.parentElement.dataset.quality = quality;
    byId(`${id}-detail`).textContent = details;
  };
  metric('path', degrees(result.path));
  metric('transition', `${result.transition}% · target ${targetPower}%`);
  metric('rhythm', `${result.rhythm} ms · target ${TARGET_RHYTHM}`);
  metric('contact', degrees(result.contact));
  if (mode === 'controller' || mode === 'touch') void pulse(mode === 'controller' ? gamepad : undefined, true);
  const hole = currentHole();
  const origin = from;
  const shot = playStroke(result, setupForShot());
  const replayArc = byId('replay-acceptance');
  replayArc.setAttribute('d', acceptanceArc(tolerance));
  replayArc.classList.toggle('outside-arc', shot.mishit);
  lastShot = tracePoints;
  const miss = Math.abs(shot.lateral);
  const side = shot.lateral < 0 ? 'left' : 'right';
  byId('carry').textContent = shot.putting ? '—' : formatDistance(shot.carry);
  byId('total').textContent = formatDistance(shot.total, shot.putting);
  byId('offline').textContent = miss > (shot.putting ? 0.08 : 0.5) ? `${formatDistance(miss, shot.putting)} ${side}` : '—';
  const outcome = byId('outcome');
  const remaining = distanceToPin(hole, shot.finish);
  if (shot.holed) outcome.textContent = 'Holed!';
  else if (shot.water) outcome.textContent = inRound() ? 'Water hazard · +1 stroke' : 'Water hazard';
  else outcome.textContent = `${formatDistance(remaining, shot.putting || remaining < 13)} left`;
  outcome.classList.toggle('off-target', shot.water || (!shot.holed && miss > 3));
  const contactLabel = shot.mishit ? 'Outside swing arc' : strikeLabel();
  const detail = shot.mishit || (!shot.putting && contactLabel !== 'Center') ? ` · ${contactLabel}` : '';
  byId('shot-context').textContent = `${clubs[club.value].name} · ${surfaces[lie.value].name}${detail}`;
  resetCamera.hidden = true;
  fullPath.hidden = !range;
  const updateDistance = point => {
    shotLive.hidden = false;
    const readout = `${formatDistance(Math.hypot(point.x - origin.x, point.z - origin.z), shot.putting)} from start · ${formatDistance(distanceToPin(hole, point), shot.putting)} to pin`;
    if (shotLive.textContent !== readout) shotLive.textContent = readout;
  };
  if (range) range.play(shot, () => { resetCamera.hidden = false; }, updateDistance);
  else updateDistance(shot.finish);
  if (inRound()) {
    strokes += shot.water ? 2 : 1;
    pending = shot;
    if (shot.holed) cards.push(strokes);
    const roundComplete = shot.holed && holeIndex === holes.length - 1;
    if (roundComplete) setIconAction(advance, 'flag', 'Play another round (Cross / X)');
    else if (shot.holed) setIconAction(advance, 'flag-triangle-right', 'Next hole (Cross / X)');
    else if (shot.water) setIconAction(advance, 'rotate-ccw', 'Replay from previous lie (Cross / X)');
    else setIconAction(advance, 'arrow-right', 'Play from here (Cross / X)');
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
  if (aimDrag || pending || event.button !== 0 || pointer !== undefined || keys.size || drag || controllerSwing) return;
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
  setIconAction(lock, locked ? 'lock' : 'lock-open', locked ? 'Unlock swing stick' : 'Lock swing stick');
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
  if (swing || pointer !== undefined || drag || modalOpen() || document.hidden) return;
  if (actions.shape && !shapeButton.disabled) toggleShape(shapePanel.hidden);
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
  requestAnimationFrame(pollController);
  useControllerButtons();
  if (modalOpen()) return;
  useAimStick(time);
  if (gamepad && !aimDrag && !pending && !pointer && !keys.size && !drag && (!swing || controllerSwing)) {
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

function useAimStick(time) {
  const seconds = Math.min(0.04, (time - (aimStickTime ?? time)) / 1000);
  aimStickTime = time;
  if (!gamepad || pending || swing || pointer !== undefined || drag || aimDrag || controls.open || document.hidden) return;
  const point = readStick(gamepad, 0, 0.18);
  if (!point.x && !point.y) return;
  if (!shapePanel.hidden) {
    if (!byId('strike').disabled) setStrike(strike.x + point.x * seconds * 1.7, strike.y + point.y * seconds * 1.7);
    return;
  }
  const target = stickTarget({ angle: Number(aim.value), power: manualPower ?? targetPower }, point, seconds);
  applyAim({ angle: target.angle, power: point.y ? target.power : undefined });
}

aimSurface.addEventListener('pointerdown', event => {
  if (event.button !== 0 || aimDrag || pending || swing || pointer !== undefined || drag) return;
  aimDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, angle: Number(aim.value), power: manualPower ?? targetPower };
  aimSurface.setPointerCapture(event.pointerId);
});
aimSurface.addEventListener('pointermove', event => {
  if (event.pointerId !== aimDrag?.id) return;
  const dy = event.clientY - aimDrag.y;
  const target = dragTarget(aimDrag, event.clientX - aimDrag.x, dy, aimSurface.clientWidth, Math.min(480, aimSurface.clientHeight));
  aimDrag.vertical ||= Math.abs(dy) > 6;
  applyAim({ angle: target.angle, power: aimDrag.vertical ? target.power : undefined });
});
aimSurface.addEventListener('lostpointercapture', event => {
  if (event.pointerId === aimDrag?.id) aimDrag = undefined;
});
