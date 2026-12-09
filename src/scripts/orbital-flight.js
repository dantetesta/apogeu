import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createVehicle } from './engine/vehicle-model.js';
import { events } from './mission-clock.js';

const smooth=(t,a,b)=>THREE.MathUtils.smoothstep(t,a,b);
const travel=(t,start)=>Math.max(0,t-start);
function metal(color,metalness=.45,roughness=.46) {
  return new THREE.MeshStandardMaterial({color,metalness,roughness});
}
function shell(parent,geometry,material,x,y,z) {
  const m=new THREE.Mesh(geometry,material);
  m.position.set(x,y,z);parent.add(m);return m;
}

function spacecraft(paint,silver,dark,gold) {
  const ship=new THREE.Group();
  const command=new THREE.Group();ship.add(command);
  const round=(bottom,top,height,y,material,parent=ship)=>shell(parent,new THREE.CylinderGeometry(top,bottom,height,48),material,0,y,0);
  round(.247,.247,.43,11.295,silver);
  round(.245,.046,.245,11.632,paint,command);
  round(.235,.245,.018,11.510,dark,command);
  round(.05,.05,.029,11.768,silver,command);
  round(.248,.248,.018,11.50,dark);
  round(.24,.24,.018,11.08,dark);
  round(.14,.063,.17,11.00,dark);
  for(let k=0;k<6;k++){
    const a=k*Math.PI/3;
    const panel=shell(ship,new THREE.CylinderGeometry(.249,.249,.31,10,1,true,a+.08,.50),k%2?silver:paint,0,11.30,0);
    panel.castShadow=true;
    const pod=shell(ship,new THREE.BoxGeometry(.058,.038,.045),gold,.245*Math.sin(a),11.42,.245*Math.cos(a));
    pod.rotation.y=a;
  }
  for(const a of [-.48,.45,2.5]){
    const port=shell(command,new THREE.CircleGeometry(.033,5),dark,.17*Math.sin(a),11.60,.17*Math.cos(a));
    port.rotation.set(-.62,a,0,'YXZ');
  }
  command.position.y=11.62;
  for(const part of command.children) part.position.y-=11.62;
  return {ship,command};
}

function plume(length,radius,color) {
  const material=new THREE.ShaderMaterial({
    uniforms:{tick:{value:0},tint:{value:new THREE.Color(color)},intensity:{value:1}},
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    vertexShader:`varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;uniform float tick,intensity;uniform vec3 tint;
    void main(){float axis=1.-st.y;float ray=sin(st.x*62.83+sin(axis*9.-tick*7.))*0.10;
    float haze=(.93-axis*.71+ray)*pow(st.y,.82);vec3 c=mix(tint,vec3(1.,.95,.81),pow(st.y,5.));
    gl_FragColor=vec4(c,clamp(haze*intensity,0.,1.));}`
  });
  const mesh=new THREE.Mesh(new THREE.ConeGeometry(radius,length,32,1,true),material);
  mesh.rotation.z=Math.PI;
  // ConeGeometry's broad base is at v=0. Reverse the shader UV to keep
  // the bright exhaust core at the bell after flipping the cone.
  const uv=mesh.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setY(i,1-uv.getY(i));
  return mesh;
}

function makeEarth(scene) {
  const texture=new THREE.TextureLoader().load('./images/earth-orbit.webp');
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  const planet=shell(scene,new THREE.SphereGeometry(155,112,72),new THREE.MeshStandardMaterial({map:texture,roughness:1}),0,-154,-147);
  planet.rotation.set(.84,2.65,-.25);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(156.6,112,72),new THREE.ShaderMaterial({
    side:THREE.BackSide,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`varying vec3 n,v;void main(){vec4 eye=modelViewMatrix*vec4(position,1.);v=normalize(-eye.xyz);n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*eye;}`,
    fragmentShader:`varying vec3 n,v;void main(){float f=pow(1.-clamp(abs(dot(normalize(n),normalize(v))),0.,1.),17.);gl_FragColor=vec4(.17,.57,1.,f*.8);}`
  }));
  planet.add(glow);
  let seed=51;
  function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
  const vertices=[];
  for(let i=0;i<1600;i++){
    const a=random()*2*Math.PI,y=random()*2-1,r=Math.sqrt(1-y*y);
    vertices.push(390*r*Math.cos(a),390*y,390*r*Math.sin(a));
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  scene.add(new THREE.Points(geo,new THREE.PointsMaterial({color:0xabb8cc,size:.21,transparent:true,opacity:.68,depthWrite:false})));
  return planet;
}

