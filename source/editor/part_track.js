/* ================= Отслеживание движения и стабилизация (нейросеть NanoTrack из APK) =================
   Модель и её файлы — из приложения; алгоритм шага трекера — по открытой реализации NanoTrack (OpenCV). */
let ortP=null;
function loadTracker(){if(ortP)return ortP;ortP=new Promise((res,rej)=>{const s=document.createElement('script');s.src='ort.wasm.min.js';
  s.onload=async()=>{try{ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths={mjs:new URL('ort-wasm-glue.js',location.href).href,wasm:new URL('ort-wasm-simd-threaded.wasm',location.href).href};
    const o={executionProviders:['wasm']},j=await (await fetch('nanotrack-models.json')).json(),bin=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    const [b,h]=await Promise.all([ort.InferenceSession.create(bin(j.backbone),o),ort.InferenceSession.create(bin(j.head),o)]);res({b,h})}catch(e){ortP=null;rej(e)}};
  s.onerror=e=>{ortP=null;rej(e)};document.head.appendChild(s)});return ortP}
const NT={EX:127,IN:255,ST:16,SS:16,WI:.455,LR:.37,CA:.5,PK:.055};
const ntWin=(()=>{const n=NT.SS,h=[...Array(n)].map((_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1))),w=new Float32Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++)w[y*n+x]=h[y]*h[x];return w})();
function ntCrop(img,cx,cy,out,orig){const {data,width:W,height:H}=img,n=out*out,t=new Float32Array(3*n);let ar=0,ag=0,ab=0;const N=W*H;for(let i=0;i<N*4;i+=64){ar+=data[i];ag+=data[i+1];ab+=data[i+2]}const cnt=Math.ceil(N/16);ar/=cnt;ag/=cnt;ab/=cnt;
  for(let y=0;y<out;y++){const sy=Math.floor(cy-orig/2+(y+.5)*orig/out);for(let x=0;x<out;x++){const sx=Math.floor(cx-orig/2+(x+.5)*orig/out),o=y*out+x;
    if(sx<0||sy<0||sx>=W||sy>=H){t[o]=ar;t[n+o]=ag;t[2*n+o]=ab}else{const i=(sy*W+sx)*4;t[o]=data[i];t[n+o]=data[i+1];t[2*n+o]=data[i+2]}}}
  return new ort.Tensor('float32',t,[1,3,out,out])}
class NanoTrack{constructor(s){this.s=s}
  async init(img,b){this.c=[b.x+b.w/2,b.y+b.h/2];this.sz=[b.w,b.h];const [w,h]=this.sz,wz=w+NT.CA*(w+h),hz=h+NT.CA*(w+h),s=Math.sqrt(wz*hz);
    this.zf=(await this.s.b.run({input:ntCrop(img,this.c[0],this.c[1],NT.EX,Math.round(s))})).output}
  async update(img){const [w,h]=this.sz,wz=w+NT.CA*(w+h),hz=h+NT.CA*(w+h),sz=Math.sqrt(wz*hz),scale=NT.EX/sz,sx=sz*NT.IN/NT.EX;
    const xf=(await this.s.b.run({input:ntCrop(img,this.c[0],this.c[1],NT.IN,Math.round(sx))})).output;
    const r=await this.s.h.run({input1:this.zf,input2:xf}),cls=r.output1.data,box=r.output2.data,n=NT.SS*NT.SS;
    const szf=(a,b)=>{const p=(a+b)*.5;return Math.sqrt((a+p)*(b+p))},ch=x=>Math.max(x,1/x),base=szf(w*scale,h*scale);
    let best=-1,bi=0,bx=0,by=0,bw=0,bh=0,bs=0,bp=0;
    for(let i=0;i<n;i++){const gx=((i%NT.SS)-NT.SS/2)*NT.ST,gy=(Math.floor(i/NT.SS)-NT.SS/2)*NT.ST;const a=cls[i],b=cls[n+i],m=Math.max(a,b),sc=Math.exp(b-m)/(Math.exp(a-m)+Math.exp(b-m));
      const x1=gx-box[i],y1=gy-box[n+i],x2=gx+box[2*n+i],y2=gy+box[3*n+i],pw=x2-x1,ph=y2-y1;const pen=Math.exp(-(ch((w/h)/(pw/ph))*ch(szf(pw,ph)/base)-1)*NT.PK);
      const ps=pen*sc*(1-NT.WI)+ntWin[i]*NT.WI;if(ps>best){best=ps;bi=i;bx=(x1+x2)/2;by=(y1+y2)/2;bw=pw;bh=ph;bs=sc;bp=pen}}
    const lr=bp*bs*NT.LR,W=img.width,H=img.height;this.c=[Math.min(Math.max(this.c[0]+bx/scale,0),W),Math.min(Math.max(this.c[1]+by/scale,0),H)];
    this.sz=[Math.max(8,Math.min(W,w*(1-lr)+bw/scale*lr)),Math.max(8,Math.min(H,h*(1-lr)+bh/scale*lr))];return{cx:this.c[0],cy:this.c[1],w:this.sz[0],h:this.sz[1],s:bs}}}
