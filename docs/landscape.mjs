import * as THREE from './vendor/three.module.min.js';
import { fairwayEdge, greenRadius, heightAt, layoutFor, lieAt, oval, smooth } from './terrain.mjs?v=2.4';

const noise = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1.,0.)), f.x), mix(hash(i + vec2(0.,1.)), hash(i + 1.), f.x), f.y);
  }
`;

export function createSky() {
  const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { haze: { value: new THREE.Color() } },
    vertexShader: `varying vec3 direction;
      void main() { direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 haze;
      varying vec3 direction;
      ${noise}
      void main() {
        vec3 d = normalize(direction);
        vec3 color = mix(haze, vec3(.10,.34,.60), smoothstep(-.04,.78,d.y));
        vec2 p = d.xz / (max(0.,d.y) + .19) * 4.;
        float billow = noise(p)*.58 + noise(2.1*p)*.24 + noise(4.5*p)*.12 + noise(9.*p)*.06;
        float cloud = smoothstep(.51,.72,billow) * smoothstep(.015,.18,d.y);
        color = mix(color, mix(vec3(.54,.65,.74), vec3(.97,.96,.89), smoothstep(.51,.79,billow)), cloud);
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(780, 24, 16), material);
  sky.renderOrder = -1;
  return sky;
}

function waterMesh(hazard, tint, haze) {
  const { x, z, level, angle = 0, rx, rz } = hazard;
  const surface = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(tint) }, haze: { value: new THREE.Color(haze) } },
    vertexShader: `varying vec3 world;
      void main() { world = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(world,1.); }`,
    fragmentShader: `uniform vec3 tint, haze;
      varying vec3 world;
      ${noise}
      void main() {
        vec2 p = world.xz;
        vec3 sight = normalize(cameraPosition - world);
        float sheen = pow(1. - clamp(sight.y,0.,1.), 3.);
        float wave = noise(p * vec2(.13,.95))*.7 + noise(p * vec2(.25,1.8))*.3;
        vec3 color = mix(tint * (.80 + .42*wave), haze, .35*sheen);
        color += vec3(.10,.13,.14) * smoothstep(.74,.98,wave);
        color = mix(color,haze,smoothstep(150.,720.,length(cameraPosition - world)));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  }));
  surface.position.set(x, level, z);
  surface.rotation.set(-Math.PI / 2, 0, -angle);
  surface.scale.set(rx * 1.08, rz * 1.08, 1);
  return surface;
}

function groundMesh(hole, palette) {
  // Fine triangles in play, progressively wider strips beyond the fairway.
  const xs = [-530, -340, -235, -170, -138, -122, -112];
  for (let x = -108; x <= 108; x += 1.75) xs.push(x);
  xs.push(112, 122, 138, 170, 235, 340, 530);
  const zs = [-hole.length - 470, -hole.length - 275, -hole.length - 165, -hole.length - 105];
  for (let z = -hole.length - 85; z <= 72; z += 1.75) zs.push(z);
  zs.push(78, 94, 128, 187, 300, 500);
  const geometry = new THREE.BufferGeometry();
  const points = [], colors = [], indices = [];
  const color = new THREE.Color(), accent = new THREE.Color();
  const [first, second] = palette.fairway.map(hex => new THREE.Color(hex));
  const bunkers = layoutFor(hole).bunkers;
  for (let j = 0; j < zs.length; j++) for (let i = 0; i < xs.length; i++) {
    const x = xs[i], z = zs[j], y = heightAt(hole, x, z);
    points.push(x, y, z);
    const stripes = Math.tanh(3 * Math.sin(z * .47 + x * .021)) * .5 + .5;
    color.setHex(palette.rough).lerp(accent.copy(first).lerp(second, stripes), 1 - smooth(-1, 1.25, fairwayEdge(hole, x, z)));
    const tee = Math.hypot(x / 5.8, (z - .7) / 4.8);
    color.lerp(accent.copy(second).multiplyScalar(1.17), 1 - smooth(.75, 1.18, tee));
    const green = greenRadius(hole, x, z);
    color.lerp(accent.setHex(palette.green).multiplyScalar(.82), 1 - smooth(1.04, 1.15, green));
    color.lerp(accent.setHex(palette.green).multiplyScalar(1 + .026 * Math.sin(z * 1.18)), 1 - smooth(.94, 1.06, green));
    for (const trap of bunkers) color.lerp(accent.setHex(palette.sand), 1 - smooth(.92, 1.06, oval(trap, x, z)));
    const speckle = Math.sin(i * 325.17 + j * 782.62);
    color.multiplyScalar(1 + .035 * speckle + .064 * Math.sin(x * .065 + z * .079));
    colors.push(color.r, color.g, color.b);
    if (i + 1 < xs.length && j + 1 < zs.length) {
      const a = j * xs.length + i, b = a + xs.length;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = shader => {
    shader.vertexShader = `varying vec2 turfUV;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nturfUV = position.xz;');
    shader.fragmentShader = `varying vec2 turfUV;\n${noise}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        float grain = noise(turfUV * 5.7) * .085 + noise(turfUV * vec2(1.6,.7)) * .07;
        diffuseColor.rgb *= .925 + grain;`);
  };
  return new THREE.Mesh(geometry, material);
}

