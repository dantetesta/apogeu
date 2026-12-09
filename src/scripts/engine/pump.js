import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const axis = new THREE.Vector3(0, 1, 0);

// Exterior casting for the museum cutaway. The soft, asymmetric scroll catches
// a travelling highlight when the visitor turns the exhibit.
function scrollShell() {
  const vertices = [], faces = [];
  const segments = 54, sides = 14;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = .35 + t * TAU;
    const radius = .182 + t * .084;
    const thickness = .060 + t * .071;
    for (let j = 0; j <= sides; j++) {
      const cross = j / sides * TAU;
      const outer = radius + thickness * Math.cos(cross);
      vertices.push(-.185 + Math.cos(angle) * outer, Math.sin(angle) * outer, .035 + Math.sin(cross) * thickness * 1.2);
      if (i < segments && j < sides) {
        const a = i*(sides+1)+j, b = a+sides+1;
        faces.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  shell.setIndex(faces);
  shell.computeVertexNormals();
  return shell;
}

export function buildPump(materials) {
  const group = new THREE.Group();
  group.name = 'Turbobomba';
  const parts = new Map();
  const v = (x,y,z) => new THREE.Vector3(x,y,z);
  function add(material, geometry) {
    geometry.deleteAttribute('uv');
    if (!parts.has(material)) parts.set(material,[]);
    parts.get(material).push(geometry);
  }
  function shell(center,scale,material) {
    add(material,new THREE.SphereGeometry(1,32,16).scale(...scale).translate(...center));
  }
  function boss(center,normal,radius,length,material,sides=30) {
    const rotation = new THREE.Quaternion().setFromUnitVectors(axis,normal);
    add(material,new THREE.CylinderGeometry(radius,radius,length,sides).applyQuaternion(rotation).translate(...center.toArray()));
  }
  function port(center, normal, radius, bolts=8) {
    const outer = center.clone().addScaledVector(normal,.032);
    boss(center,normal,radius+.029,.055,materials.brushed);
    boss(outer,normal,radius*.83,.014,materials.dark);
    const tangent = Math.abs(normal.y)<.9 ? axis : v(1,0,0);
    const u = new THREE.Vector3().crossVectors(tangent,normal).normalize();
    const w = new THREE.Vector3().crossVectors(normal,u);
    for(let i=0;i<bolts;i++){
      const angle=(i+.5)*TAU/bolts;
      const point=outer.clone().addScaledVector(u,(radius+.011)*Math.cos(angle)).addScaledVector(w,(radius+.011)*Math.sin(angle));
      boss(point,normal,.015,.022,materials.aluminum,6);
    }
  }
  function rib(start,end,radius,material) {
    const a=v(...start), b=v(...end);
    boss(a.clone().lerp(b,.5),b.clone().sub(a).normalize(),radius,a.distanceTo(b),material,8);
  }
  function duct(points,radius,material) {
    const curve=new THREE.CatmullRomCurve3(points.map(p=>v(...p)));
    add(material,new THREE.TubeGeometry(curve,22,radius,12,false));
    return curve.getTangent(1).normalize();
  }

  shell([-.18,-.015,-.05],[.32,.31,.23],materials.steel);
  add(materials.steel,scrollShell());
  shell([.20,.02,-.015],[.265,.22,.22],materials.brushed);
  shell([.41,.025,-.025],[.22,.23,.24],materials.dark);
  const front=v(0,0,1), right=v(1,0,0);
  boss(v(-.185,-.018,.126),front,.223,.078,materials.steel);
  port(v(-.185,-.018,.187),front,.184,12);
  shell([-.185,-.018,.211],[.124,.124,.087],materials.brushed);
  boss(v(-.185,-.018,.292),front,.064,.027,materials.aluminum,12);
  for(let i=0;i<8;i++){
    const a=(i+.15)*TAU/8;
    const radial=(r,z)=>[-.185+Math.cos(a)*r,-.018+Math.sin(a)*r,z];
    rib(radial(.078,.272),radial(.15,.207),.008,materials.steel);
  }
  [ [.285,.235], [.36,.241], [.46,.232], [.54,.194] ].forEach(([x,r])=>{
    boss(v(x,.025,-.025),right,r,.022,materials.steel);
  });
  port(v(.594,.026,-.025),right,.149);
  const upward=duct([[-.035,.227,.038],[.086,.244,.033],[.159,.295,.010],[.165,.382,-.012]],.091,materials.steel);
  port(v(.165,.382,-.012),upward,.106);
  const branch=duct([[-.362,-.134,-.06],[-.436,-.181,-.092],[-.502,-.181,-.163],[-.539,-.12,-.228]],.083,materials.brushed);
  port(v(-.539,-.12,-.228),branch,.092);
  // Cast mounting ears and contrasting external fittings.
  for (const x of [-.34,.31]) {
    add(materials.steel,new THREE.BoxGeometry(.15,.065,.35).translate(x,-.267,-.054));
    rib([x,-.268,.058],[x,-.133,.014],.048,materials.brushed);
    for (const z of [-.17,.055]) boss(v(x,-.228,z),axis,.034,.027,materials.aluminum,6);
  }
  const line=[[.44,.147,.137],[.382,.208,.185],[.202,.215,.20],[.105,.157,.217],[.041,.113,.194]];
  duct(line,.014,materials.copper);
  for (const p of [line[0],line.at(-1)]) boss(v(...p),front,.03,.042,materials.brushed,6);

  for(const [material,geometries] of parts) {
    const flat=geometries.map(g=>g.index ? g.toNonIndexed() : g);
    const batch = new THREE.Mesh(mergeGeometries(flat),material);
    batch.castShadow = batch.receiveShadow = true;
    group.add(batch);
    for(const g of new Set([...geometries,...flat])) g.dispose();
  }
  group.scale.set(1.13,1.06,1.32);
  return group;
}