export function createOrbitalFlight(renderer,host,environment,requestDraw) {
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x030811);
  scene.environment=environment;scene.environmentIntensity=.64;
  const skyLight=new THREE.HemisphereLight(0xe3edff,0x6c87a6,1.45);
  const sun=new THREE.DirectionalLight(0xffeee1,3.15);sun.position.set(-8,13,11);
  const rim=new THREE.DirectionalLight(0x92b9ff,1.15);rim.position.set(3,-1,-9);
  scene.add(skyLight,sun,rim);
  const planet=makeEarth(scene);
  const silver=metal(0xbfc3c7,.69,.32),dark=metal(0x353b40),paint=metal(0xf1ede1,.19),gold=metal(0xaa844b,.65);
  const vehicle=createVehicle({dark,brushed:silver,aluminum:silver});
  const rig=vehicle.root;rig.scale.setScalar(1);scene.add(rig);
  const spacecraftGroup=vehicle.parts.get('apollo');
  spacecraftGroup.visible=false;
  const {ship:csm,command}=spacecraft(paint,silver,dark,gold);
  rig.add(csm);
  const centers={sic:3.04,sii:7.40,sivb:9.53,escape:12.34,apollo:11.4};
  const pivots={};
  for(const [id,y] of Object.entries(centers)){
    const g=id==='apollo'?csm:vehicle.parts.get(id);
    const pivot=new THREE.Group();rig.add(pivot);pivot.add(g);
    g.position.set(0,-y,0);pivots[id]=pivot;
  }
  // Four adapter petals leave with the S-IVB until spacecraft separation.
  const petals=[];
  for(let i=0;i<4;i++){
    const hinge=new THREE.Group(),a=i*Math.PI/2;
    const panel=new THREE.Mesh(new THREE.CylinderGeometry(.249,.454,.74,24,1,true,-Math.PI/4,Math.PI/2),
      new THREE.MeshStandardMaterial({color:0xebeadf,metalness:.25,roughness:.55,side:THREE.DoubleSide}));
    panel.position.set(0,.37,-.454);hinge.add(panel);
    const mount=new THREE.Group();mount.rotation.y=a;
    mount.position.y=10.34-centers.sivb;pivots.sivb.add(mount);mount.add(hinge);
    petals.push(hinge);
  }
  const lm=vehicle.parts.get('sivb');
  shell(lm,new THREE.CylinderGeometry(.255,.28,.17,8),gold,0,10.435,0);
  shell(lm,new THREE.DodecahedronGeometry(.215),silver,0,10.68,0);
  const jets=[];
  for(const [id,base,len,rad,col,points] of [
    ['sic',.06,3.5,.55,0xff9343,[[0,0],[.40,0],[-.40,0],[0,.40],[0,-.40]]],
    ['sii',5.78,1.9,.22,0x77a9ff,[[0,0],[.33,0],[-.33,0],[0,.33],[0,-.33]]],
    ['sivb',8.44,1.4,.20,0x87b5ff,[[0,0]]]]){
    for(const [x,z] of points){
      const jet=plume(len,rad,col);
      jet.position.set(x,base-centers[id]-len/2,z);pivots[id].add(jet);jets.push({id,jet});
    }
  }
  const camera=new THREE.PerspectiveCamera(38,1,.04,720);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;controls.enableZoom=false;controls.enabled=false;
  controls.addEventListener('change',requestDraw);
  let dragged=false,active=false;
  controls.addEventListener('start',()=>{dragged=true;});
  const focus=new THREE.Vector3(),axis=new THREE.Vector3(.17,.10,1).normalize(),offset=new THREE.Vector3();
  let prevDistance=1;
  function resize(){
    if(host.clientWidth && host.clientHeight) camera.setViewOffset(host.clientWidth,host.clientHeight,-host.clientWidth*(host.clientWidth<=580?.11:.22),0,host.clientWidth,host.clientHeight);
  }
  function setActive(value){
    if(active===value) return;
    active=value;controls.enabled=value;
    if(value){dragged=false;resize();}
  }
  function render(t){
    const {first,second,tower,parking,injection,coast,apollo,homeward,capsule}=events;
    const d1=travel(t,first), d2=travel(t,second), dt=travel(t,tower), d3=Math.min(travel(t,apollo),7);
    const dc=travel(t,capsule);
    rig.rotation.set(.08,.30+.085*(t-16),-.40-.50*smooth(t,16,parking)-.25*smooth(t,parking,apollo),'ZXY');
    for(const [id,center] of Object.entries(centers)){
      const p=pivots[id];p.position.set(0,center-6.475,0);p.rotation.set(0,0,0);p.visible=true;
    }
    function drift(id,d,speed,spin){
      const p=pivots[id];p.position.y-=d*speed+.05*d*d;p.position.x-=.065*d*d;
      p.rotation.z=spin*d;p.rotation.x=.038*d;p.visible=d<11;
    }
    drift('sic',d1,1.0,.032);drift('sii',d2,.58,-.045);
    pivots.escape.position.y+=dt*2.3;pivots.escape.position.x+=.22*dt*dt;pivots.escape.rotation.z=-.05*dt;pivots.escape.visible=dt<6;
    pivots.sivb.position.y-=.21*d3;
    pivots.apollo.position.y+=.20*d3;pivots.apollo.position.x+=.038*d3*d3;
    pivots.apollo.rotation.z=-.19*smooth(t,apollo,apollo+6);
    pivots.sivb.visible=t<homeward;
    command.position.set(.018*dc*dc,11.62+.16*dc,0);
    command.rotation.z=.84*smooth(t,capsule,capsule+6);
    for(const petal of petals){petal.position.set(0,d3*.038,.454+.21*d3);petal.rotation.x=.89*smooth(t,apollo,apollo+2)+.21*d3;}
    for(const {id,jet} of jets){
      const firing=id==='sic'?1-smooth(t,first-.7,first-.05):id==='sii'?smooth(t,first+.45,first+1.25)*(1-smooth(t,second-.6,second)):smooth(t,second+.5,second+1.5)*(1-smooth(t,parking-.65,parking)) + smooth(t,injection,injection+.65)*(1-smooth(t,coast-.65,coast));
      jet.visible=firing>.02;jet.material.uniforms.tick.value=t;jet.material.uniforms.intensity.value=firing*.92;
    }
    planet.rotation.y=2.65+(t-16)*.004;
    const earthScale=2.1-1.1*smooth(t,parking,apollo)+.5*smooth(t,homeward,capsule);
    planet.scale.setScalar(earthScale);
    planet.position.set(-16-18*smooth(t,parking,apollo),-155*earthScale-12*smooth(t,first,parking),-148-55*smooth(t,injection,apollo));
    // Tighten the tracking shot only after both halves have visibly parted.
    const firstZoom=smooth(t,first+1.5,first+6),secondZoom=smooth(t,second+1.1,second+6);
    const finalZoom=smooth(t,apollo+.9,apollo+6);
    const height=15.7-7.15*firstZoom-3.55*secondZoom-3.05*finalZoom-.86*smooth(t,capsule+1,capsule+6);
    focus.set(.038*d3*d3*finalZoom,5.95+2.98*firstZoom+1.43*secondZoom+1.04*finalZoom+.20*d3*finalZoom-6.475,0);
    rig.localToWorld(focus);
    if(t>=capsule) focus.lerp(command.getWorldPosition(offset),smooth(t,capsule,capsule+4));
    const dist=height/(2*Math.tan(38*Math.PI/360));
    if(dragged) {
      offset.subVectors(camera.position,controls.target).multiplyScalar(dist/prevDistance);
      camera.position.copy(focus).add(offset);
    }else camera.position.copy(focus).addScaledVector(axis,dist);
    controls.target.copy(focus);prevDistance=dist;controls.update();renderer.render(scene,camera);
  }
  return {render,resize,setActive,dispose(){
    controls.dispose();
    const geometries=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});
    for(const m of materials){if(m.map)textures.add(m.map);m.dispose();}
    for(const g of geometries)g.dispose();for(const tx of textures)tx.dispose();
  }};
}
