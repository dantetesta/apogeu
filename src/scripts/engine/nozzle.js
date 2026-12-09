import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const heightAt = v => -0.83 + 1.66 * v;
const radiusAt = v => 1.12 - 0.44 * (0.56 * v + 0.44 * v * v);

function bellSurface(inside) {
  const segments = inside ? 128 : 384;
  const levels = inside ? 8 : 16;
  const positions = [], colors = [], indices = [];
  const tint = new THREE.Color();
  const heat = new THREE.Color();
  for (let row = 0; row <= levels; row++) {
    const v = row / levels;
    for (let j = 0; j < segments; j++) {
      const a = TAU * j / segments;
      const ridge = 0.5 + 0.5 * Math.cos(64 * a);
      const r = radiusAt(v) + (inside ? -0.024 + ridge * 0.0018 : ridge * 0.008);
      positions.push(r * Math.sin(a), heightAt(v), r * Math.cos(a));
      const streak = Math.cos(a * 7 + v * 2) * 0.055 + Math.sin(a * 23 + v * 7) * 0.024;
      if (inside) {
        const soot = 0.11 + 0.12 * (1 - v);
        tint.setRGB(soot * 1.08, soot, soot * 0.94);
      } else {
        const patina = 0.5 + 0.5 * Math.sin(v * 16 + Math.sin(a * 3 + v) * 0.8);
        tint.setRGB(0.60, 0.63, 0.68);
        heat.setRGB(0.48, 0.36, 0.31);
        tint.lerp(heat, patina * (0.20 + 0.65 * (1 - v)));
      }
      tint.multiplyScalar(0.77 + 0.2 * ridge + streak);
      colors.push(tint.r, tint.g, tint.b);
      if (row === levels) continue;
      const left = row * segments + j;
      const right = row * segments + (j + 1) % segments;
      const upLeft = left + segments, upRight = right + segments;
      if (inside) indices.push(left, upLeft, right, right, upLeft, upRight);
      else indices.push(left, right, upLeft, right, upRight, upLeft);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function lathe(points) {
  return new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)),96);
}

export function buildNozzle(materials) {
  const nozzle = new THREE.Group();
  nozzle.name = 'Extensão do bocal';
  // Vertex tint on the surface keeps longitudinal ribbing visible at grazing angles.
  const outer = materials.steel.clone();
  outer.color.set(0xffffff);
  outer.vertexColors = true;
  outer.metalness = 0.72;
  outer.roughness = 0.46;
  const inner = materials.dark.clone();
  inner.color.set(0xffffff);
  inner.vertexColors = true;
  inner.metalness = 0.40;
  inner.roughness = 0.82;
  nozzle.add(new THREE.Mesh(bellSurface(false), outer), new THREE.Mesh(bellSurface(true), inner));

  // Rolled rim at the open end, plus the raised bands which break up the silhouette.
  const bands = [
    lathe([[1.096,-.818],[1.099,-.83],[1.125,-.83],[1.133,-.819],[1.132,-.798],[1.118,-.791]]),
    lathe([[.686,.795],[.717,.798],[.727,.804],[.727,.825],[.72,.83],[.655,.83],[.655,.810]])
  ];
  for (const v of [.16,.38,.60,.78]) {
    const r = radiusAt(v), y = heightAt(v);
    bands.push(lathe([[r+.007,y-.016],[r+.019,y-.013],[r+.020,y+.009],[r+.006,y+.016]]));
  }
  const bandGeometry = mergeGeometries(bands);
  bands.forEach(g => g.dispose());
  nozzle.add(new THREE.Mesh(bandGeometry, materials.brushed));

  const fasteners = new THREE.InstancedMesh(new THREE.CylinderGeometry(.012,.012,.014,6),materials.aluminum,32);
  const pose = new THREE.Object3D();
  for (let j = 0; j < fasteners.count; j++) {
    const a = j * TAU / fasteners.count;
    pose.position.set(.704 * Math.sin(a), .823, .704 * Math.cos(a));
    pose.rotation.y = a;
    pose.updateMatrix();
    fasteners.setMatrixAt(j, pose.matrix);
  }
  nozzle.add(fasteners);
  nozzle.traverse(object => {
    if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; }
  });
  return nozzle;
}
