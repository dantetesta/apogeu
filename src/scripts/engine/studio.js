import * as THREE from 'three';

// A local radiance panorama gives curved metal a family of long reflections.
function makeLightTent(renderer) {
  const width = 256, height = 128;
  const pixels = new Uint16Array(width * height * 4);
  const direction = new THREE.Vector3(), vertical = new THREE.Vector3(0,1,0);
  const panels = [
    { axis: [-.77,.51,.63], size: [.51,.81], color: [3.1,2.83,2.58] },
    { axis: [.72,.17,.73], size: [.16,.77], color: [2.05,2.35,2.70] },
    { axis: [.41,.69,-.83], size: [.40,.68], color: [4.9,5.12,5.55] },
    { axis: [-.50,-.05,-.80], size: [.12,.43], color: [1.92,1.69,1.45] },
    { axis: [.06,.96,.03], size: [.58,.47], color: [1.35,1.38,1.46] }
  ].map(({axis,size,color}) => {
    const normal = new THREE.Vector3(...axis).normalize();
    const tangent = new THREE.Vector3().crossVectors(normal,vertical).normalize();
    return {normal,tangent,up:new THREE.Vector3().crossVectors(tangent,normal),size,color};
  });
  for (let y=0;y<height;y++) {
    const elevation = ((y+.5)/height-.5)*Math.PI;
    for (let x=0;x<width;x++) {
      const azimuth = ((x+.5)/width-.5)*Math.PI*2;
      direction.set(Math.cos(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.sin(azimuth)*Math.cos(elevation));
      const bounce = THREE.MathUtils.smoothstep(direction.y,-.7,.88);
      let r=.033+.082*bounce, g=.039+.096*bounce, b=.050+.116*bounce;
      for(const {normal,tangent,up,size,color} of panels) {
        const facing = normal.dot(direction);
        if(facing<=0) continue;
        const edge = Math.max(Math.abs(direction.dot(tangent))/(size[0]*facing), Math.abs(direction.dot(up))/(size[1]*facing));
        const gain = 1-THREE.MathUtils.smoothstep(edge,.84,1.04);
        r+=color[0]*gain; g+=color[1]*gain; b+=color[2]*gain;
      }
      const i=4*(y*width+x);
      pixels[i]=THREE.DataUtils.toHalfFloat(r);
      pixels[i+1]=THREE.DataUtils.toHalfFloat(g);
      pixels[i+2]=THREE.DataUtils.toHalfFloat(b);
      pixels[i+3]=0x3c00;
    }
  }
  const panorama=new THREE.DataTexture(pixels,width,height,THREE.RGBAFormat,THREE.HalfFloatType);
  panorama.mapping=THREE.EquirectangularReflectionMapping;
  panorama.needsUpdate=true;
  const generator=new THREE.PMREMGenerator(renderer);
  const reflection=generator.fromEquirectangular(panorama);
  generator.dispose();
  panorama.dispose();
  return reflection;
}

function makeToolMarks() {
  const width=256, height=256, data=new Uint8Array(width*height*4);
  let seed=1969;
  for(let y=0;y<height;y++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const streak=(seed/4294967296-.5)*.10;
    for(let x=0;x<width;x++) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const crossGrain=Math.sin(Math.PI*2*(x/width+3*y/height))*.025;
      const value=Math.round(255*(.87+streak+crossGrain+(seed/4294967296-.5)*.10));
      const i=4*(y*width+x);
      data[i]=data[i+1]=data[i+2]=value;
      data[i+3]=255;
    }
  }
  const texture=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function createStudio(renderer,scene) {
  const prior={environment:scene.environment,intensity:scene.environmentIntensity,tone:renderer.toneMapping,exposure:renderer.toneMappingExposure};
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.88;
  const reflection=makeLightTent(renderer);
  scene.environment=reflection.texture;
  scene.environmentIntensity=.9;
  const marks=makeToolMarks();
  function finish(name,color,metalness,roughness,texture) {
    return new THREE.MeshStandardMaterial({name,color,metalness,roughness,roughnessMap:texture||null});
  }
  const materials={
    steel:finish('Aço patinado',0x85919c,.85,.47,marks),
    dark:finish('Aço com oxidação',0x494a4b,.67,.63),
    brushed:finish('Inox escovado',0xbcc0c1,.94,.34,marks),
    aluminum:finish('Alumínio acetinado',0xcbd0d2,.83,.39,marks),
    copper:finish('Cobre envelhecido',0xb36c4d,.82,.46,marks),
    foil:finish('Proteção metalizada',0xb3a18b,.84,.42,marks),
    black:finish('Revestimento escuro',0x272c30,.27,.66)
  };
  const light=(color,intensity,x,y,z)=>{
    const source=new THREE.DirectionalLight(color,intensity);
    source.position.set(x,y,z);
    return source;
  };
  const sources=[
    light(0xffead1,1.95,-4.2,5.0,4.1),
    light(0xc7def2,.82,3.5,.4,3.1),
    light(0xe9efff,2.0,2.4,3.5,-4.4),
    new THREE.HemisphereLight(0xc3d9ec,0x66564c,.52)
  ];
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:`varying vec2 screenUV;
      void main() { screenUV=uv; gl_Position=vec4(position.xy,.999999,1.); }`,
    fragmentShader:`varying vec2 screenUV;
      void main(){
        float pool=1.-smoothstep(.03,.83,length((screenUV-vec2(.46,.59))*vec2(.92,1.)));
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
        vec3 color=mix(vec3(.0044,.0080,.0134),vec3(.032,.045,.059),pool)+grain*.00048;
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  backdrop.frustumCulled=false;
  backdrop.renderOrder=-1000;
  scene.add(backdrop,...sources);
  return {materials,dispose() {
    scene.remove(backdrop,...sources);
    if(scene.environment===reflection.texture) {
      scene.environment=prior.environment;
      scene.environmentIntensity=prior.intensity;
    }
    renderer.toneMapping=prior.tone;
    renderer.toneMappingExposure=prior.exposure;
    backdrop.geometry.dispose();
    backdrop.material.dispose();
    Object.values(materials).forEach(material=>material.dispose());
    reflection.dispose();
    marks.dispose();
  }};
}
