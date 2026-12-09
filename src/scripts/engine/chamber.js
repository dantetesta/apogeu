import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const turn = Math.PI * 2;

// The surfaces are sculpted for an exploded museum view. Batch all pieces
// with the same finish so the small details do not require separate draws.
function sculpt(name) {
  const parts = new Map();
  return {
    add(geometry, material) {
      if (!parts.has(material)) parts.set(material, []);
      parts.get(material).push(geometry);
    },
    finish() {
      const group = new THREE.Group();
      group.name = name;
      for (const [material, geometries] of parts) {
        const flat = geometries.map(g => g.index ? g.toNonIndexed() : g);
        const mesh = new THREE.Mesh(mergeGeometries(flat), material);
        mesh.castShadow = mesh.receiveShadow = true;
        group.add(mesh);
        for (const g of new Set([...geometries, ...flat])) g.dispose();
      }
      return group;
    }
  };
}

function shell(profile, segments = 72) {
  return new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), segments);
}

function ring(radius, thickness, y) {
  return new THREE.TorusGeometry(radius, thickness, 7, 72).rotateX(Math.PI / 2).translate(0, y, 0);
}

function studRow(shape, radius, y, material) {
  for (let i = 0; i < 18; i++) {
    const a = turn * i / 18;
    const stud = new THREE.CylinderGeometry(.015, .017, .019, 6);
    shape.add(stud.translate(radius * Math.cos(a), y, radius * Math.sin(a)), material);
  }
}

export function buildChamber(materials) {
  const shape = sculpt('Câmara de combustão');
  const profile = [
    [-.495,.677],[-.46,.667],[-.38,.592],[-.26,.506],[-.13,.410],
    [-.025,.340],[.065,.312],[.124,.320],[.20,.357],[.275,.388],
    [.375,.407],[.445,.410],[.49,.422]
  ];
  shape.add(shell(profile), materials.dark);
  // A scalloped outer skin catches narrow highlights along the cast tube bundles.
  const ribs = 90, segments = ribs * 4;
  const jacket = shell(profile, segments);
  const pos = jacket.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const radius = Math.hypot(x,z);
    const relief = .0065 * (1 + Math.cos(ribs * Math.atan2(x,z))) / radius;
    pos.setXYZ(i, x * (1 + relief), pos.getY(i), z * (1 + relief));
  }
  jacket.computeVertexNormals();
  shape.add(jacket, materials.brushed);
  shape.add(shell([...profile].reverse().map(([y,r])=>[y,r-.023])), materials.dark);

  // Outer retaining bands, with a slightly tarnished collector collar.
  for (const [y,r] of [[-.48,.673],[-.37,.584],[-.12,.403],[.192,.358],[.378,.415]]) {
    shape.add(ring(r,.012,y), materials.steel);
  }
  shape.add(ring(.414,.029,.427), materials.copper);
  shape.add(shell([[.454,.415],[.457,.457],[.483,.457],[.488,.424]]), materials.steel);
  studRow(shape,.436,.491,materials.aluminum);
  return shape.finish();
}

function etchedFace(brushed) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 79943;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let y=0;y<size;y++) {
    for (let x=0;x<size;x++) {
      const offset = (y * size + x) * 4;
      const r = Math.hypot(x-size/2,y-size/2);
      const base = 193 + Math.sin(r*1.9)*8 + random()*13;
      pixels.set([base,base*.92,base*.80,255], offset);
    }
  }
  // Decorative recessed dots and a highlight on one edge mimic a pitted
  // metal face. The same texture carries the detail through the mip levels.
  for (let i=0; i<630; i++) {
    const x = 3+Math.floor(random()*(size-6));
    const y = 3+Math.floor(random()*(size-6));
    const radius = 1+random()*1.35;
    for (let oy=-2;oy<=2;oy++) {
      for (let ox=-2;ox<=2;ox++) {
        const d = Math.hypot(ox,oy)/radius;
        if (d>1) continue;
        const shade = d>.70 && oy>0 ? 233 : 38 + 35*d;
        pixels.set([shade,shade*.94,shade*.86,255],4*((y+oy)*size+x+ox));
      }
    }
  }
  const texture = new THREE.DataTexture(pixels,size,size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  const face = brushed.clone();
  face.color.set(0xffffff);
  face.map = texture;
  face.bumpMap = texture;
  face.bumpScale = .004;
  face.roughness = .54;
  return face;
}

export function buildInjector(materials) {
  const shape = sculpt('Placa injetora');
  shape.add(shell([[-.08,.367],[-.075,.437],[-.056,.444],[-.040,.428],[.041,.427],[.046,.449],[.073,.449],[.079,.376]]),materials.steel);
  shape.add(ring(.426,.008,0),materials.copper);
  shape.add(ring(.384,.010,.077),materials.aluminum);
  shape.add(ring(.380,.008,-.078),materials.aluminum);
  const face = etchedFace(materials.brushed);
  shape.add(new THREE.CircleGeometry(.382,72).rotateX(-Math.PI/2).translate(0,.076,0), face);
  shape.add(new THREE.CircleGeometry(.378,72).rotateX(Math.PI/2).translate(0,-.077,0), face);
  studRow(shape,.415,.084,materials.aluminum);
  return shape.finish();
}
