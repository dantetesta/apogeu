import * as THREE from 'three';
import { sampleAscent } from './ascent.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const smooth = THREE.MathUtils.smoothstep;

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// One small, tileable turbulence map feeds both the plume shader and the cloud atlas.
function makeTurbulence() {
  const size = 128;
  const random = randomSource(394);
  const grid = Float32Array.from({ length: size * size }, random);
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    const a = x - i, b = y - j;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    const row = (j & 127) * size, next = ((j + 1) & 127) * size;
    const ix = i & 127, nx = (i + 1) & 127;
    return (grid[row + ix] * (1 - u) + grid[row + nx] * u) * (1 - v)
      + (grid[next + ix] * (1 - u) + grid[next + nx] * u) * v;
  }
  const pixels = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Integer-wrapped lattice with a periodic gradient at the texture seam.
      const a = TAU * x / size, b = TAU * y / size;
      const nx = 33 + 8 * Math.cos(a) + 3 * Math.sin(b);
      const ny = 55 + 8 * Math.sin(a) + 4 * Math.cos(b);
      pixels[y * size + x] = 255 * (.60 * noise(nx, ny)
        + .27 * noise(nx * 2, ny * 2) + .13 * noise(nx * 4, ny * 4));
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return { texture, noise };
}

// Bake the front depth and optical thickness of intersecting billows once.
// Each appearance in the plume then costs one texture sample per visible pixel.
function makeCloudAtlas(noise) {
  const tile = 112, size = tile * 2;
  const pixels = new Uint8Array(size * size * 4);
  const random = randomSource(2947);
  for (let variant = 0; variant < 4; variant++) {
    const lobes = [{ x: 0, y: 0, z: 0, r: .59 }];
    for (let i = 0; i < 15; i++) {
      const angle = i * 2.4 + random() * .3;
      const radius = .28 + .33 * random();
      lobes.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius,
        z: (random() - .5) * .42, r: Math.min(.96 - radius, .24 + random() * .27) });
    }
    const surface = new Float32Array(tile * tile);
    const density = new Float32Array(tile * tile);
    const detail = new Float32Array(tile * tile);
    const seed = 9 * variant;
    for (let y = 0; y < tile; y++) {
      for (let x = 0; x < tile; x++) {
        const px = (x + .5) * 2 / tile - 1, py = (y + .5) * 2 / tile - 1;
        const nx = px + .072 * (noise(px * 6 + seed, py * 6) - .5);
        const ny = py + .072 * (noise(px * 6, py * 6 + 18) - .5);
        const grain = noise(nx * 12 + seed, ny * 12) * .54
          + noise(nx * 25, ny * 25 + seed) * .29 + noise(nx * 51, ny * 51) * .17;
        let front = -.4, depth = 0;
        for (const lobe of lobes) {
          const dx = nx - lobe.x, dy = ny - lobe.y;
          const d = lobe.r * lobe.r - dx * dx - dy * dy + (grain - .5) * .024;
          if (d <= 0) {
            if (d > -.065) depth += .052 * (1 + d/.065) ** 2;
            continue;
          }
          const section = Math.sqrt(d);
          depth += section;
          const crest = section + lobe.z * smooth(section, 0, .20);
          const fillet = Math.max(.17 - Math.abs(front - crest), 0);
          front = Math.max(front, crest) + fillet * fillet / .68;
        }
        const idx = y * tile + x;
        density[idx] = depth;
        detail[idx] = grain;
        surface[idx] = front + (grain - .5) * .032;
      }
    }
    for (let y = 1; y < tile - 1; y++) {
      for (let x = 1; x < tile - 1; x++) {
        const i = y * tile + x;
        if (density[i] === 0) continue;
        const gx = (surface[i - 1] - surface[i + 1]) * tile * .22;
        const gy = (surface[i - tile] - surface[i + tile]) * tile * .22;
        const light = (-.49 * gx + .73 * gy + .42) / Math.hypot(gx, gy, 1);
        const luminance = clamp(.32 + light * .33 + Math.max(0, surface[i]) * .31 + (detail[i] - .5) * .13, .10, .99);
        const j = ((y + (variant >> 1) * tile) * size + x + (variant % 2) * tile) * 4;
        pixels[j] = Math.round(luminance * 255);
        pixels[j + 1] = Math.round(clamp(density[i] * .78, 0, 1) * 255);
        pixels[j + 2] = Math.round(detail[i] * 255);
        pixels[j + 3] = Math.round(255 * (1 - Math.exp(-density[i] * 2.8)));
      }
    }
  }
  const atlas = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}

function quads(count) {
  const plane = new THREE.PlaneGeometry(1, 1);
  const geom = new THREE.InstancedBufferGeometry();
  geom.index = plane.index;
  geom.setAttribute('position', plane.getAttribute('position'));
  geom.setAttribute('uv', plane.getAttribute('uv'));
  geom.instanceCount = count;
  return geom;
}

