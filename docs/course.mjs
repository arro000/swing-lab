import * as THREE from './vendor/three.module.min.js';

import { ballLift } from './golf.mjs?v=2.2';
import { buildLandscape, createSky } from './landscape.mjs?v=2.2';
import { heightAt, layoutFor, slopeAt, surfaceHeight, waterAt } from './terrain.mjs?v=2.2';

export function createRange(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xaad1e8);
  scene.fog = new THREE.Fog(0xc5ddeb, 230, 735);
  const camera = new THREE.PerspectiveCamera(47, 1, 0.12, 1250);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sky = createSky();
  scene.add(sky, new THREE.HemisphereLight(0xfff9ed, 0x7b856c, 1.35));
  const sun = new THREE.DirectionalLight(0xffe5bd, 1.65);
  sun.position.set(-65, 52, 46);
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
  const pole = mesh(new THREE.CylinderGeometry(0.13, 0.13, 6.4, 8), 0xf8fbff, 0, 3.2, -145, true);
  const flag = mesh(new THREE.PlaneGeometry(3.6, 2, 12, 3), 0xe85443, 1.8, 5.35, -145, true);
  flag.material.side = THREE.DoubleSide;
  const flagPositions = flag.geometry.attributes.position;
  for (let i = 0; i < flagPositions.count; i++) {
    const t = (flagPositions.getX(i) + 1.8) / 3.6;
    flagPositions.setZ(i, .36 * t * Math.sin(10 * t + flagPositions.getY(i) * .7));
    flagPositions.setY(i, flagPositions.getY(i) * (1 - .31 * t) - t * .20);
  }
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
  const gridGeometry = new THREE.BufferGeometry();
  const grid = new THREE.LineSegments(gridGeometry, new THREE.LineBasicMaterial({ color: 0xf4fbe4, transparent: true, opacity: 0.36 }));
  slopeGrid.add(grid);
  const bead = new THREE.SphereGeometry(0.065, 6, 4);
  const flow = new THREE.InstancedMesh(bead, new THREE.MeshBasicMaterial({ color: 0xffed91 }), 81);
  flow.frustumCulled = false;
  const dotTransform = new THREE.Matrix4();
  const anchors = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) anchors.push({ x: i * 2, dz: j * 2 });
  slopeGrid.add(flow);
  slopeGrid.visible = false;
  scene.add(slopeGrid);

  function traceGrid(hole) {
    const points = [];
    function add(x, dz) {
      const z = dz - hole.length;
      points.push(x, heightAt(hole, x, z) + .14, z);
    }
    for (let i = -10; i <= 10; i += 2) for (let j = -10; j < 10; j++) {
      add(i, j); add(i, j + 1);
      add(j, i); add(j + 1, i);
    }
    gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    gridGeometry.computeBoundingSphere();
    for (const anchor of anchors) {
      const grade = slopeAt(hole, anchor.x, anchor.dz - hole.length);
      anchor.gx = grade.x;
      anchor.gz = grade.z;
      anchor.grade = Math.hypot(grade.x, grade.z);
    }
  }

  const ball = mesh(new THREE.SphereGeometry(0.39, 16, 10), 0xffffff, 0, 0.38, 0, true);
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
  const forecast = new THREE.BufferGeometry();
  forecast.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.length), 3));
  const stepsAlong = new Float32Array(points.length / 3);
  forecast.setAttribute('lineDistance', new THREE.BufferAttribute(stepsAlong, 1));
  const previewArc = new THREE.Line(forecast, new THREE.LineDashedMaterial({ color: 0xffefa0 }));
  previewArc.frustumCulled = false;
  previewArc.visible = false;
  scene.add(previewArc);
  let lastSize = 0;

  function traceShot(shot, geometry, visit, lift = 0) {
    const positions = geometry.attributes.position;
    const rollStart = shot.putting ? 0 : flightSteps;
    const steps = rollStart + rollSteps;
    for (let i = 0; i <= steps; i++) {
      const point = i < rollStart ? shot.at(i / flightSteps) : shot.ground((i - rollStart) / rollSteps);
      visit(point, i);
      positions.setXYZ(i, point.x, point.y + lift, point.z);
    }
    positions.needsUpdate = true;
    return steps + 1;
  }

  host.append(renderer.domElement);
  let frame, chaseEnabled, flightBounds, overview, gridFrame;
  const lookAt = new THREE.Vector3();
  const marker = host.querySelector('#preview-marker');
  const projected = new THREE.Vector3();
  function positionMarker() {
    marker.hidden = !previewArc.visible;
    if (marker.hidden) return;
    projected.copy(aimMarker.position);
    projected.y += aimMarker.scale.y * 2.2;
    projected.project(camera);
    marker.hidden = projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > .78 || Math.abs(projected.y) > .85;
    if (marker.hidden) return;
    marker.style.left = `${(projected.x + 1) * 50}%`;
    marker.style.top = `${(1 - projected.y) * 50}%`;
  }

  function render() {
    sky.position.copy(camera.position);
    renderer.render(scene, camera);
    positionMarker();
  }
  function positionCamera() {
    if (!view) return;
    const { hole, from, putting, bearing, pinBearing, distance } = view;
    const heading = pinBearing + (bearing - pinBearing) * 0.70;
    const dx = Math.sin(heading), dz = -Math.cos(heading);
    const behind = putting ? 6 : 38;
    const look = putting ? Math.max(2, Math.min(14, distance * 0.75)) : Math.max(35, distance * 0.65);
    const x = from.x - dx * behind, z = from.z - dz * behind;
    const tx = from.x + dx * look, tz = from.z + dz * look;
    const ground = heightAt(hole, from.x, from.z);
    camera.position.set(x, Math.max(ground, surfaceHeight(hole, x, z)) + (putting ? 4.4 : 19), z);
    const targetY = surfaceHeight(hole, tx, tz) + (putting ? .1 : 7.5);
    // Distant uphill aims should not pitch the camera so high that it loses the ball.
    const addressLimit = camera.position.y - (look + behind) * .16;
    lookAt.set(tx, putting ? targetY : Math.min(targetY, addressLimit), tz);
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
    previewArc.visible = aimMarker.visible = false;
    let chasing = false;
    cancelAnimationFrame(frame);
    flightBounds = new THREE.Box3();
    const vector = new THREE.Vector3();
    lastSize = traceShot(shot, trail, ({ x, y, z }) => flightBounds.expandByPoint(vector.set(x, y, z)));
    positionCamera();
    const teeCamera = camera.position.clone();
    const teeLook = lookAt.clone();
    const chaseCamera = new THREE.Vector3();
    const chaseLook = new THREE.Vector3();
    const impact = shot.ground(0);
    const origin = shot.at(0);
    const heading = new THREE.Vector2(impact.x - origin.x, impact.z - origin.z).normalize();
    placeOnGround(landing, impact.x, impact.z, 0.24);
    landing.visible = false;
    trail.setDrawRange(0, 0);
    const start = performance.now();
    function animate(now) {
      const duration = shot.putting ? 1000 : 1950;
      const elapsed = reducedMotion.matches ? duration : Math.min(duration, now - start);
      const t = Math.min(1, elapsed / 1500);
      const roll = Math.min(1, Math.max(0, (elapsed - 1500) / 450));
      const rollout = 1 - (1 - roll) ** 2;
      const progress = 1 - (1 - elapsed / duration) ** 2;
      let point = shot.at(t);
      if (shot.putting) point = shot.ground(progress);
      else if (roll > 0) point = shot.ground(rollout);
      ball.visible = elapsed !== duration || !(shot.holed || shot.water);
      ball.position.set(point.x, point.y, point.z);
      if (!shot.putting && chaseEnabled && t > 0.5) {
        if (!chasing) {
          chasing = true;
          onChase();
        }
        const blend = THREE.MathUtils.smoothstep(t, 0.5, 0.82);
        // Keep the ball below the top HUD and bring the landing area into view.
        const x = point.x - heading.x * 17 + heading.y * 6, z = point.z - heading.y * 17 - heading.x * 6;
        const ground = surfaceHeight(view.hole, point.x, point.z);
        chaseCamera.set(x, Math.max(ground, surfaceHeight(view.hole, x, z)) + (point.y - ground) * .55 + 12, z);
        chaseLook.set(point.x + heading.x * 8, point.y + 1.5, point.z + heading.y * 8);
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

  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  function groundNormal(x, z) {
    const grade = waterAt(view.hole, x, z) ? { x: 0, z: 0 } : slopeAt(view.hole, x, z);
    return normal.set(-grade.x, 1, -grade.z).normalize();
  }
  function placeOnGround(object, x, z, lift) {
    object.position.set(x, surfaceHeight(view.hole, x, z) + lift, z);
    object.quaternion.setFromUnitVectors(up, groundNormal(x, z));
    if (object === cup || object === landing) object.rotateX(-Math.PI / 2);
  }
  function configure(hole, from, putting) {
    const key = hole.map;
    const pinBearing = Math.atan2(-from.x, hole.length + from.z);
    view = { hole, from, putting, pinBearing, bearing: pinBearing, distance: 1 };
    flightBounds = undefined;
    previewArc.visible = aimMarker.visible = false;
    overview = false;
    if (terrain) terrain.visible = false;
    if (!terrainCache.has(key)) {
      const landscape = buildLandscape(hole);
      terrainCache.set(key, landscape);
      scene.add(landscape);
    }
    terrain = terrainCache.get(key);
    terrain.visible = true;
    const pinGround = heightAt(hole, 0, -hole.length);
    placeOnGround(cup, 0, -hole.length, .08);
    cup.scale.setScalar(0.30);
    pole.position.set(0, pinGround + (putting ? .67 : 3.2), -hole.length);
    pole.scale.set(putting ? .48 : 1, putting ? .21 : 1, putting ? .48 : 1);
    flag.position.set(putting ? .55 : 1.8, pinGround + (putting ? 1.15 : 5.35), -hole.length);
    flag.scale.setScalar(putting ? .31 : 1);
    ball.scale.setScalar(ballLift(putting) / .38);
    slopeGrid.visible = putting;
    if (slopeGrid.visible) {
      traceGrid(hole);
      animateGrid(0);
      if (!gridFrame) gridFrame = requestAnimationFrame(animateGreen);
    }
    positionCamera();
    const { sky: color } = layoutFor(hole).palette;
    sky.material.uniforms.haze.value.setHex(color);
    scene.fog.color.setHex(color);
    cancelAnimationFrame(frame);
    frame = undefined;
    trail.setDrawRange(0, 0);
    landing.visible = false;
    ball.visible = true;
    ball.position.set(from.x, surfaceHeight(hole, from.x, from.z) + ballLift(putting), from.z);
    render();
  }
  function animateGrid(time) {
    for (let i = 0; i < anchors.length; i++) {
      const { x, dz, gx, gz, grade } = anchors[i];
      const step = grade ? (time / 1000 * grade * 21 % 1.7) / grade : 0;
      const px = x - gx * step, pz = dz - view.hole.length - gz * step;
      flow.setMatrixAt(i, dotTransform.makeTranslation(px, heightAt(view.hole, px, pz) + .19, pz));
    }
    flow.instanceMatrix.needsUpdate = true;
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
  function setAim(bearing, shot, label) {
    const { from, putting } = view;
    cancelAnimationFrame(frame);
    frame = undefined;
    trail.setDrawRange(0, 0);
    landing.visible = false;
    const origin = shot.at(0);
    ball.position.set(origin.x, origin.y, origin.z);
    ball.visible = true;
    view.bearing = bearing;
    const { x, z } = shot.finish;
    view.distance = Math.hypot(x - from.x, z - from.z);
    placeOnGround(aimMarker, x, z, .19);
    aimMarker.scale.setScalar(putting ? 0.32 : Math.max(0.65, view.distance / 90));
    aimRing.material.color.setHex(shot.water ? 0xff976f : 0xffe076);
    let previous = origin;
    let length = 0;
    const count = traceShot(shot, forecast, (point, i) => {
      length += Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z);
      stepsAlong[i] = length;
      previous = point;
    }, putting ? .12 : 0);
    forecast.attributes.lineDistance.needsUpdate = true;
    forecast.setDrawRange(0, count);
    previewArc.material.dashSize = Math.max(.13, length / 42);
    previewArc.material.gapSize = previewArc.material.dashSize * .6;
    marker.textContent = shot.water ? `${label} · Water` : label;
    previewArc.visible = aimMarker.visible = true;
    resetCamera();
  }
  function frameShot() {
    if (!flightBounds) return false;
    chaseEnabled = false;
    overview = true;
    previewArc.visible = aimMarker.visible = false;
    if (!frame) trail.setDrawRange(0, lastSize);
    const center = flightBounds.getCenter(new THREE.Vector3());
    const size = flightBounds.getSize(new THREE.Vector3());
    const distance = Math.max(size.x / camera.aspect, size.z, 5) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    // Leave room above the line for shot results in portrait layouts.
    const portrait = camera.aspect < 1;
    const height = flightBounds.max.y + distance * (portrait ? 2.35 : 1.5);
    const z = center.z - (portrait ? distance * .38 : 0);
    camera.position.set(center.x, height, z + 0.01);
    camera.lookAt(center.x, center.y, z);
    render();
    return true;
  }
  function resetCamera() {
    chaseEnabled = false;
    overview = false;
    positionCamera();
    render();
  }
  return { configure, play, resetCamera, setAim, frameShot };
}
