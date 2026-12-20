
/* ================= Ресурсы из APK (иконки, шрифты, анимации, строки) ================= */
let A=A0;
const L_=k=>A.str[k]||k;
const ic=n=>A.icons[n]?`<svg class="ai" viewBox="${A.icons[n][0]}">${A.icons[n][1]}</svg>`:'';
function paintIcons(){document.querySelectorAll('[data-ic]').forEach(e=>{e.innerHTML=ic(e.dataset.ic)})}

/* ================= Состояние =================
   Модель повторяет проект Tracket:
   clips  — Последовательность (главные клипы подряд)
   ov     — Наложение: видео, фото и текст поверх, в строках (row)
   audios — аудиослои */
const $=id=>document.getElementById(id);
const cv=$('cv'),ctx=cv.getContext('2d'),tl=$('tl'),tk=$('tk');
let S={v:3,clips:[],ov:[],audios:[],ratio:'orig',markers:[],muteMain:false};
const media={};               // id -> {kind, el, url, dur, thumb, peaks, name, gain}
let sel=null;                 // {type:'v'|'o'|'a', id}
let pps=60;                   // пикселей на секунду (зум)
let T=0;                      // время под курсором (центр таймлайна)
let playing=false,playT0=0,playN0=0;
let uid=1;const nid=p=>p+(uid++)+'_'+Math.random().toString(36).slice(2,6);
const undoS=[],redoS=[];
const snapState=()=>JSON.stringify({clips:S.clips,ov:S.ov,audios:S.audios,ratio:S.ratio,markers:S.markers,muteMain:S.muteMain});
function commit(fn){undoS.push(snapState());if(undoS.length>80)undoS.shift();redoS.length=0;fn();changed()}
function restore(js){const o=JSON.parse(js);Object.assign(S,o);$('ratio').value=S.ratio;setRatio();if(sel&&!find(sel))sel=null;changed()}
$('undo').onclick=()=>{if(!undoS.length)return;redoS.push(snapState());restore(undoS.pop())};
$('redo').onclick=()=>{if(!redoS.length)return;undoS.push(snapState());restore(redoS.pop())};

const RATIO_LIST=['orig','9:16','16:9','1:1','4:3','3:2','2:3','4:5','21:9','9:21'];
/** Размер холста для соотношения: длинная сторона 1280. «Исходный» — по первому клипу. */
function ratioDims(r=S.ratio){let a,b;if(r==='orig'){const m=media[S.clips[0]?.src];[a,b]=m?.w&&m?.h?[m.w,m.h]:[9,16]}else[a,b]=r.split(':').map(Number);const k=960/Math.max(a,b);return[Math.round(a*k/2)*2,Math.round(b*k/2)*2]}
const RATIOS=new Proxy({},{get:(_,r)=>ratioDims(r)});
function setRatio(){const [w,h]=previewDims();if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}fitCanvas();const l=$('ratioLbl');if(l)l.textContent=S.ratio==='orig'?L_('aspect_ratio_original'):S.ratio;const i=$('ratioBtn')?.querySelector('i');if(i){const k=17/Math.max(w,h);i.style.width=Math.max(6,w*k)+'px';i.style.height=Math.max(6,h*k)+'px'}}
$('ratio').onchange=e=>commit(()=>{S.ratio=e.target.value;setRatio()});
function fitCanvas(){const b=$('cvw').getBoundingClientRect(),r=cv.width/cv.height;let w=b.width,h=w/r;if(h>b.height){h=b.height;w=h*r}cv.style.width=w+'px';cv.style.height=h+'px'}
new ResizeObserver(()=>{fitCanvas();renderTL()}).observe(document.body);

/* ================= Время ================= */
/* --- Ремап времени — порт APK: TimePreset → точки TimeCurvePoint (tgb.c), кривая bfb (TimeKeyEase, касательные, Безье),
   длительность tgb.a (длина пути × множитель пресета), параметры по умолчанию tgb.d (повторы, плавность 0.7, опора). --- */
