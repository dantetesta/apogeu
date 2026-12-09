import * as THREE from 'three';
import { buildMount } from './mount.js';
import { buildPump } from './pump.js';
import { buildGenerator, buildLines, buildManifold } from './lines.js';
import { buildInjector, buildChamber } from './chamber.js';
import { buildNozzle } from './nozzle.js';

// Display positions are composed for a museum-style illustration, in scene space.
const assemblies = [
  {id:'mount', make:buildMount, center:[0,1.65,0], travel:[0,1.55,0], anchor:[.27,.21,0]},
  {id:'pump', make:buildPump, center:[-.62,1.32,-.04], travel:[-1.22,.72,.10], anchor:[-.30,.16,.22]},
  {id:'generator', make:buildGenerator, center:[-.43,.76,.29], travel:[-1.03,.28,.75], anchor:[-.04,0,.19]},
  {id:'lines', make:buildLines, center:[.57,.92,.10], travel:[1.25,.72,.46], anchor:[.18,.02,.19]},
  {id:'injector', make:buildInjector, center:[0,1.13,0], travel:[0,.51,0], anchor:[.43,.04,-.13]},
  {id:'chamber', make:buildChamber, center:[0,.55,0], travel:[0,-.21,0], anchor:[.30,-.10,.19]},
  {id:'manifold', make:buildManifold, center:[0,.052,0], travel:[0,-.90,0], anchor:[-.58,.04,.27]},
  {id:'nozzle', make:buildNozzle, center:[0,-.78,0], travel:[0,-1.71,0], anchor:[.74,-.59,.48]},
];

export function createEngine(materials) {
  const root = new THREE.Group();
  const parts = new Map();
  const sharedMaterials = new Set(Object.values(materials));
  const highlights = new Map();
  for (const assembly of assemblies) {
    const group = assembly.make(materials);
    group.name = assembly.id;
    group.userData.partId = assembly.id;
    group.position.fromArray(assembly.center);
    group.traverse(object => {
      if (!object.isMesh) return;
      object.userData.partId = assembly.id;
      object.userData.restMaterial = object.material;
    });
    root.add(group);
    parts.set(assembly.id,group);
  }
  function highlight(id) {
    for(const [key,group] of parts) {
      group.traverse(mesh => {
        if(!mesh.isMesh) return;
        const base = mesh.userData.restMaterial;
        if(key !== id) { mesh.material = base; return; }
        if(!highlights.has(base)) {
          const material = base.clone();
          if(material.emissive) {material.emissive.set(0xe65e32);material.emissiveIntensity=.16;}
          highlights.set(base,material);
        }
        mesh.material = highlights.get(base);
      });
    }
  }
  function setExpansion(value) {
    const t = THREE.MathUtils.clamp(value,0,1);
    for (const part of assemblies) {
      const group = parts.get(part.id);
      group.position.set(
        part.center[0]+part.travel[0]*t,
        part.center[1]+part.travel[1]*t,
        part.center[2]+part.travel[2]*t
      );
    }
  }
  function getAnchor(id,out) {
    const descriptor=assemblies.find(part=>part.id===id);
    out.fromArray(descriptor.anchor);
    return parts.get(id).localToWorld(out);
  }
  function dispose() {
    const ownedMaterials = new Set(), geometries = new Set(), textures = new Set();
    root.traverse(mesh=>{
      if(!mesh.isMesh) return;
      const material=mesh.userData.restMaterial;
      if(!sharedMaterials.has(material)) ownedMaterials.add(material);
      geometries.add(mesh.geometry);
      if(mesh.isInstancedMesh) mesh.dispose();
    });
    const sharedTextures = new Set();
    for(const m of sharedMaterials) for(const v of Object.values(m)) if(v?.isTexture) sharedTextures.add(v);
    for(const m of ownedMaterials) {
      for(const v of Object.values(m)) if(v?.isTexture && !sharedTextures.has(v)) textures.add(v);
      m.dispose();
    }
    for(const geometry of geometries) geometry.dispose();
    for(const mat of highlights.values()) mat.dispose();
    for(const tex of textures) tex.dispose();
  }
  return {root,parts,setExpansion,highlight,getAnchor,dispose};
}
