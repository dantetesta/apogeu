import * as THREE from 'three';
import { makeRocket } from '../rocket.js';

// The cut planes follow existing seams on the painted exhibit mesh.
const sections = [
  {id:'sic', seam:6.08, radius:.699, mark:2.95, spread:-1.78},
  {id:'sii', seam:8.75, radius:.451, mark:7.15, spread:-.40},
  {id:'sivb', seam:10.34, radius:.454, mark:9.51, spread:1.02},
  {id:'apollo', seam:11.76, radius:.084, mark:11.21, spread:2.18},
  {id:'escape', seam:13, radius:.07, mark:12.44, spread:3.15}
];

function splitByStage(source, parts) {
  for (const mesh of source.children) {
    const geometry = mesh.geometry;
    const position = geometry.attributes.position;
    const triangles = sections.map(() => []);
    for (let offset=0;offset<position.count;offset+=3) {
      const middle = (position.getY(offset)+position.getY(offset+1)+position.getY(offset+2))/3;
      // The tower has exposed support rods around the tip of the command module.
      const index = !mesh.material.map && middle>11.57 ? 4 : sections.findIndex(stage=>middle<stage.seam);
      triangles[Math.max(0,index)].push(offset,offset+1,offset+2);
    }
    triangles.forEach((indices,i) => {
      if (!indices.length) return;
      const cut = new THREE.BufferGeometry();
      for (const [key,attribute] of Object.entries(geometry.attributes)) {
        const size=attribute.itemSize;
        const array=new Float32Array(indices.length*size);
        indices.forEach((index,j)=>{
          for(let k=0;k<size;k++) array[j*size+k]=attribute.array[index*size+k];
        });
        cut.setAttribute(key,new THREE.BufferAttribute(array,size,attribute.normalized));
      }
      parts.get(sections[i].id).add(new THREE.Mesh(cut,mesh.material));
    });
    geometry.dispose();
  }
}

export function createVehicle(materials) {
  const root = new THREE.Group();
  root.scale.setScalar(.36);
  const parts = new Map(sections.map(({id}) => [id,new THREE.Group()]));
  const source = makeRocket();
  const owned = new Set(source.children.map(mesh=>mesh.material));
  splitByStage(source,parts);
  source.clear();
  function detail(stage, geometry, material) {
    parts.get(stage).add(new THREE.Mesh(geometry,material));
  }
  function displayCap(stage,y,radius,faceUp) {
    const disk=new THREE.CircleGeometry(radius,48);
    disk.rotateX(faceUp ? -Math.PI/2 : Math.PI/2).translate(0,y,0);
    detail(stage,disk,materials.dark);
    const ring=new THREE.TorusGeometry(radius*.88,radius*.031,6,48);
    ring.rotateX(Math.PI/2).translate(0,y+(faceUp?.006:-.006),0);
    detail(stage,ring,materials.brushed);
    const dome=new THREE.SphereGeometry(radius*.72,36,12,0,Math.PI*2,0,Math.PI/2);
    dome.scale(1,.21,1);
    if(!faceUp) dome.rotateX(Math.PI);
    dome.translate(0,y,0);
    detail(stage,dome,materials.aluminum);
  }
  function bells(stage,y,locations,radius) {
    for(const [x,z] of locations) {
      const profile = [[radius*.87,0],[radius,.032],[radius*.86,.11],[radius*.33,.28],[radius*.23,.34]];
      const bell=new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),24);
      bell.translate(x,y-.32,z);
      detail(stage,bell,materials.dark);
      const lip=new THREE.TorusGeometry(radius*.94,.012,6,24);
      lip.rotateX(Math.PI/2).translate(x,y-.306,z);
      detail(stage,lip,materials.brushed);
    }
  }
  for(let i=0;i<sections.length-1;i++) {
    const current=sections[i],next=sections[i+1];
    displayCap(current.id,current.seam-.004,current.radius,true);
    if(next.id !== 'escape') displayCap(next.id,current.seam+.004,current.radius,false);
  }
  bells('sii',6.08,[[0,0],[.33,0],[-.33,0],[0,.33],[0,-.33]],.145);
  bells('sivb',8.75,[[0,0]],.185);

  const tinted = new Map();
  for(const [id,group] of parts) {
    group.name=id;
    group.position.y=-6.475;
    group.traverse(object=>{
      if(object.isMesh) {
        object.userData.partId=id;
        object.userData.restMaterial=object.material;
      }
    });
    root.add(group);
  }
  return {root,parts,
    setExpansion(t) {
      for(const section of sections) parts.get(section.id).position.y=-6.475+t*section.spread;
    },
    setAspect(aspect) {
      // Wide cabinets display the rocket diagonally to give its length more room.
      root.rotation.z = -THREE.MathUtils.lerp(.14,1.00,THREE.MathUtils.smoothstep(aspect,.86,1.62));
    },
    getAnchor(id,out) {
      const section=sections.find(item=>item.id===id);
      out.set(section.radius*.65,section.mark,section.radius*.34);
      return parts.get(id).localToWorld(out);
    },
    highlight(id) {
      for(const [key,group] of parts) group.traverse(object=>{
        if(!object.isMesh) return;
        const base=object.userData.restMaterial;
        if(key!==id) {object.material=base;return;}
        if(!tinted.has(base)) {
          const accent=base.clone();
          accent.emissive.set(0xe65e32);
          accent.emissiveIntensity=.12;
          tinted.set(base,accent);
        }
        object.material=tinted.get(base);
      });
    },
    dispose() {
      root.traverse(mesh=>mesh.geometry?.dispose());
      for(const material of owned) {material.map?.dispose();material.dispose();}
      for(const material of tinted.values()) material.dispose();
    }
  };
}