const sstep=t=>t*t*(3-2*t);
const TE={SMOOTH:0,LINEAR:1,GENTLE:2,EASE:3,STRONG:4,SHARP:5,OVERSHOOT:6,ELASTIC:7,BOUNCE:8,HOLD:9};
const teT=e=>e===2?.4:e===3?.42:e===4?.75:1/3;
const tp=(o,s,ei=1,eo=1,ti,to)=>({o,s,ei,eo,ti:ti??teT(ei),to:to??teT(eo)});
const clamp01=v=>Math.min(1,Math.max(0,v)),clampR=(v,a,b)=>Math.min(b,Math.max(a,v));
const elasticOut=f=>f<=0?0:f>=1?1:Math.sin((f*10-.75)*2.0943951023931953)*2**(-10*f)+1;
const expoIn=f=>f<=0?0:f>=1?1:(2**((f-1)*10)-9.765625e-4)/.9990234375;
const bounceTE=f=>1-Math.abs(Math.cos(3.5*f*Math.PI))*(1-f)**6;
const bez=(a,b,c,d,t)=>{const u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d};
function timeCurve(points){let P=points.map(p=>({...p,o:clamp01(p.o),s:clamp01(p.s),ti:clamp01(p.ti),to:clamp01(p.to)})).sort((a,b)=>a.o-b.o);
  if(P.length<2)P=[tp(0,0),tp(1,1)];P[0].o=0;P[P.length-1].o=1;const n=P.length;
  const slope=i=>{const dx=P[i+1].o-P[i].o;if(dx<=1e-4||P[i].eo===TE.HOLD||P[i+1].ei===TE.HOLD)return 0;return (P[i+1].s-P[i].s)/dx};
  const tan=[];for(let k=0;k<n;k++){const a=k>0?slope(k-1):null,b=k<n-1?slope(k):null;let h=null;if(a!=null&&b!=null)h=a*b<=0?0:2/(1/b+1/a);tan.push([h??a??0,h??b??0])}
  const handles=i=>{const A=P[i],B=P[i+1],dx=B.o-A.o,s0=A.s,s1=B.s,ds=s1-s0,mn=Math.min(s0,s1),mx=Math.max(s0,s1);let x1=clampR(A.to,.05,.95),x2,y1,y2;const iin=clampR(B.ti,.05,.95);x2=1-iin;
    switch(A.eo){case 0:y1=clampR(tan[i][1]*x1*dx+s0,mn,mx);break;case 6:y1=s0-ds*.5;break;case 2:y1=ds*x1*.5+s0;break;case 3:case 4:y1=s0;break;default:y1=ds/3+s0;x1=1/3}
    switch(B.ei){case 0:y2=clampR(s1-tan[i+1][0]*iin*dx,mn,mx);break;case 6:y2=ds*.5+s1;break;case 2:y2=s1-ds*iin*.5;break;case 3:case 4:y2=s1;break;default:y2=s1-ds/3;x2=2/3}
    if(!(A.eo===6||B.ei===6||((s1<s0||y1<=y2)&&(s1>=s0||y1>=y2)))){y1=y2=(y1+y2)/2}return[x1,y1,x2,y2]};
  return f=>{f=clamp01(f);let i=0;while(i<n-2&&f>P[i+1].o)i++;const A=P[i],B=P[i+1],dx=B.o-A.o;if(dx<=1e-4)return B.s;const t=clamp01((f-A.o)/dx);
    if(A.eo===TE.HOLD||B.ei===TE.HOLD)return A.s;const ds=B.s-A.s;let r;
    if(B.ei===TE.BOUNCE)r=A.s+ds*bounceTE(t);else if(A.eo===TE.BOUNCE)r=A.s+ds*(1-bounceTE(1-t));
    else if(B.ei===TE.ELASTIC)r=A.s+ds*elasticOut(t);else if(A.eo===TE.ELASTIC)r=A.s+ds*(1-elasticOut(1-t));
    else if(B.ei===TE.SHARP)r=A.eo===TE.SHARP?A.s+ds*(t<.5?(1-expoIn(1-2*t))/2:.5+expoIn(2*t-1)/2):A.s+ds*expoIn(t);
    else if(A.eo===TE.SHARP)r=A.s+ds*(1-expoIn(1-t));
    else{const [x1,y1,x2,y2]=handles(i);let lo=0,hi=1,u=t;for(let k=0;k<32;k++){const x=bez(0,x1,x2,1,u);if(Math.abs(x-t)<1e-5)break;if(x<t)lo=u;else hi=u;u=(lo+hi)/2}r=bez(A.s,y1,y2,B.s,u)}
    return clamp01(r)}}
const PRESET_ORDER=['DIRECT','REVERSE','SMOOTH_REVERSE','BOOMERANG','PING_PONG','REWIND','RAMP','SLOW_DOWN','SPEED_UP','PULSE','BULLET_TIME','IMPACT','REPLAY','FREEZE','STUTTER'];
function presetPoints(name,rep,sm,pv){const ord=PRESET_ORDER.indexOf(name),s=clamp01(sm),f3=.78*s+.12,E=s<=0?TE.LINEAR:TE.SMOOTH,R=clampR(Math.round(rep),1,10),v=clampR(pv,.05,1),S=(o,q)=>tp(o,q,E,E,f3,f3);
  switch(ord){case 0:return[tp(0,0),tp(1,1)];case 1:return[tp(0,1),tp(1,0)];case 2:return[tp(0,0),S(.5,v),tp(1,0)];case 3:return[tp(0,0),tp(.5,v),tp(1,0)];
    case 4:{const a=[],n=R*2;for(let k=0;k<=n;k++){const q=k%2===0?0:Math.max(.05,v);a.push(k===0||k===n?tp(k/n,q):S(k/n,q))}return a}
    case 5:return[tp(0,0),S(.48,v),S(.64,Math.max(0,v*.25)),tp(1,1)];
    case 6:{const m=Math.min(v,1-v,.08);return dedupe([tp(0,0),S(.2,v-m),S(.8,v+m),tp(1,1)])}
    case 7:return[tp(0,0),S(.3,Math.min(v,.9)),tp(1,1)];case 8:return[tp(0,0),S(.7,clampR(v,.1,.95)),tp(1,1)];
    case 9:{const a=[tp(0,0)];for(let k=0;k<R;k++){const b=k/R;a.push(S(.5/R+b,.2/R+b));if(k<R-1)a.push(S((k+1)/R,(k+1)/R))}a.push(tp(1,1));return a}
    case 10:{const m=Math.min(v,1-v,.03);return dedupe([tp(0,0),S(.25,v-m),S(.75,v+m),tp(1,1)])}
    case 11:{const q=clampR(v,.05,.92);return[tp(0,0),tp(.4,q,TE.SHARP,TE.EASE),tp(.65,q+.03,TE.EASE,TE.SHARP),tp(1,1)]}
    case 12:{const q=Math.max(v,.35);return[tp(0,0),S(.35,q),S(.45,q-.3),tp(1,Math.min(q+.1,1))]}
    case 13:{const a=clampR(v*.7,.1,.6),b=Math.min(.25+a,.9);return[tp(0,0),S(a,v),S(b,v),tp(1,1)]}
    case 14:{const a=clampR(v*.8,.1,.8),d=Math.min(.05,v),r=[tp(0,0),tp(a,v)];for(let k=1;k<=R;k++){r.push(tp(a+(2*k-1)*.035,v-d),tp(a+2*k*.035,v))}r.push(tp(1,1));const L=r[r.length-1].o||1;return r.map(p=>({...p,o:p.o/L}))}}
  return[tp(0,0),tp(1,1)]}
