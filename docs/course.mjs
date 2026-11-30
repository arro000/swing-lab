import * as THREE from './vendor/three.module.min.js';

const maps = {
  pines: { sky: 0xaad1e8, rough: 0x56764d, stripe: [0x8cad65, 0x80a35c], sand: 0xe8d5a7, seed: 739, width: 29, trees: 144 },
  dunes: { sky: 0x96c9e2, rough: 0xb7a978, stripe: [0x8fa758, 0x81994d], sand: 0xe9d4a1, seed: 117, width: 34, trees: 36 },
  desert: { sky: 0xf2c596, rough: 0xb07049, stripe: [0x8d9c58, 0x7e9051], sand: 0xeeb979, seed: 381, width: 23, trees: 48 },
};

export function createRange(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xaad1e8);
  scene.fog = new THREE.Fog(0xc5ddeb, 230, 735);
  const camera = new THREE.PerspectiveCamera(47, 1, 0.12, 950);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  scene.add(new THREE.HemisphereLight(0xfff9ed, 0x6d8262, 2.3));
  const sun = new THREE.DirectionalLight(0xffe5bd, 2);
  sun.position.set(-50, 75, -35);
  scene.add(sun);

  function mesh(geometry, color, x, y, z, flat = false, parent = scene) {
    const Material = flat ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial;
    const object = new THREE.Mesh(geometry, new Material({ color }));
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }
  function turf(geometry, color, x, y, z, parent) {
    const patch = mesh(geometry, color, x, y, z, true, parent);
    patch.rotation.x = -Math.PI / 2;
    return patch;
  }
  const disc = new THREE.CircleGeometry(1, 48);
  const tee = turf(disc, 0xa6c776, 0, 0.085, 0);
  tee.scale.set(6, 5, 1);
  const pole = mesh(new THREE.CylinderGeometry(0.13, 0.13, 6.4, 8), 0xf8fbff, 0, 3.2, -145, true);
  const flag = mesh(new THREE.PlaneGeometry(3.6, 2), 0xe85443, 1.8, 5.35, -145, true);
  const terrainCache = new Map();
  let terrain, view;
  const cup = turf(disc, 0x152620, 0, 0.134, -145);
  cup.scale.set(0.30, 0.30, 1);
  const aimMarker = new THREE.Group();
  const aimRing = mesh(new THREE.RingGeometry(1.4, 1.8, 32), 0xffe076, 0, 0.17, 0, true, aimMarker);
  aimRing.rotation.x = -Math.PI / 2;
  mesh(new THREE.ConeGeometry(0.28, 1.5, 10), 0xffe076, 0, 0.75, 0, true, aimMarker);
  scene.add(aimMarker);
  const slopeGrid = new THREE.Group();
  const grid = new THREE.GridHelper(20, 10, 0xf4fbe4, 0xf4fbe4);
  grid.material.transparent = true;
  grid.material.opacity = 0.29;
  slopeGrid.add(grid);
  const flow = new THREE.Group();
  const downhill = new THREE.Vector3();
  const bead = new THREE.SphereGeometry(0.095, 8, 6);
  const beadMaterial = new THREE.MeshBasicMaterial({ color: 0xffed91 });
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const dot = new THREE.Mesh(bead, beadMaterial);
    dot.userData.anchor = new THREE.Vector3(i * 2, 0.08, j * 2);
    dot.position.copy(dot.userData.anchor);
    flow.add(dot);
  }
  slopeGrid.add(flow);
  slopeGrid.visible = false;
  scene.add(slopeGrid);

  function buildTerrain(key, config) {
    const group = new THREE.Group();
    const patch = (geometry, color, x, y, z) => turf(geometry, color, x, y, z, group);
    patch(new THREE.PlaneGeometry(1000, 850), config.rough, 0, 0, -220);
    patch(disc, config.stripe[0], 0, 0.04, -92).scale.set(config.width, 116, 1);
    const stripe = new THREE.PlaneGeometry(1, 4);
    for (let i = 0; i < 37; i++) {
      const z = 16 - i * 6;
      const width = 2 * config.width * Math.sqrt(1 - ((z + 90) / 116) ** 2);
      if (width > 0) patch(stripe, config.stripe[i % 2], 0, 0.06, z).scale.x = width;
    }
    const green = patch(disc, 0xadd179, 0, 0.128, -145);
    group.userData.green = green;
    patch(disc, config.sand, -config.width * 0.72, 0.11, -130).scale.set(7, 8, 1);
    patch(disc, config.sand, config.width * 0.8, 0.11, -151).scale.set(7, 10, 1);
    if (key === 'dunes') patch(disc, 0x39879b, 105, 0.07, -116).scale.set(70, 96, 1);

    let seed = config.seed;
    const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    const trees = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshLambertMaterial(), config.trees);
    const transform = new THREE.Object3D();
    for (let i = 0; i < trees.count; i++) {
      const sign = i % 2 && key !== 'dunes' ? 1 : -1;
      const z = -20 - random() * 270;
      const x = sign * (config.width + 4 + random() * 63);
      const size = 2 + random() * 5;
      transform.position.set(x, size * 0.9, z);
      transform.scale.set(size, size * (key === 'pines' ? 1.6 : 0.85), size);
      transform.rotation.y = random() * 6.28;
      transform.updateMatrix();
      trees.setMatrixAt(i, transform.matrix);
      trees.setColorAt(i, new THREE.Color().setHSL(key === 'desert' ? 0.06 : 0.29, 0.36, 0.18 + random() * 0.16));
    }
    group.add(trees);
    scene.add(group);
    return group;
  }
  const ball = mesh(new THREE.SphereGeometry(0.65, 16, 10), 0xffffff, 0, 0.38, 0, true);
  const landing = turf(new THREE.RingGeometry(2, 2.45, 32), 0xffe28d, 0, 0.16, 0);
  landing.visible = false;
  const flightSteps = 64, rollSteps = 24;
  const points = new Float32Array((flightSteps + rollSteps + 1) * 3);
  const trail = new THREE.BufferGeometry();
  trail.setAttribute('position', new THREE.BufferAttribute(points, 3));
  trail.setDrawRange(0, 0);
  const arc = new THREE.Line(trail, new THREE.LineBasicMaterial({ color: 0xb4f3ff, depthTest: false }));
  arc.frustumCulled = false;
  scene.add(arc);
  host.append(renderer.domElement);
  let frame, chaseEnabled, flightBounds, overview, gridFrame;
  const lookAt = new THREE.Vector3();

  function render() { renderer.render(scene, camera); }
  function positionCamera() {
    if (!view) return;
    const { from, putting, bearing, pinBearing, distance } = view;
    const heading = pinBearing + (bearing - pinBearing) * 0.70;
    const dx = Math.sin(heading), dz = -Math.cos(heading);
    const behind = putting ? 6 : 38;
    const look = putting ? Math.max(2, Math.min(14, distance * 0.75)) : Math.max(35, distance * 0.65);
    camera.position.set(from.x - dx * behind, putting ? 4.4 : 22, from.z - dz * behind);
    lookAt.set(from.x + dx * look, putting ? 0 : 9, from.z + dz * look);
    camera.lookAt(lookAt);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (overview) frameShot();
    else render();
  }
  resize();
  new ResizeObserver(resize).observe(host);

  function play(shot, onChase, onPosition) {
    chaseEnabled = true;
    overview = false;
    aimMarker.visible = false;
    let chasing = false;
    cancelAnimationFrame(frame);
    const steps = shot.putting ? rollSteps : flightSteps + rollSteps;
    flightBounds = new THREE.Box3();
    const vector = new THREE.Vector3();
    for (let i = 0; i <= steps; i++) {
      const point = shot.putting ? shot.ground(i / rollSteps) : i <= flightSteps
        ? shot.at(i / flightSteps) : shot.ground((i - flightSteps) / rollSteps);
      points.set([point.x, point.y, point.z], i * 3);
      flightBounds.expandByPoint(vector.set(point.x, point.y, point.z));
    }
    trail.attributes.position.needsUpdate = true;
    positionCamera();
    const teeCamera = camera.position.clone();
    const teeLook = lookAt.clone();
    const chaseCamera = new THREE.Vector3();
    const chaseLook = new THREE.Vector3();
    const impact = shot.ground(0);
    const origin = shot.at(0);
    const heading = new THREE.Vector2(impact.x - origin.x, impact.z - origin.z).normalize();
    landing.position.set(impact.x, 0.16, impact.z);
    landing.visible = false;
    const start = performance.now();
    function animate(now) {
      const duration = shot.putting ? 1000 : 1950;
      const elapsed = reducedMotion.matches ? duration : Math.min(duration, now - start);
      const t = Math.min(1, elapsed / 1500);
      const roll = Math.min(1, Math.max(0, (elapsed - 1500) / 450));
      const rollout = 1 - (1 - roll) ** 2;
      const progress = 1 - (1 - elapsed / duration) ** 2;
      const point = shot.putting ? shot.ground(progress) : roll > 0 ? shot.ground(rollout) : shot.at(t);
      ball.position.set(point.x, elapsed === duration && shot.holed ? -0.10 : point.y, point.z);
      if (!shot.putting && chaseEnabled && t > 0.5) {
        if (!chasing) {
          chasing = true;
          onChase();
        }
        const blend = THREE.MathUtils.smoothstep(t, 0.5, 0.82);
        // Keep the ball below the top HUD and bring the landing area into view.
        chaseCamera.set(point.x - heading.x * 17 + heading.y * 6, point.y * 0.52 + 12,
          point.z - heading.y * 17 - heading.x * 6);
        chaseLook.set(point.x + heading.x * 8, point.y * 0.76 + 1.5, point.z + heading.y * 8);
        camera.position.lerpVectors(teeCamera, chaseCamera, blend);
        camera.lookAt(lookAt.lerpVectors(teeLook, chaseLook, blend));
      }
      const traveled = shot.putting ? rollSteps * progress : flightSteps * t + rollSteps * rollout;
      trail.setDrawRange(0, Math.floor(traveled) + 1);
      onPosition(elapsed === duration ? shot.finish : point);
      landing.visible = !shot.putting && t === 1;
      render();
      frame = elapsed < duration ? requestAnimationFrame(animate) : undefined;
    }
    frame = requestAnimationFrame(animate);
  };

  function configure(hole, surface, from, putting) {
    const key = hole.map;
    const pinBearing = Math.atan2(-from.x, hole.length + from.z);
    view = { from, putting, pinBearing, bearing: pinBearing, distance: 1 };
    flightBounds = undefined;
    overview = false;
    if (terrain) terrain.visible = false;
    const config = maps[key];
    if (!terrainCache.has(key)) terrainCache.set(key, buildTerrain(key, config));
    terrain = terrainCache.get(key);
    terrain.visible = true;
    terrain.scale.z = hole.length / 145;
    terrain.userData.green.scale.set(17, 14 / terrain.scale.z, 1);
    cup.position.z = pole.position.z = flag.position.z = -hole.length;
    flag.position.y = putting ? 1.15 : 5.35;
    flag.scale.set(putting ? 0.31 : 1, putting ? 0.30 : 1, 1);
    flag.position.x = putting ? 0.55 : 1.8;
    pole.scale.y = putting ? 0.21 : 1;
    pole.position.y = putting ? 0.67 : 3.2;
    tee.position.set(from.x, 0.14, from.z);
    tee.visible = !putting && from.x === 0 && from.z === 0;
    ball.scale.setScalar(putting ? 0.27 : 1);
    slopeGrid.visible = putting && Boolean(hole.slope);
    if (slopeGrid.visible) {
      slopeGrid.position.set(0, 0.14, -hole.length);
      downhill.set(-hole.slope.x, 0, -hole.slope.z);
      animateGrid(0);
      if (!gridFrame) gridFrame = requestAnimationFrame(animateGreen);
    }
    positionCamera();
    scene.background.setHex(config.sky);
    scene.fog.color.setHex(config.sky);
    tee.material.color.setHex(surface.color);
    cancelAnimationFrame(frame);
    frame = undefined;
    trail.setDrawRange(0, 0);
    landing.visible = false;
    ball.position.set(from.x, putting ? 0.17 : 0.38, from.z);
    render();
  }
  function animateGrid(time) {
    const speed = 17 * downhill.length();
    const direction = downhill.clone().normalize();
    const step = time / 1000 * speed;
    for (const dot of flow.children) dot.position.copy(dot.userData.anchor).addScaledVector(direction, (step % 1) * 1.5);
  }
  let gridTime = 0;
  function animateGreen(time) {
    gridFrame = undefined;
    if (!slopeGrid.visible || reducedMotion.matches) return;
    if (time - gridTime >= 45 && !frame && !document.hidden) {
      animateGrid(time);
      render();
      gridTime = time;
    }
    gridFrame = requestAnimationFrame(animateGreen);
  }
  function setAim(bearing, distance) {
    const { from, putting } = view;
    view.bearing = bearing;
    view.distance = distance;
    aimMarker.position.set(from.x + Math.sin(bearing) * distance, 0, from.z - Math.cos(bearing) * distance);
    aimMarker.scale.setScalar(putting ? 0.32 : Math.max(0.65, distance / 90));
    aimMarker.visible = !frame;
    if (!frame) resetCamera();
    return !frame;
  }
  function frameShot() {
    if (!flightBounds) return false;
    chaseEnabled = false;
    overview = true;
    aimMarker.visible = false;
    const center = flightBounds.getCenter(new THREE.Vector3());
    const size = flightBounds.getSize(new THREE.Vector3());
    const distance = Math.max(size.x / camera.aspect, size.z, 5) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    // Leave room above the line for shot results in portrait layouts.
    const portrait = camera.aspect < 1;
    const height = size.y + distance * (portrait ? 2.35 : 1.5);
    const z = center.z - (portrait ? height * 0.16 : 0);
    camera.position.set(center.x, height, z + 0.01);
    camera.lookAt(center.x, 0, z);
    render();
    return true;
  }
  function resetCamera() {
    chaseEnabled = false;
    overview = false;
    if (!frame) aimMarker.visible = true;
    positionCamera();
    render();
  }
  return { configure, play, resetCamera, setAim, frameShot };
}