function trackAt(pts,r){if(r<=pts[0].t)return pts[0];const l=pts[pts.length-1];if(r>=l.t)return l;let lo=0,hi=pts.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m].t<=r)lo=m;else hi=m}
  const a=pts[lo],b=pts[hi],p=(r-a.t)/(b.t-a.t);return{t:r,x:a.x+(b.x-a.x)*p,y:a.y+(b.y-a.y)*p,w:a.w+(b.w-a.w)*p,h:a.h+(b.h-a.h)*p}}
/* --- рамка выбора объекта на кадре --- */
let trackUI=null;   // {target:'o'|'v', id, box:{x,y,w,h} в долях кадра}
function drawTrackBox(){const b=trackUI.box,W=cv.width,H=cv.height,lw=Math.max(2,W/300);ctx.save();ctx.fillStyle='#0008';ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(b.x*W,b.y*H,b.w*W,b.h*H);ctx.fill('evenodd');
  ctx.strokeStyle='#35e07a';ctx.lineWidth=lw;ctx.strokeRect(b.x*W,b.y*H,b.w*W,b.h*H);ctx.fillStyle='#35e07a';const r=lw*7;ctx.beginPath();ctx.arc((b.x+b.w)*W,(b.y+b.h)*H,r,0,7);ctx.fill();
  ctx.beginPath();ctx.moveTo((b.x+b.w/2)*W-r,(b.y+b.h/2)*H);ctx.lineTo((b.x+b.w/2)*W+r,(b.y+b.h/2)*H);ctx.moveTo((b.x+b.w/2)*W,(b.y+b.h/2)*H-r);ctx.lineTo((b.x+b.w/2)*W,(b.y+b.h/2)*H+r);ctx.stroke();ctx.restore()}
