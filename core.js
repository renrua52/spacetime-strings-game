export const TAU=Math.PI*2;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function rng(seed){let a=seed>>>0;return ()=>{a+=0x6D2B79F5;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}}
export function shuffle(a,r=Math.random){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export const CHALLENGE=Object.freeze({baseFrequency:440,frequencyDelta:3,melodySemitones:2,rhythmShiftBeats:.5});
export function makeQuiz(seed){
 const r=rng(seed),odd=Math.floor(r()*4),base=[60,64,67,69,67,64,62,60,62,65,69,72,71,67,64,60],beats=[1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,3];
 const highAt=1+Math.floor(r()*(base.length-2)),lowAt=1+Math.floor(r()*(base.length-2));
 // Alter two equal notes inside the same four-beat bar, preserving every later onset.
 let beatPosition=0;const rhythmPairs=[];
 for(let i=0;i<beats.length-1;i++){
  if(i>0&&beats[i]===1&&beats[i+1]===1&&beatPosition%4<=2)rhythmPairs.push(i);
  beatPosition+=beats[i];
 }
 const timeAt=rhythmPairs[Math.floor(r()*rhythmPairs.length)];
 const semitones=CHALLENGE.melodySemitones;
 const variants=[
  {notes:[...base],beats:[...beats],correct:true},
  {notes:base.map((n,i)=>i===highAt?n+semitones:n),beats:[...beats]},
  {notes:base.map((n,i)=>i===lowAt?n-semitones:n),beats:[...beats]},
  {notes:[...base],beats:beats.map((v,i)=>i===timeAt?v+CHALLENGE.rhythmShiftBeats:i===timeAt+1?v-CHALLENGE.rhythmShiftBeats:v)}
 ];
 const types=shuffle(['sine','triangle','square','saw'],r),target=types[Math.floor(r()*4)];
 return {freqs:[0,1,2,3].map(i=>CHALLENGE.baseFrequency+(i===odd?CHALLENGE.frequencyDelta:0)),odd,base,baseBeats:beats,variants:shuffle(variants,r),types,target};
}
export const SENSORS=[{x:1.6,y:3,label:'A'},{x:6.4,y:3,label:'B'},{x:4,y:4.8,label:'C'}];
export const SOLUTION=[{x:1.4,y:1.3},{x:6.4,y:1.6},{x:4.3,y:4.7}];
export const INITIAL=[{x:1,y:1},{x:4,y:1},{x:7,y:1}];
export function intensity(sources,p){return sources.reduce((n,s)=>n+1/((s.x-p.x)**2+(s.y-p.y)**2+.64),0)}
export const TARGETS=SENSORS.map(p=>{let v=intensity(SOLUTION,p);return {lo:v*.85,hi:v*1.15}});
export function roomStatus(sources){return SENSORS.map((p,i)=>{let value=intensity(sources,p),t=TARGETS[i];return {value,...t,ok:value>=t.lo&&value<=t.hi}})}
export function waveValue(type,p){p=((p%1)+1)%1;if(type==='sine')return Math.sin(TAU*p);if(type==='triangle')return 2/Math.PI*Math.asin(Math.sin(TAU*p));if(type==='square')return p<.5?1:-1;return 2*p-1}
export function normalizeWave(input){if(!Array.isArray(input)||input.length<8||input.some(x=>!Number.isFinite(x)))throw Error('Invalid wave');let a=input.map(x=>clamp(x,-1,1)),n=a.length;const drift=a[n-1]-a[0];a=a.map((v,i)=>v-drift*i/(n-1));const avg=a.reduce((s,x)=>s+x,0)/n;a=a.map(x=>x-avg);const peak=Math.max(...a.map(Math.abs));if(peak<.035)throw Error('请画出一些起伏，再试一次');return a.map(x=>x/peak*.9)}
export function resample(a,n=64){return Array.from({length:n},(_,i)=>{const k=i*(a.length-1)/(n-1),j=Math.floor(k),f=k-j;return a[j]*(1-f)+(a[Math.min(j+1,a.length-1)]||0)*f})}
export function coefficients(a,max=24){let re=[],im=[];for(let h=1;h<=max;h++){let x=0,y=0;for(let i=0;i<a.length;i++){x+=a[i]*Math.cos(TAU*h*i/a.length);y+=a[i]*Math.sin(TAU*h*i/a.length)}re.push(2*x/a.length);im.push(2*y/a.length)}return {re,im}}
export function encodeWave(a){const chars=resample(a,64).map(x=>String.fromCharCode(Math.round((clamp(x,-1,1)+1)*127.5))).join('');return btoa(chars).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')}
export function decodeWave(s){if(typeof s!=='string'||s.length>100||!/^[\w-]+$/.test(s))throw Error('Invalid link');const bin=atob(s.replaceAll('-','+').replaceAll('_','/'));if(bin.length!==64)throw Error('Invalid link');return Array.from(bin,c=>(c.charCodeAt(0)/127.5-1))}
function harmonicTable(type,freq,sr,coef){let harmonics=Math.min(24,Math.floor(sr*.43/freq)),n=1024,t=new Float32Array(n);for(let i=0;i<n;i++){const p=i/n;let v=0;for(let h=1;h<=harmonics;h++){let r=0,s=0;if(coef){r=coef.re[h-1]||0;s=coef.im[h-1]||0}else if(type==='sine'){s=h===1?1:0}else if(type==='triangle'){s=h%2?8/Math.PI**2*((h%4===1)?1:-1)/h**2:0}else if(type==='square'){s=h%2?4/Math.PI/h:0}else if(type==='saw'){s=-2/Math.PI/h}else{s=h===1?1:h===2?.27:h===3?.1:0}v+=r*Math.cos(TAU*h*p)+s*Math.sin(TAU*h*p)}t[i]=v}return t}
export function renderNotes(notes,{type='soft',wave=null,sr=22050,tail=.25}={}){let len=Math.ceil((Math.max(...notes.map(n=>n.start+n.dur))+tail)*sr);const out=new Float32Array(len),coef=wave?coefficients(wave):null,cache=new Map();for(const note of notes){let f=note.freq||440*Math.pow(2,(note.midi-69)/12),key=f.toFixed(4),table=cache.get(key);if(!table){table=harmonicTable(type,f,sr,coef);cache.set(key,table)}let from=Math.round(note.start*sr),count=Math.round(note.dur*sr),amp=note.amp??.28;for(let j=0;j<count&&from+j<len;j++){let seconds=j/sr,remain=(count-j)/sr,env=Math.min(1,seconds/.025,remain/.1);env=Math.max(0,env);let phase=j*f/sr%1*1024,k=Math.floor(phase),v=table[k]+(table[(k+1)%1024]-table[k])*(phase-k);out[from+j]+=v*amp*env*(.65+.35*Math.exp(-seconds*3))}}let peak=0;for(const v of out)peak=Math.max(peak,Math.abs(v));if(peak>.9)for(let i=0;i<len;i++)out[i]*=.9/peak;return {samples:out,sr}}
// Match the active-signal RMS to the first question's 440 Hz sine tone.
export function renderTimbreTone(type){
 const sound=renderNotes([{freq:220,start:0,dur:1.3}],{type});
 const reference=renderNotes([{freq:440,start:0,dur:2}],{type:'sine'});
 const rms=(audio,duration)=>{const count=Math.round(duration*audio.sr);let sum=0;for(let i=0;i<count;i++)sum+=audio.samples[i]**2;return Math.sqrt(sum/count)};
 const gain=rms(reference,2)/rms(sound,1.3);
 for(let i=0;i<sound.samples.length;i++)sound.samples[i]*=gain;
 return sound;
}
export function wavBytes({samples,sr}){const b=new ArrayBuffer(44+samples.length*2),v=new DataView(b),s=(o,t)=>[...t].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));s(0,'RIFF');v.setUint32(4,b.byteLength-8,true);s(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);s(36,'data');v.setUint32(40,samples.length*2,true);samples.forEach((x,i)=>v.setInt16(44+i*2,Math.round(clamp(x,-1,1)*32767),true));return b}
export function melodyNotes(notes,beats=null){let t=0;return notes.map((m,i)=>{let beat=beats?.[i]??1,d=beat*.3,n={midi:m,start:t,dur:d*.9};t+=d;return n})}
// Shared score keeps the background and hand-drawn performance in sync.
export function backgroundScore(){
 const beat=60/112,chords=[[48,55,60,64],[45,52,57,60],[53,60,65,69],[55,62,67,71]],pattern=[0,2,1,3,2,1,3,2];
 const melody=[],bass=[];
 for(let step=0;step<64;step++){
  const start=step*beat/2,chord=chords[Math.floor(step/16)%4];
  melody.push({midi:chord[pattern[step%8]]+12,start,dur:beat*.7,amp:.27});
  if(step%4===0)bass.push({midi:chord[0]-12,start,dur:beat*1.7,amp:.13});
 }
 return {beat,length:beat*32,melody,bass};
}
export function compose(){const {melody,bass}=backgroundScore();return [...melody,...bass]}
