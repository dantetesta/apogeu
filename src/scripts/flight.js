import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeRocket } from './rocket.js';
import { createExhaust } from './exhaust.js';
import { createAtmosphere } from './atmosphere.js';
import { createPad } from './pad.js';

import { countdown, sampleAscent } from './ascent.js';
import { orbitCut, flightEnd, nextEvent } from './mission-clock.js';
import { createOrbitalFlight } from './orbital-flight.js';

function skyReflection(renderer) {
  const w = 128, h = 64;
  const radiance = new Float32Array(w*h*4);
  const light = new THREE.Vector3(-.69,.64,.34).normalize();
  const direction = new THREE.Vector3();
  for (let y=0;y<h;y++) {
    const elevation = ((y+.5)/h-.5)*Math.PI;
    for (let x=0;x<w;x++) {
      const azimuth = ((x+.5)/w-.5)*2*Math.PI;
      direction.set(Math.cos(elevation)*Math.cos(azimuth),Math.sin(elevation),Math.cos(elevation)*Math.sin(azimuth));
      const sun = 14*Math.pow(Math.max(0,direction.dot(light)),210);
      const sky = THREE.MathUtils.smoothstep(direction.y,-.13,.37);
      const haze = Math.exp(-9*Math.abs(direction.y))*.28;
      const i = 4*(y*w+x);
      radiance[i]=.14+.15*sky+haze+sun;
      radiance[i+1]=.15+.32*sky+haze+sun*.87;
      radiance[i+2]=.12+.62*sky+haze+sun*.74;
      radiance[i+3]=1;
    }
  }
  const texture = new THREE.DataTexture(radiance,w,h,THREE.RGBAFormat,THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const environment = generator.fromEquirectangular(texture);
  texture.dispose();
  generator.dispose();
  return environment;
}

export function startFlight(host, report) {
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  host.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const environment = skyReflection(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = .44;
  const camera = new THREE.PerspectiveCamera(39,1,.12,750);
  const controls = new OrbitControls(camera,renderer.domElement);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.rotateSpeed = .60;
  controls.maxPolarAngle = Math.PI-.035;
  const rocket = makeRocket();
  scene.add(rocket);
  const pad = createPad(scene);
  const atmosphere = createAtmosphere(scene);
  const exhaust = createExhaust(scene,rocket);

  let time = -countdown;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = true, frameId = 0, lastTimestamp = performance.now();
  let shadowTime = -Infinity, manuallyFramed = false;
  const focus = new THREE.Vector3(), previousFocus = new THREE.Vector3();
  const tripod = new THREE.Vector3(33,2.25,65);
  const state = {}, tracked = {};
  const viewShift = new THREE.Vector3();
  const movement = new THREE.Vector3();
  let orbital;
  function requestDraw() {
    if (visible && !frameId) frameId = requestAnimationFrame(draw);
  }
  function resetCamera() {
    previousFocus.set(0,5.75,0);
    controls.target.copy(previousFocus);
    camera.position.copy(tripod);
    camera.fov=13.6;
    camera.updateProjectionMatrix();
    manuallyFramed = false;
    controls.update();
  }
  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width,height,false);
    orbital?.resize();
    const mobile = matchMedia('(max-width:580px)').matches;
    camera.setViewOffset(width,height,-width*(mobile ? .13 : .23),0,width,height);
    requestDraw();
  }
  function draw(timestamp) {
    frameId = 0;
    if (!visible) return;
    const dt = Math.max(0,(timestamp-lastTimestamp)/1000);
    lastTimestamp = timestamp;
    if (!paused) time = Math.min(time+dt,flightEnd);
    if (!orbital && time >= orbitCut-2) orbital=createOrbitalFlight(renderer,host,environment.texture,requestDraw);
    const inSpace=time>=orbitCut;
    controls.enabled=!inSpace;
    orbital?.setActive(inSpace);
    host.style.opacity=String(Math.min(1,Math.abs(time-orbitCut)/.58));
    if(inSpace) orbital.render(time);
    else drawGround();
    report(time,paused,time>=flightEnd);
    if (!paused && time<flightEnd) requestDraw();
  }
  function drawGround(){
    sampleAscent(time,state);
    rocket.position.set(state.x,state.y,0);
    rocket.rotation.set(0,state.roll,-state.pitch,'ZXY');
    pad.update(time);

    // A ground-mounted telephoto camera pans from a fixed point. The visible
    // gap between the engine bells and the tower supplies a scale reference.
    sampleAscent(time-.35,tracked);
    const follow = THREE.MathUtils.smoothstep(time,1.8,9.8);
    const upperAir = THREE.MathUtils.smoothstep(time,10,36);
    focus.set(tracked.x+5.7*Math.sin(tracked.pitch),5.75+tracked.y*follow-2.15*upperAir,0);
    if (manuallyFramed) {
      movement.subVectors(focus,previousFocus);
      camera.position.add(movement);
    } else {
      const vibration=THREE.MathUtils.smoothstep(time,-4,.5)*(1-THREE.MathUtils.smoothstep(time,4,13));
      viewShift.set(
        vibration*(.014*Math.sin(time*28.5)+.006*Math.sin(time*48.1)),
        vibration*(.013*Math.sin(time*34.2)+.006*Math.sin(time*57.3)),0
      );
      focus.add(viewShift);
      camera.position.copy(tripod);
      // The telephoto operator follows the rocket; it recedes in the frame
      // before a gentle optical zoom picks it back up during ascent.
      const distance=camera.position.distanceTo(focus);
      const projectedHeight=Math.hypot(camera.position.x-focus.x,camera.position.z-focus.z)/distance;
      const frameHeight=(17.4+10*upperAir)*Math.max(.57,projectedHeight);
      camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(frameHeight/(2*distance)));
      camera.updateProjectionMatrix();
    }
    controls.target.copy(focus);
    previousFocus.copy(focus);
    controls.update();
    atmosphere.update(time,camera);
    exhaust.update(time);
    // Nearby moving objects need fresh shadows only while they are on the pad.
    if (time < 12 && (time < shadowTime || time-shadowTime > 1/24)) {
      renderer.shadowMap.needsUpdate = true;
      shadowTime = time;
    }
    renderer.render(scene,camera);

  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  controls.addEventListener('start',() => {manuallyFramed=true;});
  controls.addEventListener('change',requestDraw);
  resize();
  resetCamera();
  return {
    togglePause() {paused=!paused;lastTimestamp=performance.now();requestDraw();},
    nextStage() {time=nextEvent(time)+(paused?2.65:0);lastTimestamp=performance.now();requestDraw();},
    restart() {time=-countdown;paused=false;lastTimestamp=performance.now();shadowTime=-Infinity;resetCamera();requestDraw();},
    setVisible(value) {
      if (value===visible) return;
      visible=value;lastTimestamp=performance.now();
      if (visible) requestDraw();
      else {cancelAnimationFrame(frameId);frameId=0;}
    },
    dispose() {
      visible=false;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      orbital?.dispose();
      atmosphere.dispose();
      exhaust.dispose();
      environment.dispose();
      const geometries=new Set(), materials=new Set(), textures=new Set();
      scene.traverse(obj=>{
        if(obj.geometry) geometries.add(obj.geometry);
        if(obj.material) materials.add(obj.material);
        if(obj.isInstancedMesh) obj.dispose();
      });
      for(const material of materials) {
        if(material.map) textures.add(material.map);
        material.dispose();
      }
      for(const geometry of geometries) geometry.dispose();
      for(const texture of textures) texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      host.replaceChildren();
    }
  };
}