function dedupe(a){return a.filter((p,i)=>i===0||p.o>a[i-1].o)}
const PRESET_DEF=n=>({rep:['PING_PONG','PULSE','STUTTER'].includes(n)?3:1,sm:.7,pv:['REWIND','REPLAY'].includes(n)?.7:['RAMP','BULLET_TIME','IMPACT','FREEZE','STUTTER'].includes(n)?.5:n==='SLOW_DOWN'?.65:n==='SPEED_UP'?.35:1});
const PMUL={REWIND:.75,RAMP:1.6,SLOW_DOWN:1.4,SPEED_UP:1.4,PULSE:1.3,IMPACT:1.3,BULLET_TIME:1.5,REPLAY:1.1};
function buildPreset(name,p){p={...PRESET_DEF(name),...(p||{})};const ev=timeCurve(presetPoints(name,p.rep,p.sm,p.pv));let k=1,mono=true,prev=ev(0),arc=0;
  for(let i=1;i<=512;i++){const v=ev(i/512);arc+=Math.abs(v-prev);if(v<prev-1e-6)mono=false;prev=v}
  if(name!=='DIRECT'&&name!=='REVERSE'){k=arc*(PMUL[name]||1);if(name==='FREEZE')k+=.5}
  return{k,f:ev,mono:mono?1:0,arc}}
const PRESETS=new Proxy({},{get:(o,n)=>o[n]||(o[n]=buildPreset(n))});
const tmCache=new Map();
/* --- Кривая скорости — порт APK: точки SpeedPoint(position, speed), шкала fda (0.1…10×, 1× посередине),
   кубические сегменты с горизонтальными касательными (xca), интегрирование скорости по времени ролика (l39 → SpeedCurveSampled). */
const SPEED_BANDS=[[.1,.5,1,.75],[.5,1,.75,.5],[1,5,.5,.25],[5,10,.25,0]];
const spdToY=s=>{s=Math.min(10,Math.max(.1,s));const l=Math.log10(s);for(const [a,b,c,d] of SPEED_BANDS)if(s>=a&&s<=b){const la=Math.log10(a);return c+(d-c)*(l-la)/(Math.log10(b)-la)}return 0};
const yToSpd=y=>{y=Math.min(1,Math.max(0,y));for(const [a,b,c,d] of SPEED_BANDS)if(y<=Math.max(c,d)&&y>=Math.min(c,d)){const la=Math.log10(a);return 10**(la+(Math.log10(b)-la)*(y-c)/(d-c))}return 10};
const normCurve=cv=>Array.isArray(cv[0])?cv:cv.map((v,i)=>[i/(cv.length-1),2**v]);
function curveSamples(cv){const P=normCurve(cv),out=[];out.push([P[0][0],spdToY(P[0][1])]);
  for(let i=0;i<P.length-1;i++){const [x0,s0]=P[i],[x1,s1]=P[i+1],y0=spdToY(s0),y1=spdToY(s1),h=(x1-x0)*.5;
    for(let k=1;k<=64;k++){const t=k/64,u=1-t,x=u*u*u*x0+3*u*u*t*(x0+h)+3*u*t*t*(x1-h)+t*t*t*x1,y=u*u*u*y0+3*u*u*t*y0+3*u*t*t*y1+t*t*t*y1;out.push([x,y])}}return out}
function fromCurve(cv){const S0=curveSamples(cv),xs=[0],cum=[0];let ps=yToSpd(S0[0][1]),px=0,acc=0;
  for(let i=1;i<S0.length;i++){const [x,y]=S0[i],s=yToSpd(y);acc+=(ps+s)*(x-px)*.5;xs.push(x);cum.push(acc);ps=s;px=x}
  const tot=Math.max(1e-6,acc);
  return{k:1/tot,mono:1,f:u=>{let lo=0,hi=xs.length-1;if(u<=0)return 0;if(u>=1)return 1;while(hi-lo>1){const m=(lo+hi)>>1;if(xs[m]<=u)lo=m;else hi=m}const fr=(u-xs[lo])/Math.max(1e-9,xs[hi]-xs[lo]);return (cum[lo]+(cum[hi]-cum[lo])*fr)/tot}}}
/** Пресеты кривых скорости — Curve.d из APK (9 штук, в том же порядке). */
const SPEED_CURVES=[[[0,1],[.5,1],[1,1]],[[0,5],[.5,.5],[1,5]],[[0,1],[.15,2.5],[.3,.4],[.5,3],[.7,.6],[.85,2],[1,1]],[[0,1],[.2,5],[.35,.5],[.65,.5],[.8,5],[1,1]],[[0,.5],[.5,1],[1,5]],[[0,5],[.5,1],[1,.5]],[[0,1],[.12,3],[.24,1],[.36,3],[.48,1],[.6,3],[.84,1],[1,3]],[[0,4],[.2,.5],[.5,1],[1,1]],[[0,1],[.5,1],[.8,4],[1,4]]];
function timeMap(c){if(c.curve){const key='c'+JSON.stringify(c.curve);if(!tmCache.has(key))tmCache.set(key,fromCurve(c.curve));return tmCache.get(key)}
  if(c.preset&&c.pp){const key='p'+c.preset+JSON.stringify(c.pp);if(!tmCache.has(key))tmCache.set(key,buildPreset(c.preset,c.pp));return tmCache.get(key)}
  return PRESETS[c.preset||'DIRECT']}
/** Сколько секунд ролика занимает секунда исходника. */
const F=c=>c.hold?1:timeMap(c).k/(c.curve?1:(c.speed||1));
const clipDur=c=>c.hold?c.hold:(c.out-c.in)*F(c);
/** Время в исходнике для момента r (секунды от начала клипа). */
function srcAt(c,r){if(c.hold)return c.in;const D=clipDur(c),u=Math.min(1,Math.max(0,r/D));return c.in+timeMap(c).f(u)*(c.out-c.in)}
const rateAt=(c,r)=>(srcAt(c,r+.02)-srcAt(c,r))/.02;
const monotonic=c=>!c.preset||!!PRESETS[c.preset].mono;
function seq(){let s=0;return S.clips.map(c=>{const d=clipDur(c),o={c,start:s,end:s+d};s+=d;return o})}
const audDur=a=>(a.out-a.in)/(a.speed||1);
const ovDur=o=>o.kind==='text'||o.kind==='shape'||o.kind==='txm'?o.dur:clipDur(o);
const itemDur=(k,x)=>k==='a'?audDur(x):k==='o'?ovDur(x):clipDur(x);
function total(){let e=seq().reduce((m,o)=>o.end,0);for(const o of S.ov)e=Math.max(e,o.start+ovDur(o));for(const a of S.audios)e=Math.max(e,a.start+audDur(a));return e}
const fmt=t=>{t=Math.max(0,t);const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(1)};
const listOf=k=>k==='v'?S.clips:k==='o'?S.ov:S.audios;
function find(s){if(!s)return null;return listOf(s.type).find(x=>x.id===s.id)}

