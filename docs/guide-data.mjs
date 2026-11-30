const open = 'tee fairway rough heavy fringe';
const offTee = 'fairway rough heavy fringe';
const short = 'fairway rough fringe';
export const lies = {
  tee: 'Tee box', fairway: 'Fairway', rough: 'Light rough', heavy: 'Heavy rough', fringe: 'Fringe',
  bunker: 'Greenside bunker', fbunker: 'Fairway bunker', green: 'Green',
};
export const clubGroups = {
  driver: 'Driver', woods: 'Fairway woods', hybrids: 'Hybrids', long: 'Long irons', mid: 'Mid irons',
  short: 'Short irons', wedges: 'Wedges', putter: 'Putter',
};
const teeShots = 'tee stinger chokedTee';
const full = 'approach chokedApp';
const recovery = 'punch chokedPunch';
const bag = {
  driver: `${teeShots} power deck`, woods: `${teeShots} ${full} ${recovery}`, hybrids: `${teeShots} ${full} knock ${recovery}`,
  long: `${teeShots} ${full} knock ${recovery} powerPick`, mid: `${teeShots} ${full} knock ${recovery} recovery chip bump powerPick`,
  short: `${teeShots} ${full} pitch runner ${recovery} recovery chip bump powerPick`,
  wedges: `${full} pitch spinner runner recovery flop superFlop chip bump splash pick blast`, putter: 'putt tap lag texas',
};

// Relative height, carry and rollout describe the diagram, not in-game yardage.
const shots = {
  tee: ['Tee Shot', 'A full swing from a tee to get the most distance out of the selected club.', 'tee', 3, .75, .15],
  power: ['Power Drive', 'Extra power off the tee trades accuracy for distance.', 'tee', 3, .85, .12],
  stinger: ['Stinger', 'Starts low, climbs late and rolls out. Useful under the wind.', 'tee', 1.2, .6, .3],
  chokedTee: ['Choked Tee Shot', 'Grip down for a full swing with a little less carry.', 'tee', 3, .55, .12],
  deck: ['Off the Deck', 'A risky driver shot directly from the fairway, without a tee.', 'fairway', 2, .72, .15],
  approach: ['Approach', 'The standard full swing toward the green with a club other than the driver.', open, 3.4, .72, .08],
  chokedApp: ['Choked Approach', 'Grip down for a full approach with slightly less carry.', open, 3.2, .55, .08],
  knock: ['Knock Down', 'A low full swing with added spin to reduce rollout.', 'fairway rough', 1.4, .65, .04],
  pitch: ['Pitch', 'A three-quarter swing for a target inside full-swing range.', offTee, 3.2, .5, .1],
  spinner: ['Spinner', 'A higher, spinning pitch that lands softly and rolls very little.', 'fairway rough', 4, .52, 0],
  runner: ['Runner', 'A low, low-spin pitch that runs after landing.', offTee, 1.8, .35, .35],
  recovery: ['Recovery', 'A forgiving swing to get back in play from heavy rough.', 'heavy', 2.6, .5, .15],
  punch: ['Punch', 'A low, reduced-power shot that can pass under branches and run out.', open, 1, .45, .3],
  chokedPunch: ['Choked Punch', 'Grip down to shorten a punch without raising the flight.', open, 1, .35, .25],
  flop: ['Flop', 'A high, short shot that lands softly with some rollout.', offTee, 4.4, .42, .12],
  superFlop: ['Super Flop', 'A steep, very short shot for clearing an obstacle and stopping quickly.', short, 5.2, .3, .02],
  splash: ['Splash', 'A high, standard greenside bunker escape with a bit of rollout.', 'bunker', 3.6, .48, .1],
  pick: ['Pick', 'A demanding clean strike from a bunker that lands softly and barely rolls.', 'bunker', 3.6, .5, 0],
  powerPick: ['Power Pick', 'A stronger fairway bunker shot with controlled height, spin and rollout.', 'fbunker', 3.2, .72, .08],
  blast: ['Blast', 'A forgiving, lower bunker escape with plenty of rollout.', 'bunker', 2, .35, .35],
  chip: ['Chip', 'A short game shot with a brief flight followed by a longer roll.', offTee, 1.4, .22, .45],
  bump: ['Bump n’ Run', 'A low chip that lands early and rolls a long way.', short, .9, .16, .55],
  putt: ['Putt', 'The standard putting stroke on the green.', 'green', 0, 0, .55],
  tap: ['Tap In', 'A very short finishing putt when the game offers it near the cup.', 'green', 0, 0, .12],
  lag: ['Lag Putt', 'A long putt that prioritizes getting close over holing it.', 'green', 0, 0, .78],
  texas: ['Texas Wedge', 'A firm stroke with the putter from short grass off the green.', 'fringe fairway', 0, 0, .7],
};

export const catalog = Object.entries(shots).map(([id, [name, description, surfaces, height, carry, roll]]) => ({
  id, name, description, lies: surfaces.split(' '), height, carry, roll,
  clubs: Object.keys(bag).filter(group => bag[group].split(' ').includes(id)),
}));

const goals = {
  distance: ['More distance', 'power deck powerPick tee approach stinger'],
  low: ['Stay low', 'stinger punch chokedPunch knock runner bump blast chip'],
  clear: ['Clear an obstacle', 'superFlop flop splash pick spinner pitch approach'],
  stop: ['Stop quickly', 'superFlop spinner pick flop knock pitch splash'],
  run: ['Get more roll', 'bump runner texas chip blast stinger punch'],
  safe: ['Play safe', 'recovery blast splash chokedTee chokedApp chokedPunch chip approach punch'],
  close: ['Near the cup', 'tap putt'],
  standard: ['Mid-range putt', 'putt'],
  far: ['Get it close from far away', 'lag putt'],
};
export function goalsFor(lie) {
  const ids = lie === 'green' ? ['close', 'standard', 'far'] : Object.keys(goals).slice(0, 6);
  return ids.map(id => [id, goals[id][0]]);
}
export function shotsFor(club, lie) {
  return catalog.filter(shot => (!club || shot.clubs.includes(club)) && (!lie || shot.lies.includes(lie)));
}
export function recommendations(lie, goal) {
  const options = shotsFor('', lie);
  return (goals[goal]?.[1] ?? '').split(' ').map(id => options.find(shot => shot.id === id)).filter(Boolean).slice(0, 3);
}

export const shapingPresets = {
  neutral: ['Neutral', 0, 0, 0], fast: ['Fast green', 0, .35, .8], wind: ['Into the wind', 0, -.7, 0],
  downhill: ['Downhill fairway', 0, -.15, -.8], obstacle: ['Clear an obstacle', 0, 1, .2],
  right: ['Dogleg right', -.8, 0, 0], left: ['Dogleg left', .8, 0, 0],
};
export function shapingModel(shape, loft, spin) {
  const height = (.45 + .55 * (loft + 1) / 2) * (1 - .18 * Math.max(0, -spin) + .1 * Math.max(0, spin));
  const carry = .80 - .20 * (loft + 1) / 2 - .10 * Math.max(0, -spin);
  const roll = .25 - .32 * spin - .12 * loft;
  return { height, carry, roll, curve: -shape };
}