function drawPath(o){const d=ovDur(o),W=cv.width,H=cv.height,v0=valKf(o,T),r0=trackAt(o.track.pts,o.track.ref);ctx.save();ctx.strokeStyle='#35e07aaa';ctx.lineWidth=Math.max(2,W/400);ctx.beginPath();
  o.track.pts.forEach((p,i)=>{const x=(v0.x+p.x-r0.x)*W,y=(v0.y+p.y-r0.y)*H;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();ctx.restore()}
let tbDrag=null;
cv.addEventListener('pointerdown',e=>{if(!trackUI)return;e.stopImmediatePropagation();cv.setPointerCapture(e.pointerId);const p=toCanvas(e),b=trackUI.box,W=cv.width,H=cv.height;
  const corner=Math.hypot(p.x-(b.x+b.w)*W,p.y-(b.y+b.h)*H)<W/14;tbDrag={p0:p,b0:{...b},corner}},true);
cv.addEventListener('pointermove',e=>{if(!trackUI||!tbDrag)return;e.stopImmediatePropagation();const p=toCanvas(e),W=cv.width,H=cv.height,b=trackUI.box,d=tbDrag;
  if(d.corner){b.w=Math.min(1-b.x,Math.max(.03,d.b0.w+(p.x-d.p0.x)/W));b.h=Math.min(1-b.y,Math.max(.03,d.b0.h+(p.y-d.p0.y)/H))}
  else{b.x=Math.min(1-b.w,Math.max(0,d.b0.x+(p.x-d.p0.x)/W));b.y=Math.min(1-b.h,Math.max(0,d.b0.y+(p.y-d.p0.y)/H))}},true);
cv.addEventListener('pointerup',e=>{if(!trackUI)return;e.stopImmediatePropagation();tbDrag=null},true);
/* --- общий анализ: идём по кадрам главного видео вперёд и назад от курсора --- */
const WORK=480;
async function analyze(range,from,box,onPt){const sess=await loadTracker(),[pw,ph]=RATIOS[S.ratio],k=WORK/Math.max(pw,ph),W=Math.round(pw*k),H=Math.round(ph*k);
  const oc=document.createElement('canvas');oc.width=W;oc.height=H;const g=oc.getContext('2d',{willReadFrequently:true});
  const frame=async t=>{const a=seq().find(o=>t>=o.start&&t<o.end);if(!a)return null;const m=media[a.c.src];if(m?.kind==='video')await seekEl(m.el,srcAt(a.c,t-a.start));g.fillStyle='#000';g.fillRect(0,0,W,H);drawMainTo(g,W,H,t,false);return g.getImageData(0,0,W,H)};
  const step=1/15,b0={x:box.x*W,y:box.y*H,w:box.w*W,h:box.h*H};let n=0,lost=false;
  for(const dir of [1,-1]){const tr=new NanoTrack(sess),img=await frame(from);if(!img)return{n,lost:true};await tr.init(img,b0);if(dir===1)onPt(from,{cx:b0.x+b0.w/2,cy:b0.y+b0.h/2,w:b0.w,h:b0.h,s:1},W,H);
    let low=0;for(let t=from+dir*step;dir>0?t<range[1]:t>=range[0];t+=dir*step){if(cancelTrack)return{n,lost,cancel:true};const im=await frame(t);if(!im)break;const r=await tr.update(im);
      if(r.s<.35){if(++low>8){lost=true;break}}else low=0;onPt(t,r,W,H);n++;
      if(n%5===0){$('op').textContent=L_('stabilizer_analyzing').replace('%1$d',n);$('prog').firstChild.style.width=Math.min(100,n*step/(range[1]-range[0])*100)+'%';await new Promise(r=>setTimeout(r,0))}}}
  return{n,lost}}
let cancelTrack=false;
function startTrackUI(target){const s=find(sel);if(!s)return;
  if(target==='o'){if(!seq().some(o=>T>=o.start&&T<o.end&&media[o.c.src]?.kind==='video'))return toast(L_('motion_tracking_locked_no_video'));if(T<s.start||T>=s.start+ovDur(s))return toast('Поставьте курсор на слой');
    const v=valAt(s,T),bw=.22,bh=.22*cv.width/cv.height;trackUI={target,id:s.id,box:{x:Math.min(1-bw,Math.max(0,v.x-bw/2)),y:Math.min(1-bh,Math.max(0,v.y-bh/2)),w:bw,h:bh}}}
  else{const o=seq().find(q=>q.c.id===s.id);if(media[s.src]?.kind!=='video')return toast('Стабилизация работает с видео');if(T<o.start||T>=o.end)seekTo(o.start+.01);trackUI={target,id:s.id,box:{x:.39,y:.39,w:.22,h:.22*cv.width/cv.height}}}
  if(playing)pause();trackSheet()}
function trackSheet(){const s=find({type:trackUI.target,id:trackUI.id});if(!s)return;const isO=trackUI.target==='o';
  if(isO){s.track=s.track||null;openSheet(`<h3>${L_('motion_tracking')}<button>${L_('done')}</button></h3>
    <p class="hint">${esc(L_('tracker_roi_transform_description'))} ${esc(L_('tracker_object_description'))}</p>
    <div class="row"><label>${esc(L_('tracker_follow_size'))}</label>${chips('tsz',[['0',L_('time_off')],['1',L_('time_on')]],s.track?.size?1:0)}</div>
    <button class="big" id="tGo">${ic('motion_tracking')}${esc(L_('stabilizer_analyze'))}</button>
    ${s.track?`<div class="chips"><button class="chip" id="tDel">${esc(L_('delete'))}: ${esc(L_('motion_tracking'))}</button></div>`:''}`)}
  else{s.stab=s.stab||{model:'STANDARD',framing:'CROP',amount:.8,pts:null};const st=s.stab;openSheet(`<h3>${L_('stabilizer')}<button>${L_('done')}</button></h3>
    <p class="hint">Выделите неподвижный объект в кадре — стабилизатор будет удерживать его на месте.</p>
    <div class="row"><label>${L_('stabilizer_mode')}</label>${chips('smo',[['SIMPLE',L_('stabilizer_model_simple')],['STANDARD',L_('stabilizer_model_standard')],['CINEMATIC',L_('stabilizer_model_cinematic')]],st.model)}</div>
    <div class="row"><label>${L_('stabilizer_framing')}</label>${chips('sfr',[['CROP',L_('stabilizer_framing_crop')],['AUTO_SCALE',L_('stabilizer_framing_auto_scale')],['EXTEND',L_('stabilizer_framing_extend')]],st.framing)}</div>
    ${slider('sam',L_('stabilizer_amount'),0,1,.05,st.amount,v=>Math.round(v*100)+'%')}
    <button class="big" id="tGo">${ic('stabilizer')}${esc(L_('stabilizer_analyze'))}</button>
    ${st.pts?`<p class="hint">${esc(L_('stabilizer_ready').replace('%1$d',st.pts.length).replace('%2$d',st.pts.filter(p=>p.s<.5).length))}</p><div class="chips"><button class="chip" id="tDel">${esc(L_('delete'))}: ${esc(L_('stabilization'))}</button></div>`:''}`);
    pick('smo',v=>{st.model=v;stabCache.delete(s.id)});pick('sfr',v=>{st.framing=v;stabCache.delete(s.id)});bindRange('sam',v=>{st.amount=v;stabCache.delete(s.id)},v=>Math.round(v*100)+'%')}
  if(isO)pick('tsz',v=>{if(s.track)s.track.size=v==='1';trackUI.size=v==='1'});
  const close=sh.querySelector('h3 button');close.onclick=()=>{trackUI=null;closeSheet()};
  if($('tDel'))$('tDel').onclick=()=>{if(isO)s.track=null;else{s.stab=null;stabCache.delete(s.id)}trackUI=null;closeSheet()};
  $('tGo').onclick=()=>runTrack(s,isO)}
async function runTrack(s,isO){const box={...trackUI.box};cancelTrack=false;sh.classList.remove('on');trackUI=null;
  showOvl(isO?L_('motion_tracking'):L_('stabilizer'),'Загружаю нейросеть трекера…');
  try{await loadTracker()}catch(e){console.warn(e);$('ovl').classList.remove('on');return toast(L_('tracker_failed'))}
  let range,from=T;if(isO)range=[Math.max(s.start,seq()[0]?.start??0),Math.min(s.start+ovDur(s),seq().reduce((m,o)=>o.end,0))];else{const o=seq().find(q=>q.c.id===s.id);range=[o.start,o.end];from=Math.min(Math.max(T,o.start),o.end-.01)}
  const pts=[];let res;
  try{res=await analyze(range,from,box,(t,r,W,H)=>pts.push({t:t-(isO?s.start:range[0]),x:r.cx/W,y:r.cy/H,w:r.w/W,h:r.h/H,s:r.s}))}catch(e){console.warn(e);res={n:0,lost:true}}
  $('ovl').classList.remove('on');if(res.cancel){changed();return}
  if(pts.length<3){toast(L_('tracker_failed_at_start'));changed();return}
  pts.sort((a,b)=>a.t-b.t);const before=snapState();
  if(isO){s.track={pts,ref:from-s.start,size:!!s.track?.size,on:true}}else{s.stab={...(s.stab||{model:'STANDARD',framing:'CROP',amount:.8}),pts};stabCache.delete(s.id)}
  undoS.push(before);redoS.length=0;if(res.lost)toast(L_('tracker_lost_subject'));else toast(isO?L_('motion_tracking')+' ✓':L_('stabilizer_summary').replace('%1$d',pts.length).replace('%2$d',pts.length).replace('%3$d',pts.filter(p=>p.s<.5).length));
  changed();seekTo(from);play()}
/* --- стабилизация: удерживаем выбранный объект, сглаживая путь камеры --- */
const stabCache=new Map();
function stabPlan(c){if(stabCache.has(c.id))return stabCache.get(c.id);const st=c.stab,P=st.pts,win={SIMPLE:1e9,STANDARD:.8,CINEMATIC:2.5}[st.model]||.8;
  const sm=P.map((p,i)=>{if(win>1e8)return{x:P[0].x,y:P[0].y};let sx=0,sy=0,n=0;for(const q of P)if(Math.abs(q.t-p.t)<=win){sx+=q.x;sy+=q.y;n++}return{x:sx/n,y:sy/n}});
  const off=P.map((p,i)=>({t:p.t,x:(sm[i].x-p.x)*st.amount,y:(sm[i].y-p.y)*st.amount,w:1,h:1}));
  const need=o=>1+2*Math.max(Math.abs(o.x),Math.abs(o.y));const zmax=Math.max(1,...off.map(need));
  const plan={off,z:st.framing==='CROP'?zmax:1,auto:st.framing==='AUTO_SCALE'};stabCache.set(c.id,plan);return plan}
function stabAt(c,r){const p=stabPlan(c),o=trackAt(p.off,r);return{dx:o.x,dy:o.y,z:p.auto?1+2*Math.max(Math.abs(o.x),Math.abs(o.y)):p.z}}
