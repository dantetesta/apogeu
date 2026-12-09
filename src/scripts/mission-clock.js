// Screen time is deliberately condensed. Mission elapsed times follow the
// Apollo 11 Mission Report, table 3-I, and NASA's Apollo 11 ascent chronology.
export const orbitCut = 16;
export const flightEnd = 68;
export const events = { first:21, tower:27, second:33, parking:39, injection:43, coast:47, apollo:51, homeward:57, capsule:62 };
const { first,tower,second,parking,injection,coast,apollo,homeward,capsule }=events;
const anchors=[
  [14,14],[first,162.3],[first+2,164.3],[tower,197.9],[tower+2,199.9],
  [second,549],[second+2,551],[parking,709.33],[parking+2,711.33],
  [injection,9856.2],[injection+1.8,9858],[coast,10203.03],[apollo,11723],[homeward,11729],
  [capsule-2,701350.7],[capsule,701352.7],[flightEnd,701358.7]
];
export function missionTime(t) {
  if(t<=14) return t;
  for(let i=1;i<anchors.length;i++){
    const [end,met]=anchors[i], [start,previous]=anchors[i-1];
    if(t<=end) return previous+(met-previous)*(t-start)/(end-start);
  }
  return anchors.at(-1)[1];
}
export function missionLabel(t) {
  if(t < -6.5) return 'Contagem regressiva';
  if(t < 0) return 'Ignição na plataforma';
  if(t < 3) return 'Decolagem';
  if(t < 13) return 'Ascensão';
  if(t < orbitCut) return 'Torre ultrapassada';
  if(t < first) return 'Subida à alta atmosfera';
  if(t < tower) return 'Separação do 1º estágio · S-IC';
  if(t < second) return 'Descarte da torre de escape';
  if(t < parking) return 'Separação do 2º estágio · S-II';
  if(t < injection) return 'Entrada em órbita terrestre';
  if(t < coast) return 'Reignição do 3º estágio · rumo à Lua';
  if(t < apollo) return 'Fim da queima translunar';
  if(t < homeward) return 'Nave Apollo separada do S-IVB';
  if(t < capsule) return 'Oito dias depois · retorno à Terra';
  return 'Columbia se separa do módulo de serviço';
}
export function nextEvent(t) {
  // Show the approach and the opening of the gap on every jump.
  return ([first,tower,second,parking,injection,apollo,capsule].find(event => event-1.2>t+.12) ?? first)-1.2;
}
export function clockText(t) {
  const met=missionTime(t);
  const sec=met<0?Math.ceil(-met):Math.floor(met);
  const stamp=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,'0')).join(':');
  return (t>=14?'TEMPO CONDENSADO':'3D')+'  /  T'+(met<0?'−':'+')+stamp;
}
