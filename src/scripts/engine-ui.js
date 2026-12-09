import { parts,vehicleParts } from '../data/engine-parts.js';

const root = document.getElementById('motor');
if (root) setupEngine(root);

function setupEngine(section) {
  const byId = id => section.querySelector('#'+id);
  const stage = byId('engine-stage');
  const toggle = byId('engine-toggle');
  const range = byId('engine-range');
  const percent = byId('engine-percent');
  const status = byId('engine-status');
  const partButtons = [...section.querySelectorAll('[data-engine-part]')];
  const markers = new Map([...section.querySelectorAll('[data-engine-marker]')].map(button=>[button.dataset.engineMarker,button]));
  let viewer, setupPromise, failed = false;
  let visible = false, expansion = 0, target = 0;
  let activeParts=parts, family='engine';
  let selected = activeParts[0].id;
  let isolated=false;
  const inspect=byId('inspect-piece');
  function isolate(value) {
    isolated=value;
    viewer?.isolate(value);
    inspect.setAttribute('aria-pressed',String(value));
    inspect.querySelector('span').textContent=value?'Ver conjunto completo':'Examinar peça';
  }
  inspect.addEventListener('click',async()=>{
    await loadViewer();
    if(viewer) isolate(!isolated);
  });

  function select(id) {
    const index = activeParts.findIndex(part => part.id === id);
    if(index < 0) return;
    selected = id;
    const part = activeParts[index];
    byId('part-title').textContent = part.name;
    byId('part-description').textContent = part.description;
    byId('part-index').textContent = String(index+1).padStart(2,'0')+' / '+String(activeParts.length).padStart(2,'0');
    const list = byId('part-features');
    list.replaceChildren(...part.features.map(text => {
      const item=document.createElement('li');item.textContent=text;return item;
    }));
    byId('engine-source').href = part.source;
    for (const button of partButtons) button.setAttribute('aria-pressed',String(button.dataset.enginePart===id));
    for (const [key,button] of markers) button.setAttribute('aria-pressed',String(key===id));
    viewer?.select(id);
  }
  function displayExpansion(t) {
    expansion=t;
    const value=Math.round(t*100);
    range.value=String(value);
    percent.value=value+'%';
    percent.textContent=value+'%';
    const label = toggle.querySelector('[data-toggle-label]') || toggle;
    label.textContent=target>.5?(family==='engine'?'Montar motor':'Montar foguete'):'Explodir vista';
  }
  function positionMarker(id,x,y,show) {
    const marker = markers.get(id);
    if(!marker) return;
    marker.hidden=!show;
    if(show) {marker.style.left=x+'px';marker.style.top=y+'px';}
  }
  async function loadViewer() {
    if(setupPromise || failed) return setupPromise;
    setupPromise=import('./engine/viewer.js').then(({createViewer})=>{
      viewer=createViewer(stage,{onSelect:select,onMarker:positionMarker,onExpansion:displayExpansion});
      viewer.setVisible(visible && !document.hidden);
      viewer.setModel(family);
      viewer.select(selected);
      viewer.setExpansion(target);
      status.hidden=true;
      section.dataset.ready='true';
    }).catch(()=>{
      failed=true;
      stage.replaceChildren();
      status.hidden=false;
      status.textContent='Visualização 3D indisponível. Explore as peças pela lista.';
      range.disabled=toggle.disabled=inspect.disabled=true;
      section.dataset.ready='fallback';
      for(const marker of markers.values()) marker.hidden=true;
    });
    return setupPromise;
  }
  for (const button of section.querySelectorAll('[data-engine-model]')) {
    button.addEventListener('click',()=>{
      const next=button.dataset.engineModel;
      if(next===family) return;
      isolate(false);
      family=next;
      activeParts=family==='engine'?parts:vehicleParts;
      for(const pick of section.querySelectorAll('[data-engine-model]')) pick.setAttribute('aria-pressed',String(pick===button));
      const ids=new Set(activeParts.map(part=>part.id));
      for(const partButton of partButtons) partButton.hidden=!ids.has(partButton.dataset.enginePart);
      for(const marker of markers.values()) marker.hidden=true;
      byId('part-total').textContent=String(activeParts.length).padStart(2,'0');
      stage.setAttribute('aria-label',family==='engine'?'Modelo tridimensional do motor F-1':'Modelo tridimensional do Saturn V');
      target=0;
      viewer?.setModel(family);
      displayExpansion(0);
      select(activeParts[0].id);
    });
  }
  toggle.addEventListener('click',async()=>{
    await loadViewer();
    if(!viewer) return;
    isolate(false);
    target=target>.5?0:1;
    viewer.setExpansion(target,true);
  });
  range.addEventListener('input',()=>{
    if(isolated) isolate(false);
    target=Number(range.value)/100;
    displayExpansion(target);
    if(viewer) viewer.setExpansion(target);
    else loadViewer();
  });
  for(const button of partButtons) button.addEventListener('click',()=>select(button.dataset.enginePart));
  for(const [id,marker] of markers) marker.addEventListener('click',()=>select(id));
  const intersection=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible) loadViewer();
    viewer?.setVisible(visible && !document.hidden);
  });
  intersection.observe(stage);
  const visibility=()=>viewer?.setVisible(visible && !document.hidden);
  document.addEventListener('visibilitychange',visibility);
  select(selected);
  displayExpansion(expansion);
  if(import.meta.hot) import.meta.hot.dispose(()=>{
    intersection.disconnect();document.removeEventListener('visibilitychange',visibility);
    viewer?.dispose();
  });
}