function vegetation(hole, layout, group) {
  let seed = layout.seed;
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const { trees, vegetation: style, groves = [] } = layout;
  const mat = new THREE.MeshLambertMaterial();
  const crown = new THREE.InstancedMesh(style === 'pine' ? new THREE.ConeGeometry(1, 2, 7) : new THREE.IcosahedronGeometry(1, 1), mat, trees * 2);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .24, 2, 5), mat, trees);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), mat, Math.ceil(trees * 1.2));
  const object = new THREE.Object3D(), color = new THREE.Color();
  function place(mesh, i, x, y, z, sx, sy, sz, hex) {
    object.position.set(x, y, z);
    object.scale.set(sx, sy, sz);
    object.rotation.y = rand() * 6.28;
    object.updateMatrix();
    mesh.setMatrixAt(i, object.matrix);
    mesh.setColorAt(i, color.setHex(hex).multiplyScalar(.76 + rand() * .42));
  }
  let n = 0, r = 0;
  for (let i = 0; i < trees * 12 && (n < trees || r < rocks.count); i++) {
    const sign = rand() < .5 ? -1 : 1;
    const grove = groves.length && rand() < .72 ? groves[Math.floor(rand() * groves.length)] : null;
    const x = grove ? grove.x + (rand() * 2 - 1) * grove.rx : sign * (18 + rand() * 150);
    const z = grove ? grove.z + (rand() * 2 - 1) * grove.rz : 40 - rand() * (hole.length + 145);
    if (lieAt(hole, { x, z }) !== 'rough' || fairwayEdge(hole, x, z) < 3 || greenRadius(hole, x, z) < 1.20) continue;
    const y = heightAt(hole, x, z);
    if (n < trees && (r === rocks.count || rand() < .56)) {
      if (style === 'pine') {
        const h = 5 + rand() * 11;
        place(trunk, n, x, y + h * .17, z, h * .22, h * .19, h * .22, 0x61442c);
        place(crown, n * 2, x, y + h * .59, z, h * .24, h * .34, h * .22, 0x274d31);
        place(crown, n * 2 + 1, x, y + h * .79, z, h * .18, h * .29, h * .16, 0x325e39);
      } else {
        const s = (style === 'desert' ? .65 : 1) * (.55 + rand() * 1.3);
        const tint = style === 'desert' ? 0x667745 : 0x747e48;
        place(crown, n * 2, x, y + s * .46, z, s * 1.3, s * .7, s, tint);
        place(crown, n * 2 + 1, x + s * .70, y + s * .29, z, s * .55, s * .55, s * .6, tint);
      }
      n++;
    } else if (r < rocks.count) {
      const s = .55 + rand() ** 2 * (style === 'desert' ? 5 : 2.6);
      place(rocks, r++, x, y + s * .18, z, s, s * .62, s * .81, style === 'desert' ? 0xb47a56 : 0x928c72);
    }
  }
  trunk.count = n;
  crown.count = n * 2;
  rocks.count = r;
  group.add(crown, rocks);
  if (style === 'pine') group.add(trunk);
}

export function buildLandscape(hole) {
  const layout = layoutFor(hole);
  const group = new THREE.Group();
  group.add(groundMesh(hole, layout.palette));
  const teeMarker = new THREE.SphereGeometry(.24, 10, 6);
  const markerPaint = new THREE.MeshLambertMaterial({ color: 0xeae8db });
  for (const x of [-3.4, 3.4]) {
    const marker = new THREE.Mesh(teeMarker, markerPaint);
    marker.position.set(x, heightAt(hole, x, -.8) + .14, -.8);
    group.add(marker);
  }
  for (const hazard of layout.water) group.add(waterMesh(hazard, layout.palette.water, layout.palette.sky));
  vegetation(hole, layout, group);
  return group;
}