/* ================= Ключевые кадры (TimeKeyEase из APK) ================= */
const KEASE={SMOOTH:t=>t*t*(3-2*t),LINEAR:t=>t,GENTLE:t=>t<.5?2*t*t:1-(-2*t+2)**2/2,EASE:t=>1-(1-t)**2,STRONG:t=>t<.5?8*t**4:1-(-2*t+2)**4/2,
  SHARP:t=>t<.5?16*t**5:1-(-2*t+2)**5/2,OVERSHOOT:t=>{const c=1.70158;return 1+(c+1)*(t-1)**3+c*(t-1)**2},ELASTIC:t=>t===0||t===1?t:2**(-10*t)*Math.sin((t*10-.75)*2*Math.PI/3)+1,
  BOUNCE:t=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375},HOLD:t=>0};
const KEYS=['x','y','scale','rot','opacity'];
/** Значения трансформа слоя в момент t (с учётом ключевых кадров). */
function valAt(o,t){const v=valKf(o,t);const tr=o.track;if(tr?.pts?.length&&tr.on!==false){const p=trackAt(tr.pts,t-o.start),r=trackAt(tr.pts,tr.ref);v.x+=p.x-r.x;v.y+=p.y-r.y;if(tr.size)v.scale*=Math.sqrt(p.w*p.h/(r.w*r.h))}return v}
function valKf(o,t){const base={x:o.tf.x,y:o.tf.y,scale:o.tf.scale,rot:o.tf.rot,opacity:o.opacity};const k=o.kf;if(!k||!k.length)return base;
  const r=t-o.start;if(r<=k[0].t)return{...base,...pickV(k[0])};const last=k[k.length-1];if(r>=last.t)return{...base,...pickV(last)};
  let i=0;while(k[i+1].t<r)i++;const a=k[i],b=k[i+1],p=(KEASE[a.ease]||KEASE.SMOOTH)((r-a.t)/(b.t-a.t));const v={};for(const n of KEYS)v[n]=a[n]+(b[n]-a[n])*p;return v}
const pickV=k=>({x:k.x,y:k.y,scale:k.scale,rot:k.rot,opacity:k.opacity});
const kfAt=(o,t)=>o.kf?.find(k=>Math.abs(k.t-(t-o.start))<1/60);
/** Записать изменение трансформа: при наличии ключевых кадров — в кадр под курсором. */
/* Text Motion: масштаб и поворот рамки пишем прямо в настройки «Размер» и «Поворот», чтобы ползунки всегда показывали то, что на экране */
const TXG0=new WeakMap();   // значения в начале жеста
function txmGizmo(o,patch){const g=o.kind==='txm'&&TXG0.get(o);if(!g)return patch;patch={...patch};const R=TXK.RANGES;
  if('scale' in patch){const vis=g.size*g.scale/100*(patch.scale/g.scale),sz=Math.max(R.size[0],Math.min(R.size[1],vis));o.txm.size=Math.round(sz*10)/10;patch.scale=100*vis/o.txm.size;if(Math.abs(patch.scale-100)<.5)patch.scale=100}
  if('rot' in patch){let r=g.rotation+(patch.rot-g.rot);r=((r+180)%360+360)%360-180;o.txm.rotation=Math.round(r*10)/10;patch.rot=g.rot}
  return patch}
function setTf(o,patch){patch=txmGizmo(o,patch);if(o.track?.pts?.length&&o.track.on!==false&&('x' in patch||'y' in patch||'scale' in patch)){const p=trackAt(o.track.pts,T-o.start),r=trackAt(o.track.pts,o.track.ref);patch={...patch};if('x' in patch)patch.x-=p.x-r.x;if('y' in patch)patch.y-=p.y-r.y;if('scale' in patch&&o.track.size)patch.scale/=Math.sqrt(p.w*p.h/(r.w*r.h))}
  if(o.kf&&o.kf.length){let k=kfAt(o,T);if(!k){k={t:Math.max(0,T-o.start),ease:'SMOOTH',...valAt(o,T)};o.kf.push(k);o.kf.sort((a,b)=>a.t-b.t)}Object.assign(k,patch)}
  else{for(const n in patch){if(n==='opacity')o.opacity=patch[n];else o.tf[n]=patch[n]}}}

/* ================= Прилипание (порт TimelineSnapper) ================= */
const snap={lock:null,edge:null,ind:null,reset(){this.lock=this.edge=this.ind=null},
  commit(t,e){if(t!=null&&(t!==this.lock||e!==this.edge))navigator.vibrate?.(8);this.lock=t;this.edge=e;this.ind=t},
  point(pos,min,max,targets,th){
    let tgt=null;if(this.lock!=null&&targets.includes(this.lock)&&Math.abs(pos-this.lock)<th*1.75)tgt=this.lock;
    if(tgt==null){let b=th;for(const t of targets){const d=Math.abs(t-pos);if(d<b){b=d;tgt=t}}}
    if(tgt!=null)pos=tgt;
    if(pos<min||pos>max){pos=Math.min(Math.max(pos,min),max);tgt=null}
    this.commit(tgt,tgt==null?null:'s');return pos},
  move(start,dur,th,targets){
    const c=[];for(const t of targets){c.push({e:'s',t,st:t},{e:'e',t,st:t-dur})}
    const dist=o=>Math.abs(o.t-(o.e==='s'?start:start+dur));
    let ch=null;if(this.lock!=null)ch=c.find(o=>o.e===this.edge&&o.t===this.lock&&dist(o)<th*1.75)||null;
    if(!ch){let b=th;for(const o of c){const d=dist(o);if(d<b){b=d;ch=o}}}
    this.commit(ch?ch.t:null,ch?ch.e:null);return ch?ch.st:start}};
