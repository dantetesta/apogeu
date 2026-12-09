import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStudio } from './studio.js';
import { createEngine } from './model.js';
import { createVehicle } from './vehicle-model.js';

const transitionMs = 1380;
const defaultEye = new THREE.Vector3(4.4, 3.6, 10.5);
const center = new THREE.Vector3(0, .18, 0);

// Corner bounds let the view follow both the selected orbit and the position of
// each separated assembly, without examining the individual triangles per frame.
function measureParts(engine) {
  engine.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  return [...engine.parts].map(([id, group]) => {
    box.setFromObject(group);
    const corners = [];
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          corners.push(group.worldToLocal(new THREE.Vector3(x, y, z)));
        }
      }
    }
    return { id, group, corners };
  });
}

export function createViewer(host, { onSelect, onMarker, onExpansion } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const canvas = renderer.domElement;
  const scene = new THREE.Scene();
  const studio = createStudio(renderer, scene);
  let activeModel = 'engine';
  let engine = createEngine(studio.materials);
  scene.add(engine.root);
  host.append(canvas);
  canvas.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;cursor:grab';
  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, .1, 80);
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.rotateSpeed = .63;
  controls.minPolarAngle = .1;
  controls.maxPolarAngle = Math.PI - .12;
  let bounds = measureParts(engine);
  const point = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const markers = new Map();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 1, height = 1, visible = true, disposed = false, frame = 0;
  let selected = null, expansion = 0, transition = null, press = null;
  let isolated=false;

  function renderSoon() {
    if (!disposed && visible && !frame) frame = requestAnimationFrame(render);
  }

  function resetCamera() {
    controls.target.copy(center);
    camera.position.copy(center).add(defaultEye);
    controls.update();
    renderSoon();
  }

  function resize() {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    engine.setAspect?.(width / height);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height, false);
    renderSoon();
  }

  function frameModel() {
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const { group, corners } of bounds) {
      if(!group.visible) continue;
      for (const corner of corners) {
        point.copy(corner).applyMatrix4(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
        bottom = Math.min(bottom, point.y);
        top = Math.max(top, point.y);
      }
    }
    const aspect = width / height;
    const halfHeight = Math.max((top - bottom) / 2, (right - left) / (2 * aspect)) * 1.14;
    const halfWidth = halfHeight * aspect;
    const cx = (right + left) / 2, cy = (top + bottom) / 2;
    camera.left = cx - halfWidth; camera.right = cx + halfWidth;
    camera.bottom = cy - halfHeight; camera.top = cy + halfHeight;
    camera.updateProjectionMatrix();
  }

  function placeMarkers() {
    if (!onMarker) return;
    const displayed = [];
    const priority = [...engine.parts.keys()];
    if (selected) {
      priority.splice(priority.indexOf(selected), 1);
      priority.unshift(selected);
    }
    const clearance = Math.min(54, Math.max(33, width * .057));
    const limit = expansion < .28 ? 3 : priority.length;
    for (const id of priority) {
      engine.getAnchor(id, point).project(camera);
      const offset = activeModel === 'rocket' ? 18 : id === 'generator' ? -25 * expansion : 0;
      const x = Math.round((point.x + 1) * width / 2 + offset);
      const y = Math.round((1 - point.y) * height / 2);
      const within = x > 15 && x < width - 15 && y > 15 && y < height - 15;
      const show = !isolated && within && displayed.length < limit &&
        displayed.every(p => Math.hypot(p.x - x, p.y - y) > clearance);
      if (show) displayed.push({ x, y });
      const old = markers.get(id);
      if (!old || old.x !== x || old.y !== y || old.show !== show) {
        markers.set(id, { x, y, show });
        onMarker(id, x, y, show);
      }
    }
  }

  function applyExpansion(value) {
    expansion = value;
    engine.setExpansion(value);
    onExpansion?.(value);
  }

  function render(now) {
    frame = 0;
    if (!visible || disposed) return;
    if (transition) {
      const p = Math.min(1, (now - transition.start) / transition.duration);
      const ease = p*p*(3 - 2*p);
      applyExpansion(THREE.MathUtils.lerp(transition.from, transition.to, ease));
      if (p >= 1) transition = null;
    }
    controls.update();
    camera.updateMatrixWorld();
    engine.root.updateMatrixWorld(true);
    frameModel();
    renderer.render(scene, camera);
    placeMarkers();
    if (transition) renderSoon();
  }

  function setExpansion(value, animated = false) {
    const to = THREE.MathUtils.clamp(Number(value), 0, 1);
    if (!Number.isFinite(to)) return;
    const distance = Math.abs(to - expansion);
    if (animated && !motion.matches && distance > .001) {
      transition = { from: expansion, to, start: performance.now(), duration: transitionMs * Math.sqrt(distance) };
    } else {
      transition = null;
      applyExpansion(to);
    }
    renderSoon();
  }

  function setModel(name) {
    if (name === activeModel || (name !== 'rocket' && name !== 'engine')) return;
    transition = null;
    press = null;
    const next = name === 'rocket' ? createVehicle(studio.materials) : createEngine(studio.materials);
    for(const [id,marker] of markers) onMarker?.(id,marker.x,marker.y,false);
    markers.clear();
    scene.remove(engine.root);
    engine.dispose();
    engine = next;
    activeModel = name;
    isolated=false;
    selected = null;
    scene.add(engine.root);
    bounds = measureParts(engine);
    engine.setAspect?.(width / height);
    applyExpansion(0);
    resetCamera();
  }

  function select(id) {
    if (!engine.parts.has(id)) return;
    selected = id;
    engine.highlight(isolated ? null : id);
    for(const [key,part] of engine.parts) part.visible=!isolated || key===id;
    renderSoon();
  }

  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0) { press = null; return; }
    press = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.style.cursor = 'grabbing';
  }
  function pointerMove(event) {
    if (press && (event.pointerId !== press.id || Math.hypot(event.clientX-press.x, event.clientY-press.y) > 6)) press = null;
  }
  function cancelPointer() { press = null; canvas.style.cursor = 'grab'; }
  function pointerUp(event) {
    const start = press;
    cancelPointer();
    if (isolated || !start || event.pointerId !== start.id || Math.hypot(event.clientX-start.x,event.clientY-start.y)>6) return;
    const rect = canvas.getBoundingClientRect();
    cursor.set((event.clientX-rect.left)/rect.width*2-1, 1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(cursor,camera);
    const hit = ray.intersectObject(engine.root,true)[0];
    if (hit?.object.userData.partId) {
      const id = hit.object.userData.partId;
      select(id);
      onSelect?.(id);
    }
  }
  function setVisible(next) {
    if (visible === next) return;
    visible = next;
    if (next) {
      if (transition) setExpansion(transition.to, true);
      renderSoon();
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  canvas.addEventListener('pointerdown',pointerDown);
  canvas.addEventListener('pointermove',pointerMove);
  canvas.addEventListener('pointerup',pointerUp);
  canvas.addEventListener('pointercancel',cancelPointer);
  controls.addEventListener('change',renderSoon);
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resetCamera();
  resize();

  return {setModel, setExpansion, select, setVisible, resetCamera,
    isolate(value){isolated=value;select(selected);},
    dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.removeEventListener('change',renderSoon);
    controls.dispose();
    canvas.removeEventListener('pointerdown',pointerDown);
    canvas.removeEventListener('pointermove',pointerMove);
    canvas.removeEventListener('pointerup',pointerUp);
    canvas.removeEventListener('pointercancel',cancelPointer);
    engine.dispose();
    studio.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  }};
}
