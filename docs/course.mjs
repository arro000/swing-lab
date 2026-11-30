import * as THREE from './vendor/three.module.min.js';

export function createRange(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xaad1e8);
  scene.fog = new THREE.Fog(0xc5ddeb, 150, 405);
  const camera = new THREE.PerspectiveCamera(47, 1, 0.2, 650);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  scene.add(new THREE.HemisphereLight(0xfff9ed, 0x6d8262, 2.3));
  const sun = new THREE.DirectionalLight(0xffe5bd, 2);
  sun.position.set(-50, 75, -35);
  scene.add(sun);

  function mesh(geometry, color, x, y, z, flat = false) {
    const Material = flat ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial;
    const object = new THREE.Mesh(geometry, new Material({ color }));
    object.position.set(x, y, z);
    scene.add(object);
    return object;
  }
  function turf(geometry, color, x, y, z) {
    const patch = mesh(geometry, color, x, y, z, true);
    patch.rotation.x = -Math.PI / 2;
    return patch;
  }
  turf(new THREE.PlaneGeometry(1000, 850), 0x56764d, 0, 0, -220);
  const fairway = turf(new THREE.CircleGeometry(1, 72), 0x88a963, 0, 0.04, -92);
  fairway.scale.set(29, 116, 1);
  const stripes = new THREE.PlaneGeometry(1, 5.9);
  for (let i = 0; i < 30; i++) {
    const z = 13 - i * 7;
    const width = 53 * Math.sqrt(1 - ((z + 92) / 116) ** 2);
    if (width > 0) turf(stripes, i % 2 ? 0x80a35c : 0x8cad65, 0, 0.06, z).scale.x = width;
  }
  const disc = new THREE.CircleGeometry(1, 48);
  turf(disc, 0xadd179, 0, 0.095, -145).scale.set(17, 14, 1);
  turf(disc, 0xe8d5a7, -21, 0.11, -130).scale.set(7, 8, 1);
  turf(disc, 0xe8d5a7, 23, 0.11, -151).scale.set(7, 10, 1);
  turf(disc, 0xa6c776, 0, 0.085, 0).scale.set(6, 5, 1);
  mesh(new THREE.CylinderGeometry(0.13, 0.13, 6.4, 8), 0xf8fbff, 0, 3.2, -145, true);
  mesh(new THREE.PlaneGeometry(3.6, 2), 0xe85443, 1.8, 5.35, -145, true);

  let seed = 739;
  const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  const trees = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial(), 144);
  const transform = new THREE.Object3D();
  for (let i = 0; i < trees.count; i++) {
    const sign = i % 2 ? 1 : -1;
    const z = -20 - random() * 270;
    const x = sign * (32 + random() * 63);
    const size = 2 + random() * 5;
    transform.position.set(x, size * 0.9, z);
    transform.scale.set(size, size * 1.6, size);
    transform.rotation.y = random() * 6.28;
    transform.updateMatrix();
    trees.setMatrixAt(i, transform.matrix);
    trees.setColorAt(i, new THREE.Color().setHSL(0.26 + random() * 0.08, 0.36, 0.18 + random() * 0.13));
  }
  scene.add(trees);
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
  let frame;

  function render() { renderer.render(scene, camera); }
  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    camera.aspect = width / height;
    camera.position.set(9, 22, 43);
    camera.lookAt(0, camera.aspect < 0.95 ? 10 : 13, -125);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }
  resize();
  new ResizeObserver(resize).observe(host);

  return function play(shot) {
    cancelAnimationFrame(frame);
    for (let i = 0; i <= 64; i++) {
      const { x, y, z } = shot.at(i / 64);
      points.set([x, y, z], i * 3);
    }
    trail.attributes.position.needsUpdate = true;
    landing.position.set(shot.lateral, 0.16, -shot.carry);
    landing.visible = false;
    const start = performance.now();
    function animate(now) {
      const t = reducedMotion.matches ? 1 : Math.min(1, (now - start) / 1500);
      const { x, y, z } = shot.at(t);
      ball.position.set(x, y, z);
      trail.setDrawRange(0, Math.floor(t * 64) + 1);
      landing.visible = t === 1;
      render();
      if (t < 1) frame = requestAnimationFrame(animate);
    }
    frame = requestAnimationFrame(animate);
  };
}