function snapTargets(exceptId){const r=[T,0];for(const o of seq())r.push(o.start,o.end);for(const o of S.ov)if(o.id!==exceptId)r.push(o.start,o.start+ovDur(o));for(const a of S.audios)if(a.id!==exceptId)r.push(a.start,a.start+audDur(a));for(const m of S.markers)r.push(m.t);return r}

/* ================= Звук: WebAudio (громкость работает и на iPhone) ================= */
let actx=null,master=null;
function ensureAudio(){if(!actx){try{actx=new (window.AudioContext||window.webkitAudioContext)();master=actx.createGain();master.connect(actx.destination);for(const id in media)route(media[id])}catch(e){}}actx?.resume?.();}
function route(m){if(!actx||!m.el||m.kind==='image')return;for(const el of [m.el,m.orig,m.pel])if(el)routeEl(m,el)}
/** Каждый элемент (исходник и прокси) идёт в один и тот же узел громкости слоя. */
/* iPhone/iPad: видео, пропущенное через Web Audio, в Safari играет рывками и уходит от звука (известная особенность WebKit).
   Поэтому там видео-элементы звучат напрямую; громкость 0 = muted, остальное — как есть (iOS не даёт менять el.volume). */
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function routeEl(m,el){if(!actx||el._src)return;if(IOS&&el.tagName==='VIDEO')return;try{if(!m.gain){m.gain=actx.createGain();m.gain.connect(master)}el._src=actx.createMediaElementSource(el);el._src.connect(m.gain)}catch(e){}}
addEventListener('pointerdown',ensureAudio,{once:true,capture:true});

/* ================= Загрузка файлов ================= */
const hid=$('hid');
function makeEl(kind,url){const el=document.createElement(kind);el.preload='auto';el.playsInline=true;el.setAttribute('playsinline','');el.src=url;hid.appendChild(el);watchFrames(el);return el}
/** Новый кадр видео — помечаем: текстура грузится в GPU только когда кадр реально сменился (а не каждый rAF). */
function watchFrames(el){if(!('requestVideoFrameCallback' in el))return;const cb=(now,md)=>{el._mt=md.mediaTime;el._mtAt=performance.now();el._fresh=true;el.requestVideoFrameCallback(cb)};el.requestVideoFrameCallback(cb)}
/** Звук есть, а картинки нет: браузер не умеет этот видеокодек (обычно HEVC/H.265 с iPhone в Chrome/Edge на Windows). */
function noPicture(m){if(typeof picCheck==='function')picCheck(m)}
function loadFile(f){return new Promise(res=>{
  const id=nid('m'),url=URL.createObjectURL(f),name=f.name.replace(/\.[^.]+$/,'');
  if(f.type.startsWith('image/')){const im=new Image();im.onload=()=>{media[id]={kind:'image',el:im,url,dur:Infinity,thumb:url,name,file:f,w:im.naturalWidth,h:im.naturalHeight};res(id)};im.onerror=()=>res(null);im.src=url;return}
  const isA=f.type.startsWith('audio/'),el=makeEl(isA?'audio':'video',url);
  const m={kind:isA?'audio':'video',el,url,dur:0,thumb:null,name,file:f};
  el.onloadedmetadata=()=>{m.dur=el.duration;m.w=el.videoWidth;m.h=el.videoHeight;media[id]=m;route(m);res(id);if(!isA){makeThumb(m);noPicture(m)}};
  el.onerror=()=>{toast('Не удалось открыть '+f.name);res(null)};el.load();
})}
/** Копия видео для второго слоя: свой элемент, чтобы два слоя могли играть одновременно. */
function cloneMedia(id){const m=media[id];if(!m||m.kind==='image')return id;const nidm=nid('m'),el=makeEl(m.kind==='audio'?'audio':'video',m.url);
  media[nidm]={...m,el,gain:null,base:m.base||id};route(media[nidm]);return nidm}
/* Миниатюра клипа. iPhone после перемотки ещё не декодировал кадр — ждём реальный кадр (rVFC) и повторяем, пока миниатюра не перестанет быть чёрной. */
function makeThumb(m,tries=0){const el=document.createElement('video');el.muted=true;el.playsInline=true;el.setAttribute('playsinline','');el.preload='auto';el.src=m.url;
  const shot=()=>{try{const c=document.createElement('canvas');c.width=96;c.height=Math.round(96*el.videoHeight/el.videoWidth)||54;const g=c.getContext('2d');g.drawImage(el,0,0,c.width,c.height);
      if(typeof frameIsBlack==='function'&&frameIsBlack(el)&&tries<3){el.removeAttribute('src');el.load();setTimeout(()=>makeThumb(m,tries+1),400);return}
      m.thumb=c.toDataURL('image/jpeg',.7);renderTL()}catch(e){}el.pause();el.removeAttribute('src');el.load()};
  const go=()=>{if('requestVideoFrameCallback' in el){let done=false;el.requestVideoFrameCallback(()=>{done=true;shot()});el.play().then(()=>setTimeout(()=>el.pause(),60)).catch(()=>{});setTimeout(()=>{if(!done)shot()},1200)}else setTimeout(shot,150)};
  el.addEventListener('loadeddata',()=>{el.addEventListener('seeked',go,{once:true});el.currentTime=Math.min(.1+tries*.4,(el.duration||1)/2)},{once:true});hid.appendChild(el);setTimeout(()=>el.remove(),8000)}
async function peaks(m,file){try{ensureAudio();const buf=await (actx||new AudioContext()).decodeAudioData(await file.arrayBuffer());m.buf=buf;const ch=buf.getChannelData(0),n=600,step=Math.floor(ch.length/n),p=[];for(let i=0;i<n;i++){let mx=0;for(let j=i*step;j<(i+1)*step;j+=16)mx=Math.max(mx,Math.abs(ch[j]));p.push(mx)}m.peaks=p;renderTL()}catch(e){}}
async function pickFiles(input){const fs=[...input.files];input.value='';if(!fs.length)return[];toast('Загружаю…');const ids=[];for(const f of fs){const id=await loadFile(f);if(id)ids.push(id)}return ids}
$('fMedia').onchange=async e=>{const ids=await pickFiles(e.target);if(!ids.length)return;
  commit(()=>{const at=appendEnd?S.clips.length:insertIndex();appendEnd=false;const cs=ids.map(id=>newClip(id));S.clips.splice(at,0,...cs);sel={type:'v',id:cs[0].id}});toast('Добавлено: '+ids.length)};
