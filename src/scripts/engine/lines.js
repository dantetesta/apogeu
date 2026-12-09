import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const up = new THREE.Vector3(0, 1, 0);
const tau = Math.PI * 2;
const point = coordinates => new THREE.Vector3(...coordinates);

// A material batch retains the small casting seams and fasteners without a draw
// call per fitting. All dimensions are local exhibition-model coordinates.
function casting(materials, name) {
  const group = new THREE.Group();
  group.name = name;
  const batches = new Map();
  function add(finish, geometry, transform) {
    if (transform) geometry.applyMatrix4(transform);
    if (!batches.has(finish)) batches.set(finish, []);
    batches.get(finish).push(geometry);
  }
  function frame(position, direction) {
    return new THREE.Matrix4().compose(position,
      new THREE.Quaternion().setFromUnitVectors(up, direction.clone().normalize()),
      new THREE.Vector3(1, 1, 1));
  }
  function cylinder(position, direction, r, h, finish, sides = 24) {
    add(finish, new THREE.CylinderGeometry(r, r, h, sides), frame(position, direction));
  }
  function flange(position, direction, radius, finish = 'brushed', bolts = 8) {
    const pose = frame(position, direction);
    add(finish, new THREE.CylinderGeometry(radius, radius, .024, 32), pose);
    for (let i = 0; i < bolts; i++) {
      const a = i / bolts * tau;
      const bolt = new THREE.CylinderGeometry(radius*.086, radius*.086, .018, 6);
      bolt.translate(radius*.83*Math.cos(a), .019, radius*.83*Math.sin(a));
      add('aluminum', bolt, pose);
    }
  }
  function tube(vertices, radius, finish, segments = 28, sides = 12) {
    const path = new THREE.CatmullRomCurve3(vertices.map(point));
    add(finish, new THREE.TubeGeometry(path, segments, radius, sides, false));
    return path;
  }
  function collar(path, t, radius, depth = .018, finish = 'brushed') {
    cylinder(path.getPointAt(t), path.getTangentAt(t), radius, depth, finish);
  }
  function complete(center = true) {
    for (const [finish, pieces] of batches) {
      const merged = mergeGeometries(pieces);
      const mesh = new THREE.Mesh(merged, materials[finish]);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      for (const piece of pieces) piece.dispose();
    }
    if (center) {
      const midpoint = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
      for (const mesh of group.children) mesh.position.sub(midpoint);
    }
    return group;
  }
  return { add, cylinder, flange, tube, collar, complete };
}

export function buildLines(materials) {
  const model = casting(materials, 'Dutos e válvulas');
  const trunk = model.tube([
    [-.28,.61,-.04],[-.095,.61,-.01],[.09,.49,.02],[.19,.26,.035],
    [.19,-.07,.035],[.13,-.36,.02],[-.04,-.52,.045],[-.20,-.56,.13]
  ], .075, 'brushed', 38, 18);
  model.flange(trunk.getPointAt(0), trunk.getTangentAt(0).negate(), .112);
  model.flange(trunk.getPointAt(1), trunk.getTangentAt(1), .109);
  for (const t of [.16,.35,.52,.76,.83]) model.collar(trunk,t,.082,.019,'steel');
  const smaller = model.tube([
    [-.19,.54,.12],[-.03,.51,.15],[.065,.40,.17],[.085,.20,.18],
    [.08,-.15,.18],[.023,-.30,.20],[-.115,-.32,.22]
  ], .034,'steel');
  for (const t of [.18,.48,.74]) model.collar(smaller,t,.039,.016);
  const horizontal = new THREE.Vector3(.98,.02,.12).normalize();
  const valve = point([.20,.12,.06]);
  model.cylinder(valve,horizontal,.111,.19,'dark');
  model.flange(valve.clone().addScaledVector(horizontal,.095), horizontal,.122,'steel');
  model.cylinder(valve.clone().addScaledVector(horizontal,.132),horizontal,.070,.054,'aluminum');
  model.cylinder(valve.clone().addScaledVector(horizontal,.17),horizontal,.035,.032,'dark',6);
  model.add('steel',new THREE.BoxGeometry(.13,.11,.068).translate(.095,-.17,.10));
  const lead = model.tube([
    [.27,.19,.06],[.28,.24,.105],[.22,.28,.16],[.19,.33,.18],
    [.15,.42,.16],[.035,.53,.12],[-.10,.55,.10]
  ],.009,'copper',24,8);
  model.collar(lead,.14,.015,.027);
  return model.complete();
}

export function buildGenerator(materials) {
  const model = casting(materials, 'Gerador de gás');
  const axis = new THREE.Vector3(.10,.94,.32).normalize();
  const origin = point([.00,-.035,-.025]);
  const at = y => origin.clone().addScaledVector(axis,y);
  model.cylinder(origin,axis,.105,.27,'steel',36);
  model.flange(at(.145),axis,.134,'brushed');
  model.cylinder(at(.18),axis,.077,.057,'aluminum');
  model.cylinder(at(-.14),axis,.092,.05,'dark');
  for (const y of [-.105,-.078,.053,.081]) model.cylinder(at(y),axis,.110,.012,'brushed');
  const bend = model.tube([
    [.00,-.16,-.065],[-.014,-.205,-.064],[-.08,-.244,-.05],
    [-.15,-.24,-.005],[-.19,-.175,.04],[-.19,-.11,.065]
  ],.050,'brushed',26,16);
  model.flange(bend.getPointAt(1),bend.getTangentAt(1),.075,'steel',6);
  const branch = model.tube([
    [.015,.15,.025],[.11,.17,.035],[.171,.132,.055],[.186,.039,.076]
  ],.030,'steel');
  model.flange(branch.getPointAt(1),branch.getTangentAt(1),.050,'brushed',6);
  model.tube([[-.06,-.01,.055],[-.09,.045,.075],[-.085,.125,.085],[-.034,.172,.06]],.010,'copper',16,8);
  return model.complete();
}

export function buildManifold(materials) {
  const model = casting(materials, 'Coletor de escape');
  const radius = .664;
  model.add('steel',new THREE.TorusGeometry(radius,.088,16,80).rotateX(Math.PI/2));
  model.add('brushed',new THREE.TorusGeometry(radius+.082,.009,6,80).rotateX(Math.PI/2));
  for(let i=0;i<16;i++) {
    const a=i*tau/16;
    const seam=new THREE.TorusGeometry(.0895,.006,5,18);
    seam.rotateY(Math.PI/2-a).translate(radius*Math.cos(a),0,radius*Math.sin(a));
    model.add('brushed',seam);
  }
  const collector=model.tube([
    [.14,.00,.646],[.33,.037,.617],[.51,.12,.53],
    [.57,.25,.40],[.55,.32,.29]
  ],.091,'dark',31,20);
  model.flange(collector.getPointAt(1),collector.getTangentAt(1),.122,'brushed');
  for (const t of [.21,.40,.63,.79]) model.collar(collector,t,.097,.014,'steel');
  return model.complete(false);
}
