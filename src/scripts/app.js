import './engine-ui.js';
import { createLaunchAudio } from './launch-audio.js';
import { countdown } from './ascent.js';
import {clockText, missionLabel, orbitCut, events} from './mission-clock.js';
import { vehicles } from '../data/vehicles.js';

const el = (id) => document.getElementById(id);
const frames = ['PLATAFORMA 39A\nKENNEDY SPACE CENTER', 'CÂMERA DA TORRE\nAPOLLO 11', 'DECOLAGEM\nAPOLLO 11'];
document.querySelectorAll('[data-about]').forEach(button => button.onclick = () => el('about').showModal());
document.querySelectorAll('[data-vehicle]').forEach(button => {
  button.onclick = () => {
    const v = vehicles[Number(button.dataset.vehicle)];
    el('detail-image').src = './images/' + v.img + '.webp';
    el('detail-label').textContent = 'ARQ — ' + v.id + ' / ' + v.program.toUpperCase();
    el('detail-title').textContent = v.name;
    el('detail-copy').textContent = v.description;
    el('detail-source').href = v.url;
    el('detail-facts').replaceChildren(...v.facts.map(([label,value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt'); dt.textContent = label;
      const dd = document.createElement('dd'); dd.textContent = value;
      row.append(dt,dd); return row;
    }));
    el('detail').showModal();
  };
});
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => {
  const r = d.getBoundingClientRect();
  if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
}));
const observer = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    document.querySelectorAll('nav a').forEach(link => link.classList.toggle('active',link.hash === '#' + entry.target.id));
  }
}, {rootMargin: '-15% 0px -35%'});
['inicio','motor','arquivo'].forEach(id => observer.observe(el(id)));

const soundtrack = createLaunchAudio();
let soundOn = false;
const soundButton = el('sound');
soundButton.onclick = async () => {
  soundButton.disabled = true;
  try {
    await soundtrack.setEnabled(!soundOn);
    soundOn = !soundOn;
    if(soundOn && frame===0 && playback.ended) flight?.restart();
    soundButton.title = 'Comunicações da Apollo 11 e gravação de campo dos motores';
    soundButton.setAttribute('aria-pressed',String(soundOn));
    soundButton.querySelector('span').textContent = soundOn ? 'Som ligado' : 'Som desligado';
  } catch {
    soundButton.title = 'Falha ao carregar o áudio. Clique para tentar novamente.';
    soundButton.querySelector('span').textContent = 'Tentar áudio';
  } finally {soundButton.disabled = false;}
};
const hero = el('inicio');
const host = el('stage');
let flight, loading, frame = 0, supportsFlight = true, onScreen = true;
let playback = { time: -countdown, paused: false, ended: false };
let lastSecond, lastPhase;
const photoLayer = document.querySelector('.hero-image');

function syncAudio() {
  soundtrack.sync(playback.time,playback.time<orbitCut && frame===0 && !!flight && onScreen && !document.hidden && !playback.paused && !playback.ended);
}
function syncRendering() {
  syncAudio();
  flight?.setVisible(frame === 0 && onScreen && !document.hidden);
}
function setPlaybackLabel(label, playing = false) {
  if (el('playback-label').textContent !== label) el('playback-label').textContent = label;
  el('launch').dataset.playing = String(playing);
}
function showFlightStatus(time, paused, ended) {
  playback = { time, paused, ended };
  syncAudio();
  if (frame !== 0) return;
  const clock = clockText(time);
  if(clock!==lastSecond){el('timecode').textContent=clock;lastSecond=clock;}
  const phase = ended ? 'Cápsula Columbia em voo livre · fim da sequência' : (paused ? 'Pausa · ' : '')+missionLabel(time);
  if (phase !== lastPhase) {
    el('phase').textContent = phase;
    el('skip-stage').firstChild.textContent=time>=events.capsule ? 'Rever separações ' : 'Próxima etapa ';
    setPlaybackLabel(ended ? 'Repetir lançamento' : paused ? 'Continuar lançamento' : 'Pausar lançamento', !paused && !ended);
    lastPhase = phase;
  }
}
async function prepareFlight() {
  if (loading || !supportsFlight) return loading;
  loading = import('./flight.js').then(({ startFlight }) => {
    flight = startFlight(host, showFlightStatus);
    selectFrame(frame);
  }).catch(() => {
    supportsFlight = false;
    host.replaceChildren();
    selectFrame(frame || 1);
  });
  return loading;
}
function selectFrame(value) {
  frame = value;
  const active = frame === 0 && !!flight;
  hero.dataset.view = active ? 'flight' : 'photo';
  el('restart').hidden = !active;
  el('skip-stage').hidden = !active;
  el('frame-number').textContent = String(supportsFlight ? frame + 1 : frame).padStart(2, '0');
  el('frame-total').textContent = supportsFlight ? '04' : '03';
  lastPhase = lastSecond = undefined;
  if (active) {
    showFlightStatus(playback.time, playback.paused, playback.ended);
  } else if (frame > 0) {
    photoLayer.dataset.frame = String(frame - 1);
    const [location, mission] = frames[frame - 1].split('\n');
    el('timecode').textContent = location;
    el('phase').textContent = mission;
    setPlaybackLabel(supportsFlight ? 'Ver lançamento 3D' : 'Próxima fotografia');
  }
  syncRendering();
}
function step(direction) {
  const min = supportsFlight ? 0 : 1;
  const total = frames.length + 1 - min;
  selectFrame(min + (frame - min + direction + total) % total);
}
el('prev').onclick = () => step(-1);
el('next').onclick = () => step(1);
el('launch').onclick = async () => {
  if (!supportsFlight) { step(1); return; }
  await prepareFlight();
  if (!flight) return;
  if (frame !== 0) { selectFrame(0); flight.restart(); }
  else if (playback.ended) flight.restart();
  else flight.togglePause();
};
el('restart').onclick = () => flight?.restart();
el('skip-stage').onclick = () => flight?.nextStage();
document.addEventListener('visibilitychange',syncRendering);
const heroVisibility = new IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  if (onScreen) prepareFlight();
  syncRendering();
});
heroVisibility.observe(hero);
if (matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
  const hero = el('inicio');
  hero.addEventListener('pointermove', event => {
    const rect = hero.getBoundingClientRect();
    hero.style.setProperty('--pan-x', (event.clientX / rect.width - .5) * 8 + 'px');
    hero.style.setProperty('--pan-y', ((event.clientY - rect.top) / rect.height - .5) * 6 + 'px');
  });
  hero.addEventListener('pointerleave', () => {
    hero.style.removeProperty('--pan-x'); hero.style.removeProperty('--pan-y');
  });
}

if(import.meta.hot) import.meta.hot.dispose(()=>{soundtrack.dispose();flight?.dispose();heroVisibility.disconnect();});
