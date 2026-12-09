import * as THREE from 'three';

const groundLevel = -0.69;
const sunDirection = new THREE.Vector3(-0.69, 0.64, 0.34).normalize();

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Bake the noise octaves once. The sky and the landscape then share one small,
// seamless, mipmapped weather texture at every viewing distance.
function makeWeatherTexture() {
  const size = 256;
  const next = randomGenerator(19690716);
  const fields = [4, 8, 16, 32, 64, 128].map(period => ({
    period,
    values: Float32Array.from({ length: period * period }, next)
  }));
  function sampleField(field, x, y) {
    const n = field.period;
    const px = x * n / size;
    const py = y * n / size;
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const fx = px - ix;
    const fy = py - iy;
    const tx = fx * fx * (3 - 2 * fx);
    const ty = fy * fy * (3 - 2 * fy);
    const row = iy * n;
    const nextRow = ((iy + 1) % n) * n;
    const col = (ix + 1) % n;
    const top = THREE.MathUtils.lerp(field.values[row + ix], field.values[row + col], tx);
    const bottom = THREE.MathUtils.lerp(field.values[nextRow + ix], field.values[nextRow + col], tx);
    return THREE.MathUtils.lerp(top, bottom, ty);
  }
  const buffer = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      const octaves = fields.map(field => sampleField(field, x, y));
      buffer[i] = 255 * (octaves[0]*.4 + octaves[1]*.27 + octaves[2]*.16 + octaves[3]*.09 + octaves[4]*.05 + octaves[5]*.03);
      buffer[i+1] = 255 * octaves[1];
      buffer[i+2] = 255 * (octaves[3]*.56 + octaves[4]*.29 + octaves[5]*.15);
      buffer[i+3] = 255;
    }
  }
  const texture = new THREE.DataTexture(buffer, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const fragmentShader = `
  uniform sampler2D weather;
  uniform vec3 sun;
  uniform float seconds;
  varying vec3 vDirection;

  const vec3 horizon = vec3(.39,.55,.69);
  const vec3 blue = vec3(.012,.092,.285);
  const float earthRadius = 27000.0;
  const float ground = -0.69;

  vec3 atmosphere(vec3 dir, float height) {
    float elevation = max(dir.y, 0.);
    float high = smoothstep(5., 155., height);
    float airMass = exp(-elevation * mix(7.6,9.,high));
    float mu = dot(dir,sun);
    float rayleigh = .75 * (1. + mu*mu);
    float mie = .025 / pow(max(.08, 1.70 - 1.63*mu),1.45);
    vec3 sky = mix(blue * mix(1.,.62,high) * (.84+.16*rayleigh), horizon, airMass);
    sky += vec3(1.02,.83,.61)*mie + vec3(5.2,4.2,3.2)*smoothstep(.99988,.99998,mu);
    return sky;
  }

  float cloudCover(vec2 uv) {
    vec2 warp = texture2D(weather, uv*.48).gb - .5;
    return texture2D(weather, uv + warp*.06).r*.78 + texture2D(weather, uv*2.09+.32).b*.22;
  }

  vec3 clouds(vec3 backdrop, vec3 ray, float height) {
    // The deck recedes into the horizontal haze, and stays anchored to the world
    // when the viewer circles the vehicle or climbs with it.
    float elevation = max(ray.y,.018);
    float dist = (190.-height) / elevation;
    vec2 uv = (cameraPosition.xz + ray.xz*dist)*.00083 + vec2(.371,.684);
    uv += vec2(.00010,-.00006)*seconds;
    vec2 thickness = ray.xz / elevation * .009;
    float base = cloudCover(uv);
    float body = cloudCover(uv+thickness);
    float top = cloudCover(uv+thickness*1.9+.002);
    float low = smoothstep(.505,.60,base);
    float middle = smoothstep(.50,.61,body);
    float upper = smoothstep(.53,.62,top);
    float cover = 1.-(1.-low)*(1.-middle)*(1.-upper);
    float lightSample = cloudCover(uv + sun.xz*.044);
    float relief = clamp(.61 + (body-lightSample)*6.5 + upper*.28 - low*.26,0.,1.);
    vec3 vapor = mix(vec3(.28,.35,.42),vec3(1.28,1.26,1.18),relief);
    float lowHaze = smoothstep(.014,.15,ray.y);
    vapor = mix(horizon, vapor, lowHaze*.94);
    vec2 wisps = ray.xz/max(.07,ray.y)*vec2(.032,.105) + vec2(.07,.23);
    float cirrus = smoothstep(.53,.76,texture2D(weather,wisps).r)*.19;
    backdrop = mix(backdrop, vec3(.72,.80,.85), cirrus*lowHaze);
    return mix(backdrop,vapor,cover*lowHaze*.88);
  }

  float coast(vec2 p) {
    return p.x + .42*p.y - 128. - 12.*sin(p.y*.019) - 3.*sin(p.y*.079);
  }

  vec3 groundColor(vec2 p, vec3 ray, float dist) {
    vec4 coarse = texture2D(weather,p*.0032);
    float medium = texture2D(weather,p*.021).r;
    float soil = coarse.r*.63 + medium*.37;
    vec3 grass = mix(vec3(.038,.069,.045), vec3(.19,.225,.12), smoothstep(.35,.66,soil));
    grass *= .87 + .25*texture2D(weather,p*.13).b;

    // Low barrier-island terrain with a lagoon, a narrow beach and offshore water.
    float beach = coast(p);
    float inlet = 11. - abs(p.x + .34*p.y + 65. + 16.*sin(p.y*.039));
    float bank = max(beach,inlet);
    vec3 terrain = mix(grass,vec3(.40,.39,.28),smoothstep(-4.,0.,bank));
    float glint = pow(max(0.,dot(reflect(-sun,vec3(0,1,0)),-ray)),32.);
    vec3 sea = mix(vec3(.045,.19,.22),vec3(.11,.29,.29),coarse.r) + glint*.42;
    terrain = mix(terrain,sea,smoothstep(0.,1.6,bank));

    float across = abs(p.x+.21*p.y);
    float serviceRoad = (1.-smoothstep(1.15,1.49,across)) * (1.-smoothstep(70.,90.,abs(p.y)));
    vec3 pavement = vec3(.135,.145,.145) * (.86 + medium*.26);
    terrain = mix(terrain,pavement,serviceRoad);
    vec2 apronEdge = abs(p-vec2(-.5,.5))-vec2(8.9,8.3);
    float apron = 1.-smoothstep(-.14,.16,max(apronEdge.x,apronEdge.y));
    float seam = min(abs(fract((p.x+.6)/3.7)-.5),abs(fract((p.y+.13)/3.7)-.5));
    vec3 cement = vec3(.25,.255,.241)*(.90+.18*medium)*mix(.83,1.,smoothstep(0.,.018,seam));
    terrain = mix(terrain,cement,apron);
    float aerial = 1.-exp(-dist*(.0037-.00135*smoothstep(6.,130.,cameraPosition.y)));
    return mix(terrain,horizon,clamp(aerial,0.,1.));
  }

  void main() {
    vec3 ray = normalize(vDirection);
    float h = max(cameraPosition.y-ground,.12);
    vec3 color = atmosphere(ray,h);
    // Intersection with the coastal plain on a curved earth, computed in
    // camera-relative space to avoid loss of precision near the horizon.
    float b = (earthRadius+h)*ray.y;
    float c = h*(2.*earthRadius+h);
    float discriminant = b*b-c;
    if (ray.y<0. && discriminant>0.) {
      float travel = c/(-b+sqrt(discriminant));
      color = groundColor(cameraPosition.xz + ray.xz*travel,ray,travel);
    } else if (ray.y>0.) {
      color = clouds(color,ray,h);
    }
    gl_FragColor = vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// A salt-marsh treeline needs a broken leafy silhouette even at grazing
// angles. Both crossed foliage cards for every shrub share a single draw.
function coastalScrub() {
  const random = randomGenerator(70411);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const clumps = [];
  for (let i = 0; i < 90; i++) {
    const x = (random()-.5)*216;
    const crown = Math.sqrt(Math.max(0,1-(x/114)**2));
    const y = 117 - crown*(22+random()*66) - 9*Math.sin(x*.07);
    clumps.push({x:x+128,y,r:8+random()*9});
  }
  clumps.sort((a,b)=>a.y-b.y);
  for (const {x,y,r} of clumps) {
    for(let j=0;j<32;j++) {
      const dx = (random()-.5)*r*1.85;
      const dy = (random()-.5)*r*1.3;
      const shade = Math.floor(37 + random()*21 + (1-y/128)*31 - dx*.34);
      ctx.fillStyle = 'rgb('+shade+','+(shade+9)+','+(shade-12)+')';
      ctx.beginPath();
      ctx.ellipse(x+dx,y+dy,1.4+random()*3.5,1.2+random()*2.4,random(),0,2*Math.PI);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map:tex,alphaTest:.28,side:THREE.DoubleSide });
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 32;
  const shadowContext = shadowCanvas.getContext('2d');
  const gradient = shadowContext.createRadialGradient(16,16,1,16,16,16);
  gradient.addColorStop(0,'rgba(26,37,23,.52)');
  gradient.addColorStop(.55,'rgba(30,39,26,.28)');
  gradient.addColorStop(1,'rgba(30,39,26,0)');
  shadowContext.fillStyle = gradient;
  shadowContext.fillRect(0,0,32,32);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  shadowTexture.colorSpace = THREE.SRGBColorSpace;
  const groupSize = 690;
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({
    map:shadowTexture,transparent:true,depthWrite:false
  }),groupSize);
  shade.renderOrder = -1;
  const geometry = new THREE.PlaneGeometry(1,1);
  geometry.translate(0,.5,0);
  const mesh = new THREE.InstancedMesh(geometry,material,groupSize*2);
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let i = 0;
  while(i < groupSize) {
    const x = (random()-.5)*210;
    const z = (random()-.5)*210;
    const distance = Math.hypot(x,z);
    const lagoon = Math.abs(x + .34*z + 65 + 16*Math.sin(z*.039));
    if (distance < 27 || lagoon < 15 || x+.42*z>111 || Math.abs(x+.21*z)<3) continue;
    const height = .52 + random()*1.15;
    pose.scale.set(height*(2.1+random()*.65), height, 1);
    const surface = groundLevel - distance*distance/(2*27000);
    pose.position.set(x,surface-.07,z);
    pose.rotation.set(0,random()*Math.PI,0);
    color.setScalar(.81+random()*.33);
    for (let face=0;face<2;face++){
      pose.updateMatrix();
      mesh.setMatrixAt(i*2+face,pose.matrix);
      mesh.setColorAt(i*2+face,color);
      pose.rotation.y += Math.PI*.5;
    }
    pose.position.set(x+.16*height,surface+.004,z-.083*height);
    pose.scale.set(height*3.3,height*2.3,1);
    pose.rotation.set(-Math.PI/2,0,.06);
    pose.updateMatrix();
    shade.setMatrixAt(i,pose.matrix);
    i++;
  }
  const scrub = new THREE.Group();
  scrub.add(mesh,shade);
  return scrub;
}

export function createAtmosphere(scene) {
  const texture = makeWeatherTexture();
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms: { weather:{ value:texture }, sun:{ value:sunDirection }, seconds:{ value:0 } },
    vertexShader, fragmentShader, depthWrite:false, side:THREE.BackSide
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(310,32,18),skyMaterial);
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  const trees = coastalScrub();
  const shadows = new THREE.Mesh(
    new THREE.PlaneGeometry(44,44),
    new THREE.ShadowMaterial({ color:0x0d1723, opacity:.37, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1 })
  );
  shadows.rotation.x = -Math.PI/2;
  shadows.position.y = groundLevel+.015;
  shadows.receiveShadow = true;

  const daylight = new THREE.HemisphereLight(0xd1e6ff,0x8b8468,1.72);
  const sunlight = new THREE.DirectionalLight(0xfff2dc,2.8);
  sunlight.position.copy(sunDirection).multiplyScalar(40);
  sunlight.castShadow = true;
  const shadowSize = typeof matchMedia==='function' && matchMedia('(max-width: 650px)').matches ? 1024 : 2048;
  sunlight.shadow.mapSize.set(shadowSize,shadowSize);
  Object.assign(sunlight.shadow.camera,{left:-14,right:14,top:17,bottom:-12,near:1,far:79});
  sunlight.shadow.camera.updateProjectionMatrix();
  sunlight.shadow.normalBias = .027;
  sunlight.shadow.bias = -.00025;
  const rim = new THREE.DirectionalLight(0xb8d9ff,.65);
  rim.position.set(9,14,-16);
  const fog = new THREE.FogExp2(0xc3d5df,.006);
  const oldFog = scene.fog;
  scene.fog = fog;
  const elements = [sky,trees,shadows,daylight,sunlight,rim];
  scene.add(...elements);
  return {
    update(time,camera) {
      sky.position.copy(camera.position);
      skyMaterial.uniforms.seconds.value = time;
      fog.density = THREE.MathUtils.lerp(.006,.002,THREE.MathUtils.smoothstep(camera.position.y,6,120));
    },
    dispose() {
      scene.remove(...elements);
      if(scene.fog===fog) scene.fog = oldFog;
      for (const layer of trees.children) {
        layer.material.map.dispose();layer.material.dispose();layer.geometry.dispose();layer.dispose();
      }
      for(const mesh of [sky,shadows]) { mesh.geometry.dispose();mesh.material.dispose(); }
      texture.dispose();
      sunlight.dispose();
    }
  };
}
