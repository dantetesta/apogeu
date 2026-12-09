// The two recordings share the animation clock. The PAO announcer says "zero"
// at 9.28 seconds in the radio excerpt; the field recording peaks at 8 seconds.
const takes = [
  {name:'field', url:'./audio/launch-field.mp3', zero:8},
  {name:'radio', url:'./audio/apollo11-launch.mp3', zero:9.28}
];

export function createLaunchAudio() {
  let context, loaded, enabled=false, nodes=[], scheduledTime=0, scheduledClock=0;
  let last={time:-8, playing:false};
  let master, fieldGain, radioGain, fieldFilter;
  let buffers;
  function stop() {
    if (!nodes.length) return;
    const now=context.currentTime;
    for(const {source,gate} of nodes) {
      gate.gain.cancelScheduledValues(now);
      gate.gain.setTargetAtTime(0,now,.009);
      try {source.stop(now+.055);} catch { /* The excerpt has ended. */ }
    }
    nodes=[];
  }
  function sync(time,playing) {
    last={time,playing};
    if(!enabled || !playing || !buffers || context.state!=='running') { stop();return; }
    const now=context.currentTime;
    if(!nodes.length || Math.abs((now-scheduledClock+scheduledTime)-time)>.34) {
      stop();
      for(let i=0;i<takes.length;i++) {
        const offset=time+takes[i].zero;
        if(offset>=buffers[i].duration) continue;
        const source=context.createBufferSource(), gate=context.createGain();
        source.buffer=buffers[i];
        gate.gain.setValueAtTime(0,now);
        gate.gain.linearRampToValueAtTime(1,now+.045);
        source.connect(gate).connect(i===0?fieldFilter:radioGain);
        source.onended=()=>{source.disconnect();gate.disconnect();};
        source.start(now+Math.max(0,-offset),Math.max(0,offset));
        nodes.push({source,gate});
      }
      scheduledClock=now;scheduledTime=time;
    }
    // Keep the field recording's real dynamics. Only soften its distant top
    // end and place the launch-control communications behind the motor roar.
    const leaving=Math.min(1,Math.max(0,(time-13)/29));
    fieldFilter.frequency.setTargetAtTime(15800-8000*leaving,now,.25);
    const fade=Math.min(1,Math.max(0,(16-time)/2));
    fieldGain.gain.setTargetAtTime((.90-.08*leaving)*fade,now,.15);
    radioGain.gain.setTargetAtTime((time<0?.56:.44)*fade,now,.18);
  }
  function openContext() {
    const Audio=window.AudioContext || window.webkitAudioContext;
    context=new Audio();
    master=context.createDynamicsCompressor();
    master.threshold.value=-8;master.knee.value=6;master.ratio.value=3;
    master.attack.value=.007;master.release.value=.15;master.connect(context.destination);
    fieldFilter=context.createBiquadFilter();fieldFilter.type='lowpass';fieldFilter.Q.value=.64;
    fieldGain=context.createGain();fieldFilter.connect(fieldGain).connect(master);
    radioGain=context.createGain();radioGain.connect(master);
  }
  async function setEnabled(value) {
    enabled=value;
    if (!enabled) {stop();return;}
    if(!context) openContext();
    const resumed=context.resume(); // Invoke inside the sound button's user gesture.
    loaded ??= Promise.all(takes.map(async({url})=>{
      const response=await fetch(url);
      if(!response.ok) throw Error('Áudio indisponível');
      return context.decodeAudioData(await response.arrayBuffer());
    })).catch(error=>{loaded=undefined;throw error;});
    try {
      [buffers]=await Promise.all([loaded,resumed]);
      sync(last.time,last.playing);
    } catch(error) {enabled=false;stop();throw error;}
  }
  return {sync,setEnabled,dispose(){enabled=false;stop();context?.close();}};
}
