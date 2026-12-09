import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = 2 * Math.PI;
const HULL_TOP = 11.76;
const WHITE = '#e9e8dd';
const BLACK = '#222428';

function paintHull() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  const py = y => height * (1 - y / HULL_TOP);
  function band(bottom, top, color, x = 0, span = width) {
    ctx.fillStyle = color;
    ctx.fillRect(x, py(top), span, py(bottom) - py(top));
  }
  function verticalLabel(text, x, top, size, spacing, color) {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    [...text].forEach((letter, i) => ctx.fillText(letter, x, py(top) + i * spacing));
  }
  function flag(x, y) {
    const w = 44, h = 24;
    ctx.fillStyle = '#e9e5d6';
    ctx.fillRect(x - w / 2, py(y), w, h);
    ctx.fillStyle = '#98392f';
    for (let i = 0; i < 13; i += 2) ctx.fillRect(x - w / 2, py(y) + i * h / 13, w, h / 13);
    ctx.fillStyle = '#2a4359';
    ctx.fillRect(x - w / 2, py(y), w * .41, h * .54);
    ctx.fillStyle = '#d8d9d1';
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 5; col++) ctx.fillRect(x - 20 + col*3.2 + row%2, py(y) + row*2.2 + 1, 1, 1);
    }
  }

  band(0, HULL_TOP, WHITE);
  band(.49, .83, '#a09b8e');
  band(5.96, 6.08, BLACK);
  band(10.12, 10.35, BLACK);
  band(11.26, 11.31, '#666662');

  for (let q = -1; q < 5; q++) {
    const center = (q / 4 + .064) * width;
    band(.82, 2.52, BLACK, center - 48, 96);
    band(4.97, 5.98, BLACK, center - 52, 104);
    band(8.07, 8.36, BLACK, center - 48, 96);
    verticalLabel('USA', center + 86, 2.28, 32, 29, '#98342b');
    flag(center + 86, 1.65);
    verticalLabel('UNITED STATES', center, 7.9, 26, 20, '#984334');
  }

  // Corrugated skirts and machined panel lines continue across the roll patterns.
  for (const [bottom, top] of [[.73, 1.16], [4.90, 5.33], [5.71, 6.12], [7.93, 8.18], [8.76, 8.95], [9.92, 10.35]]) {
    for (let x = 0; x < width; x += 6) {
      band(bottom, top, 'rgba(49,43,37,.16)', x, 1.7);
      band(bottom, top, 'rgba(255,255,255,.30)', x + 2, 1.3);
    }
  }
  for (const y of [1.2, 2.57, 3.79, 4.91, 5.32, 5.69, 6.11, 6.88, 7.94, 8.76, 8.95, 9.44, 9.92, 10.35, 10.68, 11.24]) {
    band(y, y + .009, 'rgba(50,47,42,.34)');
    band(y + .012, y + .019, 'rgba(255,255,255,.65)');
    ctx.fillStyle = 'rgba(70,67,60,.43)';
    for (let x = 2; x < width; x += 7) ctx.fillRect(x, py(y) + 2, 1, 1);
  }
  for (let x = 0; x < width; x += 64) {
    band(1.2, 4.9, 'rgba(83,76,67,.13)', x, 1);
    band(6.14, 7.94, 'rgba(83,76,67,.13)', x, 1);
    band(8.96, 9.92, 'rgba(83,76,67,.19)', x, 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function lathe(points, segments = 64) {
  return new THREE.LatheGeometry(points.map(([y, radius]) => new THREE.Vector2(radius, y)), segments);
}

export function makeRocket() {
  const group = new THREE.Group();
  group.name = 'Saturn V · Apollo 11';
  const pbr = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const skin = new THREE.MeshStandardMaterial({ map: paintHull(), roughness: .57, metalness: .14 });
  const paint = pbr(0xd8d8cf, .19, .51);
  const aluminum = pbr(0xa2a4a1, .66, .35);
  const dark = pbr(0x292b2c, .35, .65);
  const steel = pbr(0x655a4c, .54, .52);
  const foil = pbr(0xaaa392, .58, .47);
  const parts = new Map();
  function add(material, geometry) {
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(geometry);
  }
  const point = (r, angle, y) => new THREE.Vector3(r * Math.sin(angle), y, r * Math.cos(angle));
  const up = new THREE.Vector3(0, 1, 0);
  function rod(a, b, radius, material) {
    const direction = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(radius, radius, direction.length(), 7);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()));
    const center = a.clone().lerp(b, .5);
    add(material, g.translate(center.x, center.y, center.z));
  }

  const hull = lathe([
    [.48, .53], [.58, .62], [.73, .665], [.85, .688], [1.06, .69],
    [4.89, .69], [4.91, .698], [5.02, .698], [5.04, .69], [5.96, .69],
    [6.00, .699], [6.08, .699], [6.11, .687], [7.94, .687], [8.01, .689],
    [8.08, .689], [8.75, .451], [8.78, .45], [9.98, .45], [10.01, .454],
    [10.34, .454], [10.37, .444], [11.28, .246], [11.31, .247], [11.50, .247],
    [11.54, .241], [11.73, .092], [HULL_TOP, .084],
  ], 96);
  const uv = hull.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, hull.attributes.position.getY(i) / HULL_TOP);
  add(skin, hull);
  add(dark, new THREE.CylinderGeometry(.60, .60, .05, 48).translate(0, .53, 0));

  // The skirt fairings are pressed into the hull at the top and flare around the outboard bells.
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    const fairing = lathe([[.43,.18],[.49,.205],[.61,.22],[.76,.21],[.98,.174],[1.2,.12],[1.42,.047],[1.49,.005]], 32);
    fairing.scale(1,1,.87).translate(0,0,.61).rotateY(angle);
    add(paint, fairing);
    const fin = new THREE.Shape();
    fin.moveTo(.64,.56); fin.lineTo(.99,.42); fin.lineTo(.98,.56); fin.lineTo(.68,1.27); fin.closePath();
    const plate = new THREE.ExtrudeGeometry(fin, {depth:.022,bevelEnabled:false});
    plate.translate(0,0,-.011).rotateY(Math.PI/2 + angle);
    add(aluminum, plate);
    const cableAngle = angle + .67;
    rod(point(.69,cableAngle,1.21), point(.69,cableAngle,4.88), .016, paint);
    rod(point(.687,cableAngle,6.12), point(.687,cableAngle,7.91), .012, paint);
    for (const y of [2.0, 2.8, 3.6, 4.4, 6.5, 7.4]) {
      const bracket = new THREE.BoxGeometry(.046,.029,.039).translate(0,y,.694).rotateY(cableAngle);
      add(aluminum, bracket);
    }
    const upperConduit = new THREE.BoxGeometry(.041, .64, .030).translate(0,9.36,.45).rotateY(angle+.25);
    add(paint, upperConduit);
  }

  // The recessed inner wall remains visible from below, including between exhaust plumes.
  for (let i = 0; i < 5; i++) {
    const offset = point(i === 4 ? 0 : .40, i * TAU/4, 0);
    const atEngine = (material, geometry) => add(material, geometry.translate(offset.x, 0, offset.z));
    const profile = [[0,.197],[.018,.201],[.044,.198],[.115,.184],[.22,.153],[.33,.11],[.39,.08]];
    atEngine(steel, lathe(profile, 40));
    atEngine(dark, lathe([[.36,.04],[.27,.065],[.14,.134],[.01,.183],[0,.197]], 40));
    atEngine(foil, lathe([[.36,.082],[.40,.112],[.45,.129],[.49,.113],[.54,.082],[.58,.084]], 28));
    for (const [y,r] of [[.028,.199],[.085,.191],[.16,.172],[.24,.146],[.30,.126]]) {
      const loop = new THREE.TorusGeometry(r,.0055,5,36);
      atEngine(aluminum, loop.rotateX(Math.PI/2).translate(0,y,0));
    }
  }

  for (let i = 0; i < 4; i++) {
    const angle = Math.PI * .25 + i * TAU/4;
    const foot = point(.132,angle,11.59);
    const head = point(.064,angle,12.02);
    rod(foot, head, .013, aluminum);
    rod(foot, point(.064, angle + Math.PI/2, 12.02), .008, paint);
  }
  add(paint, lathe([[11.98,.065],[12.02,.089],[12.13,.091],[12.19,.068],[12.65,.059],[12.73,.049],[12.91,.010],[12.95,.001]], 40));
  add(dark, lathe([[12.015,.091],[12.047,.093],[12.065,.091]], 32));

  // Group the static pieces by finish, so fittings do not each require a GPU draw call.
  for (const [material, geometries] of parts) {
    const flat = geometries.map(g => g.index ? g.toNonIndexed() : g);
    const mesh = new THREE.Mesh(mergeGeometries(flat),material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const g of new Set([...geometries,...flat])) g.dispose();
  }
  return group;
}
