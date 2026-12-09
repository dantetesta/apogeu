import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function buildMount(materials) {
  const group = new THREE.Group();
  group.name = 'Suporte articulado';
  const batches = new Map();
  const { steel, brushed, aluminum, dark, black } = materials;
  function add(geometry, material, yaw = 0) {
    if (yaw) geometry.rotateY(yaw);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  function band(profile, material) {
    add(new THREE.LatheGeometry(profile.map(([r,y]) => new THREE.Vector2(r,y)), 64), material);
  }
  function bead(radius, y, thickness, material) {
    add(new THREE.TorusGeometry(radius,thickness,8,64).rotateX(Math.PI/2).translate(0,y,0),material);
  }
  function cylinder(radius, depth, x, y, z, material, yaw, sides=24) {
    add(new THREE.CylinderGeometry(radius,radius,depth,sides).translate(x,y,z),material,yaw);
  }

  // Turned shoulders, a recessed seam and a polished spherical articulation.
  band([[.39,-.25],[.47,-.25],[.49,-.227],[.49,-.188],[.46,-.17],[.34,-.17],[.32,-.19],[.39,-.25]],brushed);
  band([[.315,-.185],[.428,-.185],[.422,-.11],[.404,-.094],[.275,-.094]],steel);
  bead(.413,-.111,.013,black);
  add(new THREE.SphereGeometry(.255,48,28).scale(1,.92,1).translate(0,.012,0),brushed);
  band([[.225,-.082],[.318,-.086],[.332,-.066],[.330,.012],[.312,.042],[.257,.045],[.245,.022]],aluminum);
  bead(.319,.019,.009,steel);
  cylinder(.11,.04,0,.233,0,steel,0);
  cylinder(.135,.033,0,.257,0,brushed,0);
  bead(.116,.27,.005,dark);

  const gusset = new THREE.Shape();
  gusset.moveTo(.195,-.174);
  gusset.lineTo(.548,-.174);
  gusset.quadraticCurveTo(.564,-.162,.543,-.15);
  gusset.bezierCurveTo(.452,-.126,.370,-.053,.322,.07);
  gusset.quadraticCurveTo(.314,.101,.284,.101);
  gusset.lineTo(.226,.101);
  gusset.quadraticCurveTo(.209,.091,.209,.065);
  gusset.closePath();
  for(let i=0;i<4;i++) {
    const yaw = i*Math.PI/2;
    // Cast feet, gusset webs and fastened trunnion covers give each side a distinct profile.
    add(new THREE.BoxGeometry(.245,.070,.225).translate(.473,-.209,0),aluminum,yaw);
    for(const z of [-.075,.075]) {
      const rib = new THREE.ExtrudeGeometry(gusset,{depth:.028,bevelEnabled:true,bevelThickness:.009,bevelSize:.008,bevelSegments:2,curveSegments:6});
      add(rib.translate(0,0,z-.014),aluminum,yaw);
      cylinder(.032,.013,.544,-.17,z,steel,yaw);
      cylinder(.022,.026,.544,-.15,z,brushed,yaw,6);
    }
    const pin = (r,h,x,material,sides=32) => add(new THREE.CylinderGeometry(r,r,h,sides).rotateZ(-Math.PI/2).translate(x,.035,0),material,yaw);
    pin(.118,.087,.277,dark);
    pin(.115,.024,.324,brushed);
    pin(.082,.015,.341,steel);
    pin(.050,.019,.353,aluminum,6);
  }
  for(let i=0;i<16;i++) {
    const angle=(i+.5)*Math.PI/8;
    cylinder(.021,.014,.447,-.169,0,brushed,angle,6);
  }
  for(const [material,pieces] of batches) {
    const flat=pieces.map(piece => piece.index ? piece.toNonIndexed() : piece);
    const geometry=mergeGeometries(flat);
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
    for(const piece of new Set([...pieces,...flat])) piece.dispose();
  }
  return group;
}