$('fOverlay').onchange=async e=>{const ids=await pickFiles(e.target);if(!ids.length)return;
  commit(()=>{let first=null;for(const id of ids){const o=newMediaOverlay(id,T);S.ov.push(o);first=first||o}sel={type:'o',id:first.id}})};
$('fAudio').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const id=await loadFile(f);if(!id)return;const m=media[id];m.kind='audio';peaks(m,f);
  commit(()=>{const a={id:nid('a'),src:id,start:T,in:0,out:total()-T>1?Math.min(m.dur,total()-T):m.dur,row:0,vol:1,fadeIn:0,fadeOut:0};a.row=freeRow(S.audios,a.start,a.start+audDur(a));S.audios.push(a);sel={type:'a',id:a.id}})};
$('fReplace').onchange=async e=>{const f=e.target.files[0];e.target.value='';const s=find(sel),k=sel?.type;if(!f||!s||isGen(s))return;toast('Загружаю…');const id=await loadFile(f);if(!id)return;const m=media[id];
  if(k==='a'){m.kind='audio';peaks(m,f)}
  commit(()=>{const d=s.out-s.in;s.src=id;s.crop=null;if(m.kind==='image'){s.in=0;s.out=d>0&&d<1e5?d:3}else{s.in=0;s.out=Math.min(m.dur,d>0?d:m.dur)}
    if(k==='o')s.kind=m.kind==='image'?'image':'video';if(m.kind==='image'){s.curve=null;s.preset=null;s.hold=0}});toast(L_('replace'))};
function newClip(id){const m=media[id];return{id:nid('c'),src:id,in:0,out:m.kind==='image'?3:m.dur,speed:1,vol:1,fit:'contain',fadeIn:0,fadeOut:0,flipH:false,flipV:false}}
function newMediaOverlay(id,at){const m=media[id],img=m.kind==='image';
  const o={id:nid('o'),kind:img?'image':'video',src:id,start:at,in:0,out:img?3:m.dur,speed:1,vol:1,row:0,tf:{x:.5,y:.5,scale:.6,rot:0},opacity:1,blend:'NORMAL',flipH:false,flipV:false,kf:[]};
  o.row=freeRow(S.ov,o.start,o.start+ovDur(o));return o}
function insertIndex(){const q=seq();const i=q.findIndex(o=>T<o.end);if(i<0)return S.clips.length;return T-q[i].start<(q[i].end-q[i].start)/2?i:i+1}
function freeRow(L,s,e,except){for(let r=0;;r++)if(!L.some(x=>x.id!==except&&x.row===r&&x.start<e&&s<x.start+(x.kind?ovDur(x):audDur(x))))return r}
$('addFirst').onclick=()=>$('fMedia').click();

/* ================= Воспроизведение ================= */
/* --- Воспроизведение. Главное видео — «ведущие часы»: время берём из самого <video>, а не из таймера.
   Остальные видео и звук подстраиваются под него мягко (скоростью ±10%), перематываются только при большом расхождении. --- */
let mclk=null;   // {m,c,start} — активный главный клип с обычной скоростью
/* Часы воспроизведения как у плеера APK (ExoPlayer: часы стоят, пока декодер не отдал первый кадр — STATE_READY).
   1) gate: после «плей» время не идёт, пока главное видео реально не поехало — нет рывка назад на старте.
   2) время видео берём из requestVideoFrameCallback (точное mediaTime кадра), а не из грубого currentTime;
      расхождение гасим плавно (~8% за кадр), часы никогда не идут назад. */
let gate=0,lastT=0,gateMt=null;
function vidClock(el,now){if(el._mt!=null&&now-el._mtAt<250)return el._mt+(now-el._mtAt)/1000*el.playbackRate;return el.currentTime}
function curT(){if(forcedT!=null)return forcedT;if(!playing)return T;
  const now=performance.now();
  if(gate){const el=mclk?.m.el;
    const fresh=el&&el._mt!=null&&now-el._mtAt<150,moving=el&&!el.paused&&!el.seeking&&el.readyState>=3&&(fresh?(gateMt==null||el._mt>gateMt+.001):el.currentTime>gateMt+.001);
    if(moving||now>gate){if(moving){playT0=Math.max(mclk.start,mclk.start+(vidClock(el,now)-mclk.c.in)*F(mclk.c))}playN0=now;gate=0;lastT=playT0}
    else return playT0}
  let clock=playT0+(now-playN0)/1000;
  if(mclk){const el=mclk.m.el;if(!el.paused&&!el.seeking&&el.readyState>=3){const t=mclk.start+(vidClock(el,now)-mclk.c.in)*F(mclk.c),err=t-clock;
    if(t>=mclk.start&&Math.abs(err)<.6){playT0+=err*(Math.abs(err)>.05?.25:.08);clock=playT0+(now-playN0)/1000}}}
  clock=Math.max(clock,lastT);lastT=clock;return clock}
