import * as THREE from 'three';

// Batch the gantry steelwork: each material draws its beams in one pass.
function steelwork(parent) {
  const batches = new Map();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const pose = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const direction = new THREE.Vector3();
  function record(material) {
    pose.updateMatrix();
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(pose.matrix.clone());
  }
  return {
    box(x, y, z, w, h, d, material) {
      pose.position.set(x, y, z);
      pose.quaternion.identity();
      pose.scale.set(w, h, d);
      record(material);
    },
    beam(start, end, thickness, material) {
      direction.set(end[0]-start[0], end[1]-start[1], end[2]-start[2]);
      pose.position.set((start[0]+end[0])/2, (start[1]+end[1])/2, (start[2]+end[2])/2);
      pose.scale.set(thickness, direction.length(), thickness);
      pose.quaternion.setFromUnitVectors(up, direction.normalize());
      record(material);
    },
    finish() {
      for (const [material, matrices] of batches) {
        const mesh = new THREE.InstancedMesh(cube, material, matrices.length);
        matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
      }
    }
  };
}

export function createPad(scene) {
  const pad = new THREE.Group();
  const surface = (color, metalness, roughness) => new THREE.MeshStandardMaterial({color, metalness, roughness});
  const rust = surface(0x96452f, .31, .67);
  const painted = surface(0xab5742, .23, .65);
  const steel = surface(0x545961, .52, .65);
  const lightSteel = surface(0x9b9b93, .42, .57);
  const charcoal = surface(0x2b3031, .31, .83);
  const concrete = surface(0x88847b, .02, .96);
  const railing = surface(0xafa37c, .32, .72);
  const build = steelwork(pad);
  const {box, beam} = build;

  // Four deck sections leave the exhaust opening beneath the engines.
  box(-2.00,-.28,0,2.35,.50,4.65,steel);
  box(1.68,-.28,0,1.71,.50,4.65,steel);
  for (const z of [-1.55,1.55]) box(0,-.28,z,1.65,.50,1.55,steel);
  for (const z of [-2.34,2.34]) {
    for (let x=-3.08;x<2.53;x+=.33) {
      box(x,-.25,z,.14,.12,.02,charcoal);
      box(x,.08,z,.014,.21,.014,railing);
    }
    box(-.32,.17,z,5.65,.017,.017,railing);
  }
  for (const x of [-2.65,1.92]) {
    for (const z of [-1.75,1.75]) box(x,-.56,z,.56,.21,.63,concrete);
  }
  for (const x of [-.58,.58]) for (const z of [-.58,.58]) {
    box(x,-.025,z,.20,.16,.24,charcoal);
  }

  const cx=-1.76, cz=-1.16, half=.63, bay=.74, levels=15;
  const corners=[[-half,-half],[half,-half],[half,half],[-half,half]];
  for (const [x,z] of corners) box(cx+x,5.56,cz+z,.085,11.18,.085,rust);
  for (let floor=0;floor<levels;floor++) {
    const y=floor*bay, top=y+bay;
    for (let i=0;i<4;i++) {
      const [ax,az]=corners[i], [bx,bz]=corners[(i+1)%4];
      beam([cx+ax,y,cz+az],[cx+bx,y,cz+bz],.048,painted);
      beam([cx+ax,y,cz+az],[cx+bx,top,cz+bz],.031,rust);
      beam([cx+bx,y,cz+bz],[cx+ax,top,cz+az],.031,rust);
    }
    box(cx,y+.026,cz,1.38,.049,1.38,steel);
    // Elevator shaft, pipe risers and a switchback stair between platforms.
    for(let step=0;step<9;step++) {
      const walk=(step+.5)/9;
      box(cx-.21,y+walk*bay,cz+(floor%2?1:-1)*(.48-walk*.96),.38,.028,.13,lightSteel);
    }
    if (floor%2===0) {
      box(cx,top-.19,cz-.65,1.32,.018,.018,railing);
      box(cx-.65,top-.19,cz,.018,.018,1.32,railing);
    }
  }
  box(cx+.26,5.38,cz-.11,.34,10.8,.36,charcoal);
  for (let n=0;n<5;n++) {
    const x=cx-.36+n*.145;
    box(x,5.36,cz+.68,.035,10.68,.035,n%2?charcoal:lightSteel);
  }
  box(cx,11.13,cz,1.52,.12,1.52,painted);
  box(cx-.2,11.44,cz,.55,.52,.62,steel);
  box(cx,11.74,cz,1.18,.075,.67,rust);

  // The hammerhead crane reads against the sky above the service levels.
  const boomY=12.0;
  for(const z of [cz-.15,cz+.15]) {
    beam([cx-1.02,boomY,z],[cx+1.66,boomY,z],.042,painted);
    beam([cx-1.02,boomY+.22,z],[cx+1.66,boomY+.22,z],.036,rust);
    for(let i=0;i<12;i++) {
      let left=cx-1.02+i*.22;
      beam([left,boomY,z],[left+.22,boomY+.22,z],.022,painted);
    }
  }
  box(cx-.79,boomY+.05,cz,.55,.33,.44,charcoal);
  box(cx+1.49,boomY-.35,cz,.012,.67,.012,steel);
  box(cx-.36,12.34,cz,.024,.58,.024,lightSteel);
  // Concrete approach, service road and storage outside the exhaust opening.
  box(-3,-.664,-4.25,10,.024,3.8,concrete);
  box(-13,-.662,-5,12,.021,1.04,steel);
  for(let i=0;i<6;i++) box(-8.7-i*1.6,-.646,-5,.53,.007,.025,railing);
  build.finish();
  const arms=[];
  for(const [y,length] of [[2.04,1.27],[4.86,1.31],[6.61,1.36],[8.42,1.49],[10.29,1.59]]) {
    const pivot=new THREE.Group();
    pivot.position.set(cx+.40,y,cz+.30);
    const truss=steelwork(pivot);
    truss.box(length/2,0,0,length,.065,.21,steel);
    for(const z of [-.125,.125]) {
      truss.box(length/2,.16,z,length,.024,.024,railing);
      truss.beam([0,-.20,z],[length,0,z],.033,rust);
      for(let k=0;k<5;k++) truss.box(k*length/4,.07,z,.017,.17,.017,railing);
    }
    truss.finish();pad.add(pivot);arms.push(pivot);
  }
  scene.add(pad);
  return {
    update(time) {
      const swing=THREE.MathUtils.smoothstep(time,-.6,1.5);
      for(const arm of arms) arm.rotation.y=-.51+swing*1.46;
    }
  };
}