function makeFlames(noiseTexture) {
  const geometry = quads(6);
  // The larger sheet joins the five individual luminous jets downstream.
  const jets = [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const radial = i < 4 ? .41 : 0;
    return [radial * Math.cos(i * Math.PI / 2), radial * Math.sin(i * Math.PI / 2), i, i === 5 ? 1 : 0];
  });
  geometry.setAttribute('jet', new THREE.InstancedBufferAttribute(new Float32Array(jets), 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { noiseMap: {value: noiseTexture}, clock: {value: 0}, ignition: {value: 0} },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 jet;
      uniform float clock, ignition;
      varying vec2 vUv;
      varying float vSeed, vMerged, vHeight;
      void main() {
        vUv = uv; vSeed = jet.z; vMerged = jet.w;
        vec3 nozzle = (modelViewMatrix * vec4(jet.x, -.015, jet.y, 1.)).xyz;
        vec3 down = normalize(mat3(modelViewMatrix) * vec3(0.,-1.,0.));
        vec3 side = normalize(cross(down, normalize(-nozzle)) + vec3(.0001));
        float slide = 1.-uv.y;
        float length = mix(3.0 + .16*sin(clock*13.+jet.z), (7.4 + 4.7*smoothstep(4.,33.,clock) + .5*sin(clock*7.4)), jet.w);
        float width = mix(.49, 2.00, jet.w);
        float travel = (slide * length + jet.w*.50) * ignition;
        vHeight = (modelMatrix*vec4(jet.x,-travel,jet.y,1.)).y;
        vec3 p = nozzle + down * travel
                      + side * (uv.x - .5) * width * 2. * ignition;
        gl_Position = projectionMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      uniform float clock, ignition;
      varying vec2 vUv;
      varying float vSeed,vMerged,vHeight;
      void main(){
        float s = 1.-vUv.y;
        vec2 uv = vec2(vUv.x*.52+vSeed*.17, s*.95-clock*.98);
        float n=texture2D(noiseMap,uv).r;
        float fine=texture2D(noiseMap,vec2(uv.x*2.9-s*.4,uv.y*2.1+clock*.22)).r;
        float drift=(n-.5)*(.03+.52*s)+(fine-.5)*.14*s;
        float x=abs((vUv.x-.5)*2. + drift);
        float radius=mix(mix(.36,.43,s),mix(.24,.72,s),vMerged);
        radius*=1.-.58*smoothstep(.63,1.,s);
        radius+=(n-.5)*(.08+.30*s);
        float edge=1.-smoothstep(radius*.42,radius*1.36,x);
        float heat=clamp(1.-x/(radius+.001)+(.57-s)*.65+(n-.5)*.72,0.,1.);
        vec3 color=mix(vec3(1.22,.085,.009),vec3(2.0,.58,.046),smoothstep(.05,.58,heat));
        color=mix(color,vec3(3.0,2.15,1.03),smoothstep(.48,.98,heat));
        float fade=(1.-smoothstep(.48+n*.15,.87+fine*.12,s))*mix(1.,smoothstep(0.,.15,s),vMerged);
        float opacity=edge*fade*ignition*mix(.99,.87,vMerged)*smoothstep(-.64,.12,vHeight);
        if(opacity<.012) discard;
        gl_FragColor=vec4(color,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass = true;
  const flames = new THREE.Mesh(geometry, material);
  flames.frustumCulled = false;
  flames.renderOrder = 3;
  return flames;
}

function makeSmoke(groundCount, trailCount, atlas) {
  const count = groundCount + trailCount;
  const geometry = quads(count);
  const transforms = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const appearances = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('cloud', transforms);
  geometry.setAttribute('appearance', appearances);
  const material = new THREE.ShaderMaterial({
    uniforms: { atlas: {value: atlas} }, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 cloud, appearance;
      varying vec2 vUv;
      varying float vAlpha, vHeat;
      void main(){
        float angle=appearance.x;
        vec2 pos=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*position.xy;
        vec4 center=modelViewMatrix*vec4(cloud.xyz,1.);
        center.xy+=pos*cloud.w;
        vUv=(uv+vec2(mod(appearance.w,2.),floor(appearance.w*.5)))*.5;
        vAlpha=appearance.y;vHeat=appearance.z;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 vUv;
      varying float vAlpha, vHeat;
      void main(){
        vec4 p=texture2D(atlas,vUv);
        float opacity=p.a*vAlpha;
        if(opacity<.014) discard;
        vec3 steam=mix(vec3(.031,.040,.056),vec3(.98,.92,.84),p.r*p.r);
        vec3 lit=mix(vec3(.54,.16,.045),vec3(1.7,.94,.40),p.r);
        gl_FragColor=vec4(mix(steam,lit,vHeat),opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const smoke = new THREE.Mesh(geometry, material);
  smoke.renderOrder = 2;
  smoke.frustumCulled = false;
  const random = randomSource(9013);
  const particles = Array.from({length: count}, (_, i) => ({
    x: 0, y: 0, z: 0, size: 0, alpha: 0, heat: 0, angle: 0, depth: 0,
    variant: i % 4, variation: random(), wind: random() - .5,
    direction: i * 2.399963,
    distance: (i - groundCount + .45) / trailCount,
    emit: i < groundCount ? -6.8 + 15.4 * Math.pow(i / groundCount, 1.16) : 0
  }));
  const sorted = particles.slice();
  smoke.onBeforeRender = (_renderer, _scene, camera) => {
    const view = camera.matrixWorldInverse.elements;
    for (const p of particles) p.depth = view[2]*p.x+view[6]*p.y+view[10]*p.z;
    sorted.sort((a,b) => a.depth-b.depth);
    let i=0;
    for (const p of sorted) {
      if (p.alpha < .01) continue;
      transforms.setXYZW(i,p.x,p.y,p.z,p.size);
      appearances.setXYZW(i,p.angle,p.alpha,p.heat,p.variant);
      i++;
    }
    geometry.instanceCount = i;
    transforms.needsUpdate = appearances.needsUpdate = true;
  };
  return { mesh: smoke, particles };
}

export function createExhaust(scene, rocket) {
  const { texture, noise } = makeTurbulence();
  const atlas = makeCloudAtlas(noise);
  const compact = typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches;
  const groundCount = compact ? 55 : 91;
  const trailCount = compact ? 30 : 44;
  const {mesh: smoke, particles} = makeSmoke(groundCount,trailCount,atlas);
  const flames = makeFlames(texture);
  const spill = new THREE.PointLight(0xff8e40,0,9,2);
  spill.position.y = -.45;
  rocket.add(flames,spill);
  scene.add(smoke);
  const emitted = {};
  function update(t) {
    const ignition = smooth(t, -7.6, -1.15);
    flames.visible = smoke.visible = ignition > .002;
    flames.material.uniforms.clock.value = t;
    flames.material.uniforms.ignition.value = ignition;
    spill.intensity = ignition * (36 + 3 * Math.sin(t * 37) + 2 * Math.sin(t * 53));
    if (!smoke.visible) return;

    for (let i = 0; i < groundCount; i++) {
      const p = particles[i], age = t - p.emit;
      if (age <= 0) { p.alpha = 0; continue; }
      const v = p.variation;
      const roll = age*(.36 + v*.26) + p.direction;
      const radius = .32 + (1 - Math.exp(-age*.22)) * (6.4 + 7.0*v) + age*.10;
      p.x = Math.cos(p.direction)*radius*(1.15+.30*v) + age*.22;
      p.z = Math.sin(p.direction)*radius*.55 + Math.sin(roll)*.44;
      p.size = .75 + (1-Math.exp(-age*.59))*(2.8+v*2.0) + age*.13;
      p.y = -.58 + p.size*(.16+.15*v) + Math.sin(roll)*.22 + age*.095;
      p.heat = .83 * Math.exp(-radius*.22-age*.13);
      p.alpha = (.60+.23*smooth(p.emit,-5,0)) * smooth(age,0,.41) * (1-smooth(age,11,28));
      p.angle = p.wind*.68 + .24*Math.sin(roll*.73);
    }
    for (let i = groundCount; i < particles.length; i++) {
      const p = particles[i];
      // Billows advect continuously out of the luminous core, wrapping only at their transparent ends.
      const cycle = (p.distance + Math.max(t+.65,0)*.27)%1;
      const age = cycle*3.7, v = p.variation;
      const axial = (1.05+cycle*21)*ignition;
      const scatter = (.16+cycle*1.30)*(1+.22*Math.sin(age+p.direction));
      sampleAscent(t-age*.72,emitted);
      p.x = emitted.x-Math.sin(emitted.pitch)*axial + .18*age + scatter*Math.cos(p.direction+age*.75);
      p.y = emitted.y-Math.cos(emitted.pitch)*axial + age*age*.09;
      p.z = scatter*Math.sin(p.direction+age*.75);
      p.size = (1.0 + cycle*(4.8+v*2.4))*ignition;
      p.alpha = .44 * smooth(cycle,0,.11)*(1-smooth(cycle,.63,1))
        * smooth(p.y,-.43,.65)*smooth(t,-.2,.95);
      p.heat = .97 * Math.exp(-cycle*5.6);
      p.angle = .65*p.wind + Math.sin(age + p.direction)*.26;
    }
  }
  function dispose() {
    flames.removeFromParent();
    spill.removeFromParent();spill.dispose();
    smoke.removeFromParent();
    flames.geometry.dispose();flames.material.dispose();
    smoke.geometry.dispose();smoke.material.dispose();
    atlas.dispose();texture.dispose();
  }
  update(-8);
  return { update, dispose };
}
