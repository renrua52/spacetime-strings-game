import {wavBytes} from './core.js?v=hard-2';
// Original 112 BPM loop. Audio is synthesized locally; no external music files.
export function backgroundLoop(sr=22050){
 const beat=60/112,length=beat*32,samples=new Float32Array(Math.ceil(length*sr));
 const add=(time,duration,voice)=>{const start=Math.round(time*sr),count=Math.round(duration*sr);for(let i=0;i<count;i++)samples[(start+i)%samples.length]+=voice(i/sr,i/count)};
 const hz=m=>440*2**((m-69)/12),chords=[[48,55,60,64],[45,52,57,60],[53,60,65,69],[55,62,67,71]];
 let noiseSeed=731;const noise=()=>{noiseSeed=(Math.imul(noiseSeed,1664525)+1013904223)>>>0;return noiseSeed/4294967296*2-1};
 for(let step=0;step<64;step++){
  const t=step*beat/2,chord=chords[Math.floor(step/16)%4],note=chord[[0,2,1,3,2,1,3,2][step%8]]+12,f=hz(note);
  add(t,beat*.7,(s,p)=>(Math.sin(2*Math.PI*f*s)+.16*Math.sin(4*Math.PI*f*s))*.15*Math.min(1,s/.008)*Math.exp(-p*5)*(1-p));
  add(t,.045,(s,p)=>noise()*.06*Math.exp(-p*8)*Math.min(1,s/.002));
  if(step%2===0)add(t,.18,(s,p)=>Math.sin(2*Math.PI*(48*s+7*(1-Math.exp(-s*32))))*.25*Math.exp(-p*7)*Math.min(1,s/.003));
  if(step%4===2)add(t,.12,(s,p)=>(noise()*.7+Math.sin(2*Math.PI*185*s)*.3)*.10*Math.exp(-p*7)*Math.min(1,s/.002));
  if(step%4===0){const bass=hz(chord[0]-12);add(t,beat*1.7,(s,p)=>Math.sin(2*Math.PI*bass*s)*.16*Math.min(1,s/.015)*Math.exp(-p*3)*(1-p))}
 }
 return {samples,sr};
}
export function createSoundscape(foreground,canvas){
 let context=null,analyser=null,musicGain=null,source=null,musicAnalyser=null,musicData=null,musicEnergy=0,frame=0,data=null,started=false,muted=false,ducked=false,energy=0,last=0,w=0,h=0;
 const background=document.querySelector('#backgroundMusic');
 const brush=canvas.getContext('2d'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 function controls(){document.querySelectorAll('.sound-icon').forEach(b=>{b.textContent=muted?'♫̸':'♪';b.setAttribute('aria-label',muted?'开启背景音乐':'关闭背景音乐');b.setAttribute('aria-pressed',String(!muted))})}
 function gain(){if(!musicGain)return;const now=context.currentTime,value=muted||ducked||document.hidden?0:.24;musicGain.gain.cancelScheduledValues(now);if(value===0)musicGain.gain.setValueAtTime(0,now);else musicGain.gain.setTargetAtTime(value,now,.18);canvas.dataset.musicMuted=String(value===0)}
 function prepare(){
  if(context)return;
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx)throw Error('当前浏览器不支持音频，请换一个浏览器打开');
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
  context=new AudioCtx();analyser=context.createAnalyser();analyser.fftSize=1024;data=new Float32Array(analyser.fftSize);analyser.connect(context.destination);
  musicGain=context.createGain();musicGain.gain.value=0;
  musicAnalyser=context.createAnalyser();musicAnalyser.fftSize=1024;musicData=new Float32Array(1024);musicGain.connect(musicAnalyser);musicAnalyser.connect(analyser);
  const loop=backgroundLoop();let peak=0;for(const value of loop.samples)peak=Math.max(peak,Math.abs(value));for(let i=0;i<loop.samples.length;i++)loop.samples[i]*=.72/peak;
  background.src=URL.createObjectURL(new Blob([wavBytes(loop)],{type:'audio/wav'}));background.loop=true;background.preload='auto';background.load();
  source=context.createMediaElementSource(background);source.connect(musicGain);
  context.createMediaElementSource(foreground).connect(analyser);started=true;gain();
 }
 async function start(timeout=8000){
  prepare();
  const running=Promise.all([context.resume(),background.paused?background.play():Promise.resolve()]);
  let timer;try{await Promise.race([running,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('请点击开启声音')),timeout)})])}finally{clearTimeout(timer)}
  if(context.state!=='running')throw Error('请点击开启声音');
  const beginning=context.currentTime,position=background.currentTime,deadline=performance.now()+2000;
  while(context.currentTime<=beginning||background.paused||background.currentTime===position){if(performance.now()>deadline)throw Error('音频尚未启动，请重试');await new Promise(r=>setTimeout(r,20))}
  canvas.dataset.audioState=context.state;
 }
 async function musicReady(){
  const deadline=performance.now()+2500;while(musicEnergy<.001||background.paused){if(performance.now()>deadline)throw Error('背景音乐尚未就绪，请重试');await new Promise(r=>setTimeout(r,25))}
 }
 function resize(){const r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);w=r.width;h=r.height;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);brush.setTransform(dpr,0,0,dpr,0,0)}
 function draw(now){
  if(document.hidden){frame=0;return}const dt=Math.min((now-last)/1000||.016,.1);last=now;
  let rms=0;if(analyser&&context.state==='running'){analyser.getFloatTimeDomainData(data);for(const x of data)rms+=x*x;rms=Math.sqrt(rms/data.length)}
  energy+=(rms-energy)*(1-Math.exp(-dt/(rms>energy?.035:.16)));
  musicEnergy=0;if(musicAnalyser&&context.state==='running'){musicAnalyser.getFloatTimeDomainData(musicData);for(const x of musicData)musicEnergy+=x*x;musicEnergy=Math.sqrt(musicEnergy/musicData.length)}
  canvas.dataset.musicTime=background.currentTime.toFixed(3);canvas.dataset.musicLevel=musicEnergy.toFixed(5);
  const amplitude=Math.min(ducked?23:4,energy*175),phase=now*.0028;canvas.dataset.level=energy.toFixed(5);canvas.dataset.amplitude=amplitude.toFixed(2);
  brush.clearRect(0,0,w,h);
  const layers=[{shift:-.8,scale:1.28,alpha:.15},{shift:.65,scale:1.12,alpha:.23},{shift:-.4,scale:.85,alpha:.34},{shift:.3,scale:.7,alpha:.46},{shift:0,scale:1,alpha:.92}];
  for(const layer of layers){
   brush.beginPath();const swing=Math.min(h*.5-4,amplitude*layer.scale),offset=phase+layer.shift;
   for(let x=0;x<=w;x+=2){const u=x/w,envelope=Math.sin(Math.PI*u),v=reduce.matches?0:(Math.sin(u*Math.PI*6-offset)+.28*Math.sin(u*Math.PI*12+offset*.7))/1.28;const y=h*.5+swing*envelope*v;x?brush.lineTo(x,y):brush.moveTo(x,y)}
   brush.strokeStyle=`rgba(139,101,167,${layer.alpha})`;brush.lineWidth=layer.shift===0?1.6:1;brush.shadowColor='#aa84c348';brush.shadowBlur=layer.shift===0?7:0;brush.stroke();
  }
  brush.shadowBlur=0;
  frame=requestAnimationFrame(draw);
 }
 function resume(){if(started)start().catch(()=>{});gain();if(!frame){last=0;frame=requestAnimationFrame(draw)}}
 document.addEventListener('pointerdown',()=>start().catch(()=>{}),{capture:true});document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')start().catch(()=>{})},{capture:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){gain();background.pause();context?.suspend();cancelAnimationFrame(frame);frame=0;energy=0}else resume()});
 window.addEventListener('pagehide',()=>{gain();background.pause();context?.suspend();cancelAnimationFrame(frame);frame=0});window.addEventListener('pageshow',resume);
 const observer=new ResizeObserver(resize);observer.observe(canvas);resize();frame=requestAnimationFrame(draw);
 return {prepare,ensureReady:start,musicReady,async validate(bytes){prepare();await context.decodeAudioData(bytes.slice(0))},setForegroundActive(value){ducked=value;gain()},toggleMusic(){muted=!muted;start().catch(()=>{});gain();controls()},refreshControls:controls};
}