function play(){if(!S.clips.length&&!S.ov.length)return;ensureAudio();if(T>=total()-.05)T=0;playing=true;playT0=T;lastT=T;playN0=performance.now();gate=playN0+700;$('play').innerHTML=ic('pause');sync();if(!mclk)gate=0;else{const el=mclk.m.el;gateMt=el._mt!=null&&!el.seeking&&Math.abs(el._mt-el.currentTime)<.05?el._mt:el.currentTime}}
function pause(){playing=false;T=curT();mclk=null;gate=0;if(PX.dirty)setTimeout(pxApply,0);for(const id in media){const el=media[id].el;if(el&&el.pause)el.pause()}$('play').innerHTML=ic('play');sync()}
$('play').onclick=()=>playing?pause():play();
function fade(t,s,d,fi,fo){let g=1;if(fi>0)g=Math.min(g,(t-s)/fi);if(fo>0)g=Math.min(g,(s+d-t)/fo);return Math.max(0,Math.min(1,g))}
function setGain(m,v){if(IOS&&m.el?.tagName==='VIDEO'&&!m.el._src){const mu=v<.01;if(m.el.muted!==mu)m.el.muted=mu;return}if(m.gain){if(Math.abs(m.gain.gain.value-v)>.005)m.gain.gain.value=v}else{const x=Math.min(1,v);if(Math.abs(m.el.volume-x)>.005)m.el.volume=x}}
function drive(m,want,rate,vol,active,role){const el=m?.el;if(!el||m.kind==='image')return;
  if(!active){if(!el.paused)el.pause();return}
  // стоп-кадр, реверс и >16× — покадровая перемотка без звука
  const scrub=!playing||rate<.07||rate>16;
  setGain(m,!playing?vol:(scrub||rate>4?0:vol));
  if(scrub){if(!el.paused)el.pause();if(Math.abs(el.currentTime-want)>.02&&!el.seeking)el.currentTime=want;return}
  const base=Math.round(rate*100)/100;
  if(role==='mclk'){if(Math.abs(el.playbackRate-base)>.01)el.playbackRate=base;
    if(el.paused){if(Math.abs(el.currentTime-want)>.08&&!el.seeking)el.currentTime=want;el.play().catch(()=>{})}
    else if(Math.abs(el.currentTime-want)>.8&&!el.seeking)el.currentTime=want;   // только если сильно ушло (перемотка пользователем)
    return}
  const diff=el.currentTime-want;
  if(el.paused){if(Math.abs(diff)>.08&&!el.seeking)el.currentTime=want;el.playbackRate=base;el.play().catch(()=>{});return}
  if(Math.abs(diff)>.7){if(!el.seeking)el.currentTime=want;return}
  const r=Math.abs(diff)<.04?base:Math.max(.0625,base*(1-Math.max(-.1,Math.min(.1,diff*.6))));if(Math.abs(el.playbackRate-r)>.015)el.playbackRate=r}
function sync(){const t=curT(),used=new Set(),q=seq();
  const a=q.find(o=>t>=o.start&&t<o.end);mclk=null;
  if(a){const c=a.c,r=t-a.start,m=media[c.src];used.add(c.src);const simple=m?.kind==='video'&&!c.hold&&!c.curve&&(!c.preset||c.preset==='DIRECT');
    if(simple&&playing)mclk={m,c,start:a.start};
    drive(m,srcAt(c,r),c.hold?0:rateAt(c,r),(S.muteMain?0:c.vol)*fade(t,a.start,a.end-a.start,c.fadeIn,c.fadeOut),true,simple?'mclk':'slave');
    // заранее ставим следующий клип на первый кадр, чтобы на стыке не было паузы
    const nx=q[q.indexOf(a)+1];if(playing&&nx&&nx.start-t<.8){const nm=media[nx.c.src];if(nm?.kind==='video'&&nm!==m&&nm.el.paused&&!nm.el.seeking){const w=srcAt(nx.c,0);if(Math.abs(nm.el.currentTime-w)>.05)nm.el.currentTime=w}used.add(nx.c.src)}}
  for(const o of S.ov){if(o.kind!=='video')continue;const d=ovDur(o),r=t-o.start;if(r>=0&&r<d){used.add(o.src);drive(media[o.src],srcAt(o,r),rateAt(o,r),o.vol,true,'slave')}}
  for(const au of S.audios){const d=audDur(au);if(t>=au.start&&t<au.start+d){used.add(au.src);drive(media[au.src],au.in+(t-au.start)*(au.speed||1),au.speed||1,au.vol*fade(t,au.start,d,au.fadeIn,au.fadeOut),true,'slave')}}
  for(const id in media)if(!used.has(id))drive(media[id],0,1,0,false)}

/* ================= Отрисовка кадра ================= */
// Режимы наложения из APK → режимы canvas (LINEAR_BURN в canvas нет — ближайший «умножение»)
const BLEND={NORMAL:'source-over',DARKEN:'darken',MULTIPLY:'multiply',LINEAR_BURN:'multiply',COLOR_BURN:'color-burn',LIGHTEN:'lighten',SCREEN:'screen',LINEAR_DODGE:'lighter',COLOR_DODGE:'color-dodge',
  OVERLAY:'overlay',SOFT_LIGHT:'soft-light',HARD_LIGHT:'hard-light',DIFFERENCE:'difference',EXCLUSION:'exclusion',HUE:'hue',SATURATION:'saturation',COLOR:'color',LUMINOSITY:'luminosity'};
const BLEND_STR={LINEAR_BURN:'blend_mode_plus_darker',LINEAR_DODGE:'blend_mode_plus_lighter'};
const blendName=b=>L_(BLEND_STR[b]||'blend_mode_'+b.toLowerCase());
let boxes=[],previewChecker=false,checkerPat=null;
function mkChecker(){const c=document.createElement('canvas');c.width=c.height=40;const g=c.getContext('2d');g.fillStyle='#2a2a2d';g.fillRect(0,0,40,40);g.fillStyle='#3a3a3d';g.fillRect(0,0,20,20);g.fillRect(20,20,20,20);return ctx.createPattern(c,'repeat')}   // рамки слоёв на кадре: {id,cx,cy,w,h,rot}
function srcSize(m,cr){if(!m)return[0,0];const [w,h]=m.kind==='image'?[m.el.naturalWidth,m.el.naturalHeight]:m.w&&m.el.videoWidth?[m.w,m.h]:[m.el.videoWidth,m.el.videoHeight];return cr?[w*(1-cr.l-cr.r),h*(1-cr.t-cr.b)]:[w,h]}
function drawSrc(m,cr,x,y,w,h,g=ctx){if(!cr){g.drawImage(m.el,x,y,w,h);return}const [sw,sh]=srcSize(m);g.drawImage(m.el,cr.l*sw,cr.t*sh,sw*(1-cr.l-cr.r),sh*(1-cr.t-cr.b),x,y,w,h)}
const ready=m=>m&&(m.kind==='image'||m.el.readyState>=2);
/** Главный клип в момент t на холсте g (W×H). stab=false — без стабилизации (для анализа движения). */
function drawMainTo(g,W,H,t,stab=true){const a=seq().find(o=>t>=o.start&&t<o.end);if(!a)return null;const c=a.c,m=media[c.src],[sw,sh]=srcSize(m,c.crop);
  if(!sw||!sh||!ready(m))return a;const k=c.fit==='cover'?Math.max(W/sw,H/sh):Math.min(W/sw,H/sh),dw=sw*k,dh=sh*k;
  g.save();g.globalAlpha=fade(t,a.start,a.end-a.start,c.fadeIn,c.fadeOut);g.translate(W/2,H/2);
  if(stab&&c.stab?.pts?.length){const s=stabAt(c,t-a.start);g.scale(s.z,s.z);g.translate(s.dx*W,s.dy*H)}
  g.scale(c.flipH?-1:1,c.flipV?-1:1);drawSrc(m,c.crop,-dw/2,-dh/2,dw,dh,g);g.restore();return a}
