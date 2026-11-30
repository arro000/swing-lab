import { clubGroups, goalsFor, lies, recommendations, shapingModel, shapingPresets, shotsFor } from './guide-data.mjs?v=2.5';

const options = entries => entries.map(([id, label]) => new Option(label, id));
const svgNS = 'http://www.w3.org/2000/svg';
function svg(name, attributes) {
  const node = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}
function chart(label) {
  return svg('svg', { class: 'guide-flight', viewBox: '0 0 240 86', role: 'img', 'aria-label': label });
}
const path = (style, d) => svg('path', { class: `guide-${style}`, d });
const ball = (cx, cy, r) => svg('circle', { class: 'guide-ball', cx, cy, r });

function trajectory({ id, height, carry, roll }, animated = false) {
  const x = 16 + carry * 160, end = x + roll * 124;
  const peak = 72 - height * 80;
  const bend = id === 'stinger' ? `C${(x + 16) / 2} 71 ${x - 12} ${peak - 8}` : `Q${(x + 16) / 2} ${peak}`;
  const flight = `M16 72 ${bend} ${x} 72`;
  const route = `${carry ? flight : 'M16 72'} L${end} 72`;
  const diagram = chart('Relative ball flight and rollout');
  diagram.append(path('ground', 'M8 75H232'));
  if (carry) diagram.append(path('carry', flight));
  diagram.append(path('roll', `M${x} 72H${end}`), ball(16, 72, 3), ball(end, 72, 2));
  if (animated) {
    const moving = svg('circle', { class: 'guide-ball', r: 4, visibility: 'hidden' });
    moving.append(svg('set', { attributeName: 'visibility', to: 'visible', begin: 'indefinite', dur: '1.65s' }),
      svg('animateMotion', { path: route, dur: '1.65s', begin: 'indefinite' }));
    diagram.append(moving);
  }
  return diagram;
}

function shotCard(template, shot, rank, animated) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.querySelector('h3').textContent = rank ? `${rank}. ${shot.name}` : shot.name;
  const play = card.querySelector('button');
  play.title = `Animate ${shot.name}`;
  play.setAttribute('aria-label', play.title);
  play.hidden = !animated;
  card.querySelector('.guide-diagram').append(trajectory({ ...shot, height: shot.height / 5.2 }, animated));
  card.querySelector('p').textContent = shot.description;
  const [clubs, surfaces] = card.querySelectorAll('dd');
  clubs.textContent = shot.clubs.map(id => clubGroups[id]).join(', ');
  surfaces.textContent = shot.lies.map(id => lies[id]).join(', ');
  return card;
}

export function setupGuide(dialog, opener, currentLie) {
  const get = id => dialog.querySelector(`#${id}`);
  const section = get('guide-section');
  const recLie = get('guide-rec-lie'), goal = get('guide-goal');
  const club = get('guide-club'), lie = get('guide-lie'), cards = get('guide-cards');
  const body = get('guide-body');
  const platform = get('guide-platform'), preset = get('guide-preset');
  const controls = ['guide-shape', 'guide-loft', 'guide-spin'].map(get);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const template = get('guide-card-template');
  recLie.append(...options(Object.entries(lies)));
  club.append(...options(Object.entries(clubGroups)));
  lie.append(...options(Object.entries(lies)));
  preset.append(...options(Object.entries(shapingPresets).map(([id, [label]]) => [id, label])));

  preset.value = 'neutral';

  function renderCards() {
    const guided = section.value === 'recommended';
    const shots = guided ? recommendations(recLie.value, goal.value) : shotsFor(club.value, lie.value);
    get('guide-count').textContent = `${shots.length} ${shots.length === 1 ? 'shot' : 'shots'}`;
    cards.replaceChildren(...shots.map((shot, i) => shotCard(template, shot, guided && i + 1, !reduceMotion.matches)));
    get('guide-empty').hidden = shots.length > 0;
  }
  function configureGoals() {
    const previous = goal.value;
    const next = goalsFor(recLie.value);
    goal.replaceChildren(...options(next));
    goal.value = next.some(([id]) => id === previous) ? previous : next[0][0];
  }
  function renderShaping() {
    const [shape, loft, spin] = controls.map(control => Number(control.value));
    const model = shapingModel(shape, loft, spin);
    get('guide-shape-value').textContent = shape > .15 ? 'Draw' : shape < -.15 ? 'Fade' : 'Straight';
    get('guide-loft-value').textContent = loft > .35 ? 'High' : loft < -.35 ? 'Low' : 'Medium';
    get('guide-spin-value').textContent = spin > .15 ? 'Backspin' : spin < -.15 ? 'Topspin' : 'Neutral';
    get('guide-roll').textContent = model.roll < -.02 ? 'Checks back' : model.roll < .1 ? 'Short' : model.roll < .3 ? 'Moderate' : 'Long';
    get('guide-side').replaceChildren(trajectory(model));
    const top = chart('Relative curve viewed from above');
    top.append(path('ground', 'M8 43H232'), path('carry', `M16 43 Q116 ${43 + model.curve * 70} 222 43`),
      ball(16, 43, 3), ball(222, 43, 2));
    get('guide-top').replaceChildren(top);
  }
  function renderPlatform() {
    const instructions = {
      ps: 'Hold L1 before the swing. Use the left stick for shape and loft, and the right stick for spin.',
      xbox: 'Hold LB before the swing. Use the left stick for shape and loft, and the right stick for spin.',
      pc: 'Hold Shift before the swing. Use left mouse drag for shape and loft, and right mouse drag for spin.',
    };
    get('guide-input-tip').textContent = instructions[platform.value];
  }
  function selectSection() {
    const shaping = section.value === 'shaping';
    get('guide-recommend').hidden = section.value !== 'recommended';
    get('guide-filter').hidden = section.value !== 'catalog';
    cards.hidden = get('guide-count').hidden = shaping;
    get('guide-shaping').hidden = !shaping;
    if (shaping) { get('guide-empty').hidden = true; cards.replaceChildren(); renderShaping(); }
    else renderCards();
  }
  opener.addEventListener('click', () => {
    if (!dialog.open) {
      recLie.value = currentLie() || 'fairway';
      configureGoals();
      selectSection();
      body.scrollTop = 0;
      dialog.showModal();
    }
  });
  section.addEventListener('change', () => { body.scrollTop = 0; selectSection(); });
  recLie.addEventListener('change', () => { configureGoals(); renderCards(); });
  for (const field of [goal, club, lie]) field.addEventListener('change', renderCards);
  cards.addEventListener('click', event => {
    const card = event.target.closest('.guide-play')?.closest('.guide-card');
    if (!card || reduceMotion.matches) return;
    card.querySelector('set').beginElement();
    card.querySelector('animateMotion').beginElement();
  });
  platform.addEventListener('change', renderPlatform);
  preset.addEventListener('change', () => {
    const choice = shapingPresets[preset.value];
    if (!choice) return;
    controls.forEach((input, i) => { input.value = choice[i + 1]; });
    renderShaping();
  });
  for (const input of controls) input.addEventListener('input', () => { preset.value = ''; renderShaping(); });
  renderPlatform();
}
