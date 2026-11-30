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
  const aimSpike = mesh(new THREE.ConeGeometry(0.28, 1.5, 10), 0xffe076, 0, 0.75, 0, true, aimMarker);
  scene.add(aimMarker);
  const slopeGrid = new THREE.Group();
  const arrowGeometry = new THREE.ConeGeometry(0.22, 1, 6);
  const arrowMaterial = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
    arrow.position.set(i * 3.4, 0.18, j * 3.4);
    slopeGrid.add(arrow);
  }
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
  const points = new Float32Array(65 * 3);
  const trail = new THREE.BufferGeometry();
  trail.setAttribute('position', new THREE.BufferAttribute(points, 3));
  trail.setDrawRange(0, 0);
  const arc = new THREE.Line(trail, new THREE.LineBasicMaterial({ color: 0xb4f3ff, depthTest: false }));
  arc.frustumCulled = false;
  scene.add(arc);
  host.append(renderer.domElement);
  let frame, chaseEnabled;
  const lookAt = new THREE.Vector3();

  function render() { renderer.render(scene, camera); }
  function positionCamera() {
    if (!view) return;
    const { hole, from, putting, aim } = view;
    const bearing = Math.atan2(-from.x, hole.length + from.z) + aim * Math.PI / 180;
    const dx = Math.sin(bearing), dz = -Math.cos(bearing);
    const behind = putting ? 6 : 38;
    const look = putting ? Math.min(10, Math.max(2, Math.hypot(from.x, from.z + hole.length))) : 89;
    camera.position.set(from.x - dx * behind, putting ? 4.4 : 22, from.z - dz * behind);
    lookAt.set(from.x + dx * look, putting ? 0 : 9, from.z + dz * look);
    camera.lookAt(lookAt);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }
  resize();
  new ResizeObserver(resize).observe(host);

  function play(shot, onChase) {
    chaseEnabled = true;
    let chasing = false;
    cancelAnimationFrame(frame);
    for (let i = 0; i <= 64; i++) {
      const { x, y, z } = shot.putting ? shot.ground(i / 64) : shot.at(i / 64);
      points.set([x, y, z], i * 3);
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
      const progress = shot.putting ? 1 - (1 - elapsed / duration) ** 2 : t;
      const point = shot.putting ? shot.ground(progress) : roll > 0 ? shot.ground(1 - (1 - roll) ** 2) : shot.at(t);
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
      trail.setDrawRange(0, Math.floor(progress * 64) + 1);
      landing.visible = !shot.putting && t === 1;
      render();
      if (elapsed < duration) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  };

  function configure(hole, surface, from, putting, aim) {
    const key = hole.map;
    view = { hole, from, putting, aim };
    if (terrain) terrain.visible = false;
    const config = maps[key];
    if (!terrainCache.has(key)) terrainCache.set(key, buildTerrain(key, config));
    terrain = terrainCache.get(key);
    terrain.visible = true;
    terrain.scale.z = hole.length / 145;
    terrain.userData.green.scale.set(17, 14 / terrain.scale.z, 1);
    cup.position.z = pole.position.z = flag.position.z = -hole.length;
    pole.scale.y = flag.scale.y = putting ? 0.42 : 1;
    pole.position.y = putting ? 1.35 : 3.2;
    flag.position.y = putting ? 2.25 : 5.35;
    tee.position.set(from.x, 0.14, from.z);
    tee.visible = !putting && from.x === 0 && from.z === 0;
    ball.scale.setScalar(putting ? 0.27 : 1);
    const bearing = Math.atan2(-from.x, hole.length + from.z) + aim * Math.PI / 180;
    aimMarker.visible = !putting;
    aimMarker.position.set(from.x + Math.sin(bearing) * 38, 0, from.z - Math.cos(bearing) * 38);
    aimMarker.rotation.y = -bearing;
    slopeGrid.visible = putting && Boolean(hole.slope);
    if (slopeGrid.visible) {
      slopeGrid.position.set(0, 0.14, -hole.length);
      const downhill = new THREE.Vector2(-hole.slope.x, -hole.slope.z);
      const yaw = Math.atan2(downhill.x, downhill.y);
      const magnitude = downhill.length();
      for (const arrow of slopeGrid.children) {
        arrow.rotation.set(Math.PI / 2, 0, 0);
        arrow.rotateY(yaw);
        arrow.scale.setScalar(0.55 + magnitude * 34);
      }
    }
    positionCamera();
    scene.background.setHex(config.sky);
    scene.fog.color.setHex(config.sky);
    tee.material.color.setHex(surface.color);
    cancelAnimationFrame(frame);
    trail.setDrawRange(0, 0);
    landing.visible = false;
    ball.position.set(from.x, putting ? 0.17 : 0.38, from.z);
    render();
  }
  function resetCamera() {
    chaseEnabled = false;
    positionCamera();
    render();
  }
  return { configure, play, resetCamera };
}