function draw(){const t0=curT(),tot=total(),t=!exporting&&tot>0&&t0>=tot-1e-4?Math.max(0,tot-1/60):t0,W=cv.width,H=cv.height;  // в самом конце показываем последний кадр, а не чёрный экран
if(S.clips.length&&S.ratio==='orig'&&!exporting){const [w,h]=previewDims();if(w!==cv.width||h!==cv.height)setRatio()}
  if(GL.on){GL.begin(cv.width,cv.height);{const bg=previewBg(cv.width,cv.height);if(bg){if(!bgCache.t)bgCache.t=GL.canvasTex(bg);GL.layer({tex:bgCache.t,M:[1,0,0,1,0,0],x:0,y:0,w:cv.width,h:cv.height,uv:[0,0,1,1],a:1})}}drawMainGL(t);boxes=[];for(const o of [...S.ov].sort((p,q)=>q.row-p.row)){if(t<o.start||t>=o.start+ovDur(o))continue;if(o.kind==='text')drawText(o,t);else if(o.kind==='shape')drawShape(o,t);else if(o.kind==='txm')drawTXM(o,t);else drawMedia(o,t)}GL.end();ctx.clearRect(0,0,cv.width,cv.height)}
  else{ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);{const bg=previewBg(W,H);if(bg)ctx.drawImage(bg,0,0)}
    drawMainTo(ctx,W,H,t);boxes=[];
    for(const o of [...S.ov].sort((p,q)=>q.row-p.row)){if(t<o.start||t>=o.start+ovDur(o))continue;if(o.kind==='text')drawText(o,t);else if(o.kind==='shape')drawShape(o,t);else if(o.kind==='txm')drawTXM(o,t);else drawMedia(o,t)}}
  if(sel?.type==='o'&&!playing&&!exporting&&!trackUI){const o=find(sel),b=boxes.find(b=>b.id===sel.id);if(o?.track?.pts?.length)drawPath(o);if(b)drawGizmo(b,o)}
  if(trackUI)drawTrackBox()}
function drawMedia(o,t){const m=media[o.src];let [sw,sh]=srcSize(m,o.crop);if(!sw&&m?.w){const cr=o.crop;sw=m.w*(cr?1-cr.l-cr.r:1);sh=m.h*(cr?1-cr.t-cr.b:1)}if(!sw)return;const W=cv.width,H=cv.height,v=valAt(o,t);
  const w=v.scale*W,h=w*sh/sw,cx=v.x*W,cy=v.y*H;
  // рамку запоминаем даже пока кадр грузится — чтобы слой можно было взять пальцем
  if(!ready(m)||!m.el.videoWidth&&m.kind!=='image'){boxes.push({id:o.id,cx,cy,w,h,rot:v.rot});return}
  if(GL.on){let M=mRot(mTr([1,0,0,1,0,0],cx,cy),v.rot*Math.PI/180);M=mScale(M,o.flipH?-1:1,o.flipV?-1:1);GL.layer({tex:GL.mediaTex(m),M,x:-w/2,y:-h/2,w,h,uv:cropUV(o.crop),a:Math.max(0,Math.min(1,v.opacity)),mode:BMODE[o.blend]||0});boxes.push({id:o.id,cx,cy,w,h,rot:v.rot});return}
  ctx.save();ctx.globalCompositeOperation=BLEND[o.blend]||'source-over';ctx.globalAlpha=Math.max(0,Math.min(1,v.opacity));
  ctx.translate(cx,cy);ctx.rotate(v.rot*Math.PI/180);ctx.scale(o.flipH?-1:1,o.flipV?-1:1);drawSrc(m,o.crop,-w/2,-h/2,w,h);ctx.restore();
  boxes.push({id:o.id,cx,cy,w,h,rot:v.rot})}
function drawGizmo(b,o){ctx.save();ctx.translate(b.cx,b.cy);ctx.rotate(b.rot*Math.PI/180);const lw=Math.max(2,cv.width/360);
  ctx.strokeStyle='#fff';ctx.lineWidth=lw;ctx.setLineDash([lw*4,lw*3]);ctx.strokeRect(-b.w/2,-b.h/2,b.w,b.h);ctx.setLineDash([]);
  const r=lw*9;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(b.w/2,b.h/2,r,0,7);ctx.fill();ctx.strokeStyle='#111';ctx.lineWidth=lw;ctx.beginPath();ctx.arc(b.w/2,b.h/2,r*.5,-.3,4.2);ctx.stroke();
  if(o?.kf?.length&&kfAt(o,T)){ctx.fillStyle='#ffcc00';ctx.save();ctx.translate(-b.w/2,-b.h/2);ctx.rotate(Math.PI/4);ctx.fillRect(-r*.6,-r*.6,r*1.2,r*1.2);ctx.restore()}
  ctx.restore()}
