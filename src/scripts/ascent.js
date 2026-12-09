// A fixed-step animation track is sampled by the vehicle, tracking camera and
// lingering exhaust. Replays and low-refresh devices share the same motion.
export const countdown = 8;
export const duration = 42;
const rate = 120;
const step = 1/rate;
const samples = [];
const ease = (a,b,t) => {const k=Math.min(1,Math.max(0,(t-a)/(b-a)));return k*k*(3-2*k);};
let x=0, y=0, vx=0, vy=0;
for(let i=0;i<=duration*rate;i++) {
  const t=i*step;
  const pitch=.19*ease(12,42,t);
  const roll=.53*ease(11,29,t);
  samples.push({x,y,pitch,roll});
  // Artistic acceleration envelope in scene units. The hull remains vertical
  // alongside the tower, then gradually leans into its climb.
  const rise=(.194+.13*ease(6,35,t))*ease(0,.72,t);
  vy+=rise*step;
  vx+=rise*Math.sin(pitch)*step;
  y+=vy*step;
  x+=vx*step;
}
export function sampleAscent(time,out) {
  const index=Math.max(0,Math.min(duration*rate,time*rate));
  const i=Math.floor(index), f=index-i;
  const a=samples[i],b=samples[Math.min(i+1,samples.length-1)];
  out.x=a.x+(b.x-a.x)*f;
  out.y=a.y+(b.y-a.y)*f;
  out.pitch=a.pitch+(b.pitch-a.pitch)*f;
  out.roll=a.roll+(b.roll-a.roll)*f;
  return out;
}
