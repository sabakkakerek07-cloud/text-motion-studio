
const sprites=new Map();
// текст рисуется один раз в маленькую картинку (с фоном, тенью, обводкой), потом только двигается — иначе тормозит
function textSprite(x,qs){const st=x.style,fam=fontFamily(x.font),bold=st.formats.includes('bold'),it=st.formats.includes('italic');
  const font=`${it?'italic ':''}${bold?700:400} ${qs}px "${fam}", system-ui, sans-serif`;
  const ok=document.fonts?.check?document.fonts.check(font):true;
  const key=[x.text,font,ok,JSON.stringify(st)].join('|');let sp=sprites.get(key);if(sp)return sp;
  const lines=x.text.split('\n'),lh=qs*st.layout.line,m=document.createElement('canvas').getContext('2d');m.font=font;if('letterSpacing' in m)m.letterSpacing=(st.layout.letter*qs/10)+'px';
  const ws=lines.map(l=>m.measureText(l).width),w=Math.max(...ws,1),h=lh*lines.length,pad=qs*.35;
  const ext=pad+(st.shadow.on?st.shadow.radius/100*qs+Math.max(Math.abs(st.shadow.dx),Math.abs(st.shadow.dy))/100*qs:0)+st.stroke.width/100*qs+qs*.2;
  const cw=Math.ceil(w+ext*2),ch=Math.ceil(h+ext*2),c=document.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d');
  g.font=font;if('letterSpacing' in g)g.letterSpacing=(st.layout.letter*qs/10)+'px';g.translate(cw/2,ch/2);
  const ax=st.layout.align==='left'?-w/2:st.layout.align==='right'?w/2:0;g.textAlign=st.layout.align;g.textBaseline='middle';
  if(st.bg.shape!=='none'){g.fillStyle=hex(st.bg.color,st.bg.alpha);const r=st.bg.radius/100*qs;const box=(bx,by,bw,bh)=>{g.beginPath();g.roundRect?g.roundRect(bx,by,bw,bh,r):g.rect(bx,by,bw,bh);g.fill()};
    if(st.bg.shape==='box')box(-w/2-pad,-h/2-pad*.6,w+pad*2,h+pad*1.2);
    else lines.forEach((l,i)=>{const lw=ws[i],y=-h/2+i*lh,lx=st.layout.align==='left'?-w/2:st.layout.align==='right'?w/2-lw:-lw/2;box(lx-pad*.6,y,lw+pad*1.2,lh+1)})}
  if(st.shadow.on){g.shadowColor=hex(st.shadow.color,.85);g.shadowBlur=st.shadow.radius/100*qs;g.shadowOffsetX=st.shadow.dx/100*qs;g.shadowOffsetY=st.shadow.dy/100*qs}
  lines.forEach((l,i)=>{const y=-h/2+lh/2+i*lh;
    if(st.stroke.width>0){g.lineJoin='round';g.lineWidth=st.stroke.width/100*qs;g.strokeStyle=st.stroke.color;g.strokeText(l,ax,y);g.shadowColor='transparent'}
    g.fillStyle=st.color;g.fillText(l,ax,y);
    if(st.formats.includes('underline')||st.formats.includes('strike')){const lw=ws[i],lx=ax-(st.layout.align==='center'?lw/2:st.layout.align==='right'?lw:0);g.fillRect(lx,st.formats.includes('underline')?y+qs*.45:y,lw,Math.max(2,qs*.06))}});
  sp={c,cw,ch,w,h,pad};if(sprites.size>40){sprites.forEach(s=>s.gt&&GL.del(s.gt));sprites.clear()}sprites.set(key,sp);return sp}
function drawText(x,t){const W=cv.width,H=cv.height,st=x.style,v=valAt(x,t),size=v.scale/100*W,bold=st.formats.includes('bold');ensureFont(x.font,bold?700:400);
  const qs=Math.max(8,Math.round(size/4)*4),f=size/qs,sp=textSprite(x,qs),w=sp.w*f,h=sp.h*f,pad=sp.pad*f;
  const an=animState(x,t),cx=v.x*W,cy=v.y*H;boxes.push({id:x.id,cx:cx+an.dx*size*3,cy:cy+an.dy*size*3,w:w+pad*2,h:h+pad*2,rot:v.rot});
  if(an.a<=0)return;
  if(GL.on){const tex=sp.gt||(sp.gt=GL.canvasTex(sp.c));
    const fx=an.clip||an.blur>0.3?{clip:an.clip,blur:an.blur>0.3?an.blur*qs/60:0,sz:[sp.cw,sp.ch],box:[sp.w+sp.pad*2,sp.h+sp.pad*2]}:null;
    let M=mRot(mTr([1,0,0,1,0,0],cx+an.dx*size*3,cy+an.dy*size*3),v.rot*Math.PI/180);if(an.ox)M=mTr(M,an.ox*w,0);M=mRot(M,an.r*Math.PI/180);if(an.ox)M=mTr(M,-an.ox*w,0);
    M=mScale(M,an.s*an.sx*(x.flipH?-1:1)*f,an.s*an.sy*(x.flipV?-1:1)*f);
    GL.layer({tex,M,x:-sp.cw/2,y:-sp.ch/2,w:sp.cw,h:sp.ch,uv:[0,0,1,1],a:Math.max(0,Math.min(1,an.a*st.alpha*v.opacity)),mode:BMODE[x.blend]||0,fx});return}
  ctx.save();ctx.globalCompositeOperation=BLEND[x.blend]||'source-over';
  ctx.translate(cx+an.dx*size*3,cy+an.dy*size*3);ctx.rotate(v.rot*Math.PI/180);
  if(an.ox)ctx.translate(an.ox*w,0);ctx.rotate(an.r*Math.PI/180);if(an.ox)ctx.translate(-an.ox*w,0);
  ctx.scale(an.s*an.sx*(x.flipH?-1:1),an.s*an.sy*(x.flipV?-1:1));ctx.globalAlpha=Math.max(0,Math.min(1,an.a*st.alpha*v.opacity));
  if(an.blur>0.3&&'filter' in ctx&&!playing)ctx.filter=`blur(${an.blur*size/60}px)`;
  if(an.clip)clipPath(ctx,an.clip,w+pad*2,h+pad*2);
  ctx.scale(f,f);ctx.drawImage(sp.c,-sp.cw/2,-sp.ch/2);
  ctx.restore()}

/* ================= Главный цикл ================= */
let lastDraw=0,lastTc='';
function loop(){if(playing){const t=curT(),end=total();if(t>=end){T=end;if(exporting)finishExport();pause()}else{T=t;sync()}placeTrack();updTime()}
  const now=performance.now(),pf=playing&&!exporting&&PREV.fps?1000/PREV.fps-4:0;if((playing&&now-lastDraw>=pf)||exporting||drag||now-lastDraw>=33){lastDraw=now;draw();if(window.__pf&&playing)window.__pf.push([now,T,performance.now()-now,gate?1:0,mclk?1:0,mclk?mclk.m.el.currentTime:-1])}requestAnimationFrame(loop)}
const tc=t=>{t=Math.max(0,t);const m=Math.floor(t/60),s=Math.floor(t%60),f=Math.floor((t%1)*60);return`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}<small>${String(f).padStart(2,'0')}</small>`};
function updTime(){const a=tc(T),b=tc(total()),k=a+'|'+b;if(k===lastTc)return;lastTc=k;$('tcA').innerHTML=a;$('tcB').innerHTML=b;$('tm').textContent=fmt(T)+' / '+fmt(total())}

/* ================= Таймлайн: Наложение · Последовательность · Аудио ================= */
const RULER=22,OROW=40,MAIN=42,AROW=32,GAP=6; // MAIN=42dp — высота основной дорожки из APK (c50: height 42dp, "main-clips-timeline")
function lay(){const orr=Math.max(1,...S.ov.map(t=>t.row+1)),ar=Math.max(S.audios.length?1:0,...S.audios.map(a=>a.row+1));const mTop=RULER+8,oTop=mTop+MAIN+4,aTop=oTop+orr*(OROW+4)+2;return{oTop,or:orr,mTop,aTop,ar,h:aTop+ar*(AROW+4)+8}}
const tlX=t=>t*pps;
function placeTrack(){const off=tl.clientWidth/2-T*pps;tk.style.transform=`translateX(${off}px)`;const mb=tk.querySelector('.mute');if(mb)mb.style.left=Math.max(-46,4-off)+'px';  // кнопка звука прилипает к левому краю, как в APK
const s=$('snap');if(snap.ind!=null&&drag){s.style.display='block';s.style.left=(tl.clientWidth/2+(snap.ind-T)*pps-1)+'px'}else s.style.display='none'}
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const kfMarks=(o,d)=>(o.kf||[]).map(k=>`<b class="kd" style="left:${k.t*pps}px"></b>`).join('');
function markVSel(){cv.classList.toggle('vsel',sel?.type==='v')}
function renderTL(){markVSel();const L=lay(),q=seq(),end=Math.max(total(),1);let h='';
  const step=[1/6,.25,.5,1,2,5,10,30].find(s=>s*pps>=10)||30,big=step<1?1:step*5;for(let t=0;t<=end+big;t+=step)h+=`<div class="rl${Math.abs(t/big-Math.round(t/big))<1e-6?' big':''}" style="left:${tlX(t)}px"></div>`;
  const fold=pps<30;for(const m of S.markers){if(fold&&(m.kind==="beat"||m.kind==="hit"))continue;h+=`<div class="mk ${m.kind||"manual"}" style="left:${tlX(m.t)}px;--c:${MCOL[m.color]||"#ff3b30"}"></div>`}
  const handles='<i class="h s" data-h="s"></i><i class="h e" data-h="e"></i>';
  for(const o of q){const c=o.c,m=media[c.src]||{},sl=sel?.type==='v'&&sel.id===c.id;
    h+=`<div class="it v${sl?' sel':''}" data-k="v" data-id="${c.id}" style="left:${tlX(o.start)}px;width:${Math.max(2,(o.end-o.start)*pps-2)}px;top:${L.mTop}px;height:${MAIN}px;${m.thumb?`background-image:url(${m.thumb})`:''}"><span>${c.hold?'❄ ':c.curve?'∿ ':c.preset?esc(L_('time_preset_'+c.preset.toLowerCase()))+' · ':c.speed!==1?c.speed+'× ':''}${(o.end-o.start).toFixed(1)}s</span>${handles}</div>`}
  const mEnd=q.length?q[q.length-1].end:0;h+=`<button class="mute" data-act="mute" style="left:${-46}px;top:${L.mTop+6}px" title="Звук последовательности">${ic(S.muteMain?'volume_off':'volume_up')}</button><button class="plus" data-act="addMain" style="left:${tlX(mEnd)+6}px;top:${L.mTop+10}px" title="Добавить клип">${ic('add')}</button>`;

  for(const o of S.ov){const sl=sel?.type==='o'&&sel.id===o.id,d=ovDur(o),m=media[o.src]||{};
    const tx=o.text?.split('\n')[0]||'',lab=o.kind==='txm'?'✦ '+esc(o.txm.text):o.kind==='shape'?esc(L_(SHAPE_BY[o.shape.k]?.[3]||'shape')):o.kind==='text'?Array(Math.max(1,Math.ceil(d*pps/(tx.length*11+34)))).fill(esc(tx)).join('&emsp;'):esc(m.name||'');
    h+=`<div class="it o ${o.kind}${sl?' sel':''}" data-k="o" data-id="${o.id}" style="left:${tlX(o.start)}px;width:${Math.max(2,d*pps-2)}px;top:${L.oTop+o.row*(OROW+4)}px;height:${OROW}px;${o.kind!=='text'&&m.thumb?`background-image:url(${m.thumb})`:''}"><span>${lab}</span><em class="dur">${d.toFixed(1)}s</em>${kfMarks(o,d)}${handles}</div>`}
  for(const a of S.audios){const sl=sel?.type==='a'&&sel.id===a.id,m=media[a.src]||{};h+=`<div class="it a${sl?' sel':''}" data-k="a" data-id="${a.id}" style="left:${tlX(a.start)}px;width:${Math.max(2,audDur(a)*pps-2)}px;top:${L.aTop+a.row*(AROW+4)}px;height:${AROW}px"><canvas></canvas><span>♪ ${esc(m.name||L_('audio'))}</span>${handles}</div>`}
  tk.innerHTML=h;tl.style.height=Math.max(200,Math.min(L.h,330))+'px';
  for(const a of S.audios){const m=media[a.src];if(!m?.peaks)continue;const c=tk.querySelector(`[data-id="${a.id}"] canvas`);if(!c)continue;const w=c.width=Math.max(2,Math.round(audDur(a)*pps)),hh=c.height=AROW,g=c.getContext('2d');g.fillStyle='#3be08f';const n=m.peaks.length;for(let x=0;x<w;x+=2){const tt=a.in+x/pps,i=Math.floor(tt/m.dur*n),v=(m.peaks[i]||0)*a.vol;const bh=Math.max(1,v*hh*.9);g.fillRect(x,(hh-bh)/2,1.5,bh)}}
  placeTrack()}
function changed(){if(T>total())T=total();$('empty').style.display=S.clips.length||S.ov.length?'none':'flex';$('undo').disabled=!undoS.length;$('redo').disabled=!redoS.length;renderTL();renderTools();updTime();if(!playing)sync();scheduleSave?.();sheetFollow()}

/* ================= Жесты на таймлайне ================= */
let drag=null,ptrs=new Map(),pinch=null,vel=0,lastMv=0,inertia=0;
tl.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;e.stopPropagation();if(b.dataset.act==='mute')commit(()=>{S.muteMain=!S.muteMain});else{appendEnd=true;$('fMedia').click()}});
let appendEnd=false;
function hitItem(e){const el=e.target.closest('.it');if(!el)return null;return{k:el.dataset.k,id:el.dataset.id,h:e.target.dataset.h||null,el}}
function seekTo(t){T=Math.min(Math.max(0,t),total());placeTrack();updTime();if(!playing)sync()}
tl.addEventListener('pointerdown',e=>{if(e.target.closest('[data-act]'))return;tl.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});cancelAnimationFrame(inertia);
  if(ptrs.size===2){clearTimeout(drag?.lp);drag=null;const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),pps};return}
  const hit=hitItem(e),r=tl.getBoundingClientRect();
  drag={x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,hit,mode:null,T0:T,ry:e.clientY-r.top};
  const selected=hit&&sel&&sel.type===hit.k&&sel.id===hit.id;
  if(hit&&hit.h&&selected){startTrim(hit);return}
  if(playing)pause();
  drag.lp=setTimeout(()=>{if(!drag||drag.mode)return;if(hit?.k==='v')startReorder(hit);else if(hit)startMove(hit)},380);
  if(selected&&hit.k!=='v')drag.armMove=true});
tl.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pinch&&ptrs.size===2){const [a,b]=[...ptrs.values()];pps=Math.min(400,Math.max(8,pinch.pps*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d));renderTL();return}
  if(!drag)return;const dx=e.clientX-drag.x,tot=e.clientX-drag.x0;drag.x=e.clientX;drag.y=e.clientY;
  if(!drag.mode){if(Math.abs(tot)<6&&Math.abs(e.clientY-drag.y0)<6)return;clearTimeout(drag.lp);if(drag.armMove)startMove(drag.hit);else drag.mode='scroll'}
  const now=performance.now();
  if(drag.mode==='scroll'){seekTo(T-dx/pps);vel=-dx/pps/Math.max(1,now-lastMv)*1000;lastMv=now}
  else if(drag.mode==='trim')doTrim(e);else if(drag.mode==='move')doMove(e);else if(drag.mode==='reorder')doReorder(e)});
function up(e){ptrs.delete(e.pointerId);if(pinch){if(ptrs.size<2)pinch=null;return}if(!drag)return;clearTimeout(drag.lp);const d=drag;drag=null;
  if(!d.mode){tap(d.hit);return}
  if(d.mode==='scroll'&&Math.abs(vel)>.3&&performance.now()-lastMv<80){let v=vel,lt=performance.now();const go=()=>{const n=performance.now(),dt=(n-lt)/1000;lt=n;v*=Math.pow(.04,dt);seekTo(T+v*dt);if(Math.abs(v)>.05&&T>0&&T<total())inertia=requestAnimationFrame(go)};inertia=requestAnimationFrame(go)}
  if(d.mode==='reorder')endReorder(d);
  if(d.mode==='move'||d.mode==='trim'){if(d.before&&d.before!==snapState()){undoS.push(d.before);redoS.length=0}compactRows();snap.reset();changed();if(d.mode==='move'&&sel)dropAnim(sel.id,d.freeTop)}
  placeTrack()}
tl.addEventListener('pointerup',up);tl.addEventListener('pointercancel',up);
tl.addEventListener('wheel',e=>{e.preventDefault();if(e.ctrlKey){pps=Math.min(400,Math.max(8,pps*Math.exp(-e.deltaY*.01)));renderTL()}else{if(playing)pause();seekTo(T+(e.deltaX||e.deltaY)/pps)}},{passive:false});
function tap(hit){if(!hit){sel=null;changed();return}sel={type:hit.k,id:hit.id};
  if(hit.k==='v'){const o=seq().find(o=>o.c.id===hit.id);if(o&&(T<o.start||T>=o.end))seekTo(T<o.start?o.start+.01:o.end-.01)}
  changed()}

/* --- обрезка за края (логика SequenceLaneGestureHandler / LayerLaneGestureHandler) --- */
function startTrim(hit){drag.mode='trim';drag.before=snapState();snap.reset();const it=find({type:hit.k,id:hit.id});drag.orig=JSON.parse(JSON.stringify(it));drag.edge=hit.h;if(playing)pause()}
function doTrim(e){const d=drag,k=d.hit.k,it=find({type:k,id:d.hit.id}),o=d.orig,dt=(e.clientX-d.x0)/pps,th=10/pps;
  if(k==='v'){const m=media[it.src],max=m.kind==='image'?3600:m.dur,f=F(o);
    if(o.hold){if(d.edge==='e')it.hold=Math.max(.2,o.hold+dt);else{const old=it.hold;it.hold=Math.max(.2,o.hold-dt);T-=old-it.hold}}
    else if(d.edge==='e'){const st=seq().find(q=>q.c.id===it.id).start;let endT=st+clipDur(o)+dt;endT=snap.point(endT,st+.1,st+(max-o.in)*f,[T,...S.markers.map(m=>m.t)],th);it.out=o.in+(endT-st)/f}
    else{const old=clipDur(it);it.in=Math.min(Math.max(0,o.in+dt/f),o.out-.1/f);T-=(old-clipDur(it))}}
  else if(k==='o'&&isGen(it)){const tg=snapTargets(it.id);if(d.edge==='s'){const end=o.start+o.dur,s=snap.point(o.start+dt,0,end-.2,tg,th);it.start=s;it.dur=end-s;shiftKf(it,o,s)}else{const en=snap.point(o.start+o.dur+dt,o.start+.2,1e6,tg,th);it.dur=en-o.start}}
  else{const m=media[it.src],f=F(o),tg=snapTargets(it.id),max=m.kind==='image'?3600:m.dur,od=clipDur(o);
    if(d.edge==='s'){const s=snap.point(o.start+dt,Math.max(0,o.start-o.in*f),o.start+od-.2,tg,th);it.in=o.in+(s-o.start)/f;it.start=s;shiftKf(it,o,s)}
    else{const en=snap.point(o.start+od+dt,o.start+.2,o.start+(max-o.in)*f,tg,th);it.out=o.in+(en-o.start)/f}}
  renderTL();updTime();sync()}

// ключевые кадры остаются на тех же моментах ролика при обрезке начала
function shiftKf(it,o,s){if(o.kf?.length)it.kf=o.kf.map(k=>({...k,t:k.t-(s-o.start)})).filter(k=>k.t>=0)}
/* --- перенос слоёв по времени и строкам --- */
function startMove(hit){if(!hit||hit.k==='v')return;drag.mode='move';drag.before=snapState();snap.reset();sel={type:hit.k,id:hit.id};drag.orig={...find(sel)};navigator.vibrate?.(10);renderTL();renderTools()}
function doMove(e){const d=drag,it=find(sel),o=d.orig,L=lay(),dur=itemDur(sel.type,it);
  let s=Math.max(0,o.start+(e.clientX-d.x0)/pps);s=Math.max(0,snap.move(s,dur,10/pps,snapTargets(it.id)));it.start=s;
  const y=d.ry+(e.clientY-d.y0),isO=sel.type==='o',top=isO?L.oTop:L.aTop,rh=isO?OROW+4:AROW+4,rows=isO?L.or:L.ar;
  let row=Math.min(Math.max(0,Math.floor((y-top)/rh)),rows);
  const list=listOf(sel.type),busy=r=>list.some(x=>x.id!==it.id&&x.row===r&&x.start<s+dur&&s<x.start+itemDur(sel.type,x));
  if(busy(row))row=busy(it.row)?freeRow(list,s,s+dur,it.id):it.row;it.row=row;
  // клип идёт за пальцем свободно (как в APK), а строка, куда он ляжет, уже подсвечена местом
  if(d.grab==null)d.grab=d.ry-(top+o.row*rh);d.freeTop=y-d.grab;renderTL();liftDragged(it.id,d.freeTop)}
function liftDragged(id,freeTop){const el=tk.querySelector(`.it[data-id="${id}"]`);if(!el)return;el.classList.add('lift');el.style.transform=`translateY(${freeTop-parseFloat(el.style.top)}px) scale(1.03)`}
/** Анимация опускания клипа на место: 200 мс, FastOutSlowInEasing (0.4, 0, 0.2, 1) — из C0677a.n в APK. */
function dropAnim(id,freeTop){const el=tk.querySelector(`.it[data-id="${id}"]`);if(!el||freeTop==null)return;const off=freeTop-parseFloat(el.style.top);if(Math.abs(off)<1)return;
  el.style.transition='none';el.style.transform=`translateY(${off}px) scale(1.03)`;el.classList.add('lift');void el.offsetWidth;
  el.style.transition='transform 200ms cubic-bezier(.4,0,.2,1)';el.style.transform='';setTimeout(()=>{el.style.transition='';el.classList.remove('lift')},220)}
function compactRows(){for(const L of [S.ov,S.audios]){const used=[...new Set(L.map(x=>x.row))].sort((a,b)=>a-b);for(const x of L)x.row=used.indexOf(x.row)}}

/* --- перестановка основных клипов (порт SequenceReorderState) --- */
const STEP=58;
function startReorder(hit){if(S.clips.length<2){drag.mode='scroll';return}drag.mode='reorder';navigator.vibrate?.(15);sel={type:'v',id:hit.id};
  const idx=S.clips.findIndex(c=>c.id===hit.id),r=tl.getBoundingClientRect(),L=lay();drag.from=idx;drag.to=idx;drag.origin=(drag.x0-r.left)-28-idx*STEP;
  const st=$('strip');st.style.display='flex';st.style.top=L.mTop+'px';st.style.left=drag.origin+'px';
  st.innerHTML=S.clips.map((c,i)=>`<div style="background-image:url(${media[c.src]?.thumb||''})${i===idx?';opacity:.25':''}"></div>`).join('')+`<div class="drag" style="left:${idx*STEP}px;background-image:url(${media[S.clips[idx].src]?.thumb||''})"></div>`;
  tk.style.opacity=.15}
function doReorder(e){const d=drag,off=e.clientX-d.x0,n=S.clips.length;d.to=Math.min(n-1,Math.max(0,d.from+Math.round(off/STEP)));
  const cells=$('strip').children;for(let i=0;i<n;i++){let sh=0;if(d.to>d.from&&i>d.from&&i<=d.to)sh=-STEP;if(d.to<d.from&&i<d.from&&i>=d.to)sh=STEP;cells[i].style.transform=`translateX(${sh}px)`}
  cells[n].style.left=(d.from*STEP+off)+'px'}
function endReorder(d){$('strip').style.display='none';tk.style.opacity=1;if(d.to!==d.from)commit(()=>{const [c]=S.clips.splice(d.from,1);S.clips.splice(d.to,0,c);const o=seq().find(o=>o.c.id===c.id);T=o.start+.01});else changed()}

/* ================= Слои на кадре: перенос, масштаб и поворот пальцами ================= */
let cvDrag=null;const cvPtrs=new Map();
function toCanvas(e){const r=cv.getBoundingClientRect(),k=cv.width/r.width;return{x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*k,k}}
function hitBox(p,list=boxes){for(const b of [...list].reverse()){const a=-b.rot*Math.PI/180,dx=p.x-b.cx,dy=p.y-b.cy,lx=dx*Math.cos(a)-dy*Math.sin(a),ly=dx*Math.sin(a)+dy*Math.cos(a);if(Math.abs(lx)<=b.w/2&&Math.abs(ly)<=b.h/2)return b}return null}
function onHandle(p,b){const a=b.rot*Math.PI/180,hx=b.cx+(b.w/2)*Math.cos(a)-(b.h/2)*Math.sin(a),hy=b.cy+(b.w/2)*Math.sin(a)+(b.h/2)*Math.cos(a);return Math.hypot(p.x-hx,p.y-hy)<cv.width/16}
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);const p=toCanvas(e);cvPtrs.set(e.pointerId,p);
  const o=sel?.type==='o'?find(sel):null;
  if(cvPtrs.size===2&&o&&cvDrag){TXG0.delete(o);const [a,b]=[...cvPtrs.values()];cvDrag.mode='pinch';cvDrag.d0=Math.hypot(a.x-b.x,a.y-b.y);cvDrag.a0=Math.atan2(b.y-a.y,b.x-a.x);cvDrag.v=valAt(o,T);return}
  const cur=o&&boxes.find(b=>b.id===o.id);
  if(cur&&onHandle(p,cur)){if(playing)pause();cvDrag={mode:'handle',o,v:valAt(o,T),b:cur,p0:p,before:snapState()};return}
  // выбранный слой имеет приоритет: нажали внутри его рамки — двигаем его, даже если сверху лежит другой (как в APK)
  const inSel=cur&&hitBox(p,[cur]);const b=inSel||hitBox(p);if(!b){if(sel?.type==='o'&&!sh.classList.contains('on')){sel=null;changed()}cvDrag=null;return}
  if(playing)pause();sel={type:'o',id:b.id};const ob=find(sel);cvDrag={mode:'move',o:ob,v:valAt(ob,T),p0:p,before:snapState()};changed()});
cv.addEventListener('pointermove',e=>{if(!cvPtrs.has(e.pointerId)||!cvDrag)return;const p=toCanvas(e);cvPtrs.set(e.pointerId,p);const {o,v}=cvDrag,W=cv.width,H=cv.height;if(o.kind==='txm'&&!TXG0.has(o))TXG0.set(o,{size:o.txm.size,rotation:o.txm.rotation||0,scale:v.scale,rot:v.rot});
  if(cvDrag.mode==='move'){let nx=v.x+(p.x-cvDrag.p0.x)/W,ny=v.y+(p.y-cvDrag.p0.y)/H;if(Math.abs(nx-.5)<.015)nx=.5;if(Math.abs(ny-.5)<.015)ny=.5;setTf(o,{x:nx,y:ny})}
  else if(cvDrag.mode==='handle'){const b=cvDrag.b,d0=Math.hypot(cvDrag.p0.x-b.cx,cvDrag.p0.y-b.cy),d1=Math.hypot(p.x-b.cx,p.y-b.cy),a0=Math.atan2(cvDrag.p0.y-b.cy,cvDrag.p0.x-b.cx),a1=Math.atan2(p.y-b.cy,p.x-b.cx);
    setTf(o,{scale:Math.max(.02,v.scale*d1/d0),rot:snapRot(v.rot+(a1-a0)*180/Math.PI)})}
  else if(cvDrag.mode==='pinch'&&cvPtrs.size>=2){const [a,b]=[...cvPtrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y),an=Math.atan2(b.y-a.y,b.x-a.x);
    setTf(o,{scale:Math.max(.02,v.scale*d/cvDrag.d0),rot:snapRot(v.rot+(an-cvDrag.a0)*180/Math.PI)})}});
const snapRot=r=>{for(const s of [-180,-90,0,90,180])if(Math.abs(r-s)<3)return s;return r};
function cvUp(e){cvPtrs.delete(e.pointerId);if(cvPtrs.size||!cvDrag)return;if(cvDrag.o)TXG0.delete(cvDrag.o);if(cvDrag.before!==snapState()){undoS.push(cvDrag.before);redoS.length=0;changed()}cvDrag=null}
cv.addEventListener('pointerup',cvUp);cv.addEventListener('pointercancel',cvUp);

/* ================= Панель инструментов ================= */
const tb=(icn,label,act,cls='')=>act==='back'?`<button class="tb back" data-a="back" title="Назад">${ic('chevron_back_big')}</button>`:`<button class="tb ${cls}" data-a="${act}">${ic(icn)}<span>${label}</span></button>`;
function renderTools(){let h;const s=find(sel);
  // Порядок кнопок — как в Tracket (EditorToolbars.kt: контейнеры j79 / cn9 / z77 / l90 из APK)
  const fl=(o,a)=>tb(o.flipH?'flip_horizontal_active':'flip_horizontal',L_('flip_horizontal'),a+'H',o.flipH?'on':'')+tb(o.flipV?'flip_vertical_active':'flip_vertical',L_('flip_vertical'),a+'V',o.flipV?'on':'');
  if(!s){sel=null;h=tb('add_sound',L_('audio'),'audio')+tb('add_image',L_('media'),'overlay')+tb('add_text',L_('text'),'addText')+tb('animations','Text Motion','addTXM')+tb('add_marker',L_('markers'),'markers')+tb('add_shape',L_('shape'),'addShape')+(S.clips.length?tb('split',L_('split'),'splitAt'):'')}
  else if(sel.type==='v'){const vid=media[s.src]?.kind==='video';h=tb('arrow_back','','back')+tb('split',L_('split'),'split')+tb('speed',L_('speed'),'speed')+tb('stabilizer',L_('stabilizer'),'stab')+tb('duplicate',L_('duplicate'),'dup')+tb('move_to_overlay',L_('copy_to_overlay'),'toOverlay')+tb('replace',L_('replace'),'replace')+tb('delete',L_('delete'),'del','red')
    +tb('crop',L_('crop'),'crop')+tb(s.fit==='cover'?'fit_stab':'stab_crop',s.fit==='cover'?'Вписать':'Заполнить','fit')+(vid?tb(s.vol>0&&!S.muteMain?'volume_up':'volume_off',L_('volume'),'vol')+tb('volume_fade',L_('fade'),'fade'):'')+tb('freeze',L_('freeze'),'freeze')
    +tb('time_remap',L_('time_remap_toolbar_title'),'remap')+tb('reverse',L_('reverse'),'reverse')+(vid?tb('extract_audio',L_('extract_audio_toolbar_title'),'extractAudio'):'')+fl(s,'flipV')}
  else if(sel.type==='o'){const has=kfAt(s,T),vid=s.kind==='video',med=!isGen(s);
    h=tb('arrow_back','','back')+tb('split',L_('split'),'split')
    +(s.kind==='text'?tb('edit',L_('edit'),'editText')+tb('style',L_('text_param_style'),'styleText')+tb('animations',L_('animations'),'anim'):'')
    +(s.kind==='shape'?tb('shapes',L_('shape'),'shapeEdit'):'')+(s.kind==='txm'?tb('edit','Text Motion','txmEdit'):'')
    +tb('motion_tracking',L_('motion_tracking'),'track')+tb(has?'keyframe_remove':'keyframe_add',has?'Убрать ключ':'Ключ','kf')+tb('duplicate',L_('duplicate'),'dup')
    +(vid?tb('move_to_sequence',L_('copy_to_main'),'toMain'):'')+(med?tb('replace',L_('replace'),'replace')+tb('crop',L_('crop'),'crop'):'')+tb('delete',L_('delete'),'del','red')
    +(vid?tb('speed',L_('speed'),'speed'):'')+tb('opacity',L_('text_param_alpha'),'opacity')+tb('composition',L_('blend'),'blend')
    +(vid?tb('time_remap',L_('time_remap_toolbar_title'),'remap')+tb('reverse',L_('reverse'),'reverse')+tb(s.vol>0?'volume_up':'volume_off',L_('volume'),'vol')+tb('extract_audio',L_('extract_audio_toolbar_title'),'extractAudio'):'')+fl(s,'flipO')}
  else h=tb('arrow_back','','back')+tb('split',L_('split'),'split')+tb(s.vol>0?'volume_up':'volume_off',L_('volume'),'vol')+tb('volume_fade',L_('fade'),'fade')+tb('delete',L_('delete'),'del','red')+tb('speed',L_('speed'),'audSpeed')+tb('replace',L_('replace'),'replace')+tb('duplicate',L_('duplicate'),'dup');
  $('tools').innerHTML=h}
$('tools').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;if(playing)pause();ACT[b.dataset.a]?.()};
function splitItem(){const s=find(sel);if(!s)return;
  if(sel.type==='v'){const o=seq().find(o=>o.c.id===s.id);if(T<=o.start+.05||T>=o.end-.05)return toast('Поставьте курсор внутрь клипа');if(!monotonic(s)||s.hold)return toast('Сначала удалите ремап времени');commit(()=>{const cut=srcAt(s,T-o.start);const n={...s,id:nid('c'),in:cut,fadeIn:0};s.out=cut;s.fadeOut=0;S.clips.splice(S.clips.indexOf(s)+1,0,n);sel={type:'v',id:n.id}});return}
  if(s.kind==='video'&&!monotonic(s))return toast('Сначала удалите ремап времени');
  const d=itemDur(sel.type,s);if(T<=s.start+.05||T>=s.start+d-.05)return toast('Поставьте курсор внутрь элемента');
  commit(()=>{const n=structuredClone(s);n.id=nid(sel.type);const rel=T-s.start;
    if(sel.type==='a'){n.in=s.in+rel;s.out=s.in+rel;n.start=T;n.fadeIn=0;s.fadeOut=0;S.audios.push(n)}
    else{if(isGen(s)){n.dur=s.dur-rel;s.dur=rel}else{const cut=srcAt(s,rel);n.in=cut;s.out=cut;n.src=cloneMedia(s.src)}
      n.start=T;n.kf=(s.kf||[]).filter(k=>k.t>=rel).map(k=>({...k,t:k.t-rel}));s.kf=(s.kf||[]).filter(k=>k.t<rel);S.ov.push(n)}
    sel={type:sel.type,id:n.id}})}
/* при выходе из шторки трекинга убираем рамку выбора */
const ACT={
  media:()=>$('fMedia').click(),overlay:()=>$('fOverlay').click(),audio:()=>$('fAudio').click(),back:()=>{sel=null;closeSheet();changed()},
  addText:()=>commit(()=>{const x=newText();x.row=freeRow(S.ov,x.start,x.start+x.dur);S.ov.push(x);sel={type:'o',id:x.id};setTimeout(()=>ACT.editText(),50)}),
  splitAt:()=>{const o=seq().find(o=>T>o.start+.05&&T<o.end-.05);if(o){sel={type:'v',id:o.c.id};splitItem()}},
  split:splitItem,
  del:()=>commit(()=>{const s=find(sel),L=listOf(sel.type);L.splice(L.indexOf(s),1);sel=null;compactRows()}),
  dup:()=>commit(()=>{const s=find(sel),n=structuredClone(s);n.id=nid(sel.type);
    if(sel.type==='v'){S.clips.splice(S.clips.indexOf(s)+1,0,n)}
    else{n.start=s.start+itemDur(sel.type,s);if(n.src&&sel.type==='o')n.src=cloneMedia(s.src);n.row=freeRow(listOf(sel.type),n.start,n.start+itemDur(sel.type,n));listOf(sel.type).push(n)}
    sel={type:sel.type,id:n.id}}),
  fit:()=>commit(()=>{const s=find(sel);s.fit=s.fit==='cover'?'contain':'cover'}),
  flipVH:()=>commit(()=>{const s=find(sel);s.flipH=!s.flipH}),flipOH:()=>commit(()=>{const s=find(sel);s.flipH=!s.flipH}),
  flipVV:()=>commit(()=>{const s=find(sel);s.flipV=!s.flipV}),flipOV:()=>commit(()=>{const s=find(sel);s.flipV=!s.flipV}),
  addShape:()=>commit(()=>{const x=newShape();x.row=freeRow(S.ov,x.start,x.start+x.dur);S.ov.push(x);sel={type:'o',id:x.id};setTimeout(()=>shapeSheet(),50)}),
  shapeEdit:()=>shapeSheet(),
  addTXM:()=>{if(!txmOK())return toast('Text Motion не загрузился');commit(()=>{const x=newTXM();x.row=freeRow(S.ov,x.start,x.start+x.dur);S.ov.push(x);sel={type:'o',id:x.id}});setTimeout(()=>txmSheet('text'),50)},
  txmEdit:()=>txmSheet(),
  replace:()=>{const f=$('fReplace');f.accept=sel.type==='a'?'audio/*,video/*':'video/*,image/*';f.click()},
  extractAudio:()=>{const s=find(sel);if(!s||media[s.src]?.kind!=='video')return;if(s.curve||s.hold||(s.preset&&s.preset!=='DIRECT'))return toast('Сначала удалите ремап времени и реверс');
    const st=sel.type==='v'?seq().find(q=>q.c.id===s.id).start:s.start;
    commit(()=>{const id=cloneMedia(s.src),m=media[id];m.kind='audio';const a={id:nid('a'),src:id,start:st,in:s.in,out:s.out,speed:s.speed||1,row:0,vol:s.vol??1,fadeIn:s.fadeIn||0,fadeOut:s.fadeOut||0};
      a.row=freeRow(S.audios,a.start,a.start+audDur(a));S.audios.push(a);s.vol=0;sel={type:'a',id:a.id};if(m.file)peaks(m,m.file)});toast(L_('extracted_audio'))},
  audSpeed:()=>{const a=find(sel);a.speed=a.speed||1;sheet(L_('speed'),[['speed',L_('speed'),.25,4,.05,v=>(+v).toFixed(2)+'×']])},
  kf:()=>commit(()=>{const o=find(sel);o.kf=o.kf||[];const k=kfAt(o,T);if(k){o.kf.splice(o.kf.indexOf(k),1);if(!o.kf.length){}}else{if(T<o.start||T>o.start+ovDur(o))return toast('Курсор вне слоя');o.kf.push({t:T-o.start,ease:'SMOOTH',...valAt(o,T)});o.kf.sort((a,b)=>a.t-b.t)}}),
  toOverlay:()=>commit(()=>{const c=find(sel),o=seq().find(q=>q.c.id===c.id),m=media[c.src];S.clips.splice(S.clips.indexOf(c),1);
    const n={id:nid('o'),kind:m.kind==='image'?'image':'video',src:c.src,start:o.start,in:c.in,out:c.out,speed:c.speed,vol:c.vol,row:0,tf:{x:.5,y:.5,scale:.6,rot:0},opacity:1,blend:'NORMAL',flipH:c.flipH,flipV:!!c.flipV,kf:[]};
    n.row=freeRow(S.ov,n.start,n.start+ovDur(n));S.ov.push(n);sel={type:'o',id:n.id}}),
  toMain:()=>commit(()=>{const o=find(sel);S.ov.splice(S.ov.indexOf(o),1);const T0=T;T=o.start;const at=insertIndex();T=T0;
    const c={id:nid('c'),src:o.src,in:o.in,out:o.out,speed:o.speed,vol:o.vol,fit:'contain',fadeIn:0,fadeOut:0,flipH:o.flipH,flipV:!!o.flipV};S.clips.splice(at,0,c);sel={type:'v',id:c.id};compactRows()}),
  speed:()=>speedSheet('regular'),remap:()=>remapSheet(),crop:()=>cropSheet(),
  reverse:()=>commit(()=>{const s=find(sel);s.preset=s.preset==='REVERSE'?null:'REVERSE';s.curve=null}),
  // Стоп-кадр как в APK (s40 → li5.j): кадр под курсором сохраняется в JPEG и кладётся НАЛОЖЕНИЕМ на 3 секунды (Visual$Image)
  freeze:async()=>{const s=find(sel);if(!s)return;const m=media[s.src],fe=m?.orig||m?.el;if(m?.kind!=='video')return toast('Стоп-кадр делается из видео');
    const st=sel.type==='v'?seq().find(q=>q.c.id===s.id)?.start:s.start,r=T-st,d=sel.type==='v'?clipDur(s):ovDur(s);if(r<0||r>d)return toast('Поставьте курсор внутрь клипа');
    const want=srcAt(s,r);if(Math.abs(fe.currentTime-want)>.03||fe.readyState<2)await new Promise(ok=>{fe.addEventListener('seeked',ok,{once:true});fe.currentTime=want});
    const w=fe.videoWidth,h=fe.videoHeight,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(fe,0,0,w,h);
    const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',1));const id=await loadFile(new File([blob],'freeze.jpg',{type:'image/jpeg'}));if(!id)return;
    const W=cv.width,H=cv.height,fitW=Math.min(W,H*w/h)/W,covW=Math.max(W,H*w/h)/W;
    commit(()=>{const o=newMediaOverlay(id,T);o.in=0;o.out=3;
      if(sel.type==='v'){o.tf={x:.5,y:.5,scale:s.fit==='cover'?covW:fitW,rot:0};o.flipH=!!s.flipH;o.flipV=!!s.flipV}else{o.tf={...valAt(s,T)};delete o.tf.opacity;o.flipH=s.flipH;o.flipV=s.flipV;o.blend=s.blend}
      o.row=freeRow(S.ov,o.start,o.start+3);S.ov.push(o);sel={type:'o',id:o.id}});toast(L_('freeze'))},
  vol:()=>sheet(L_('volume'),[['vol',L_('volume'),0,2,.05,v=>Math.round(v*100)+'%']]),
  fade:()=>sheet(sel.type==='v'?'Появление из чёрного':L_('volume_fade'),[['fadeIn','В начале',0,3,.1,v=>v+' с'],['fadeOut','В конце',0,3,.1,v=>v+' с']]),
  track:()=>startTrackUI('o'),stab:()=>startTrackUI('v'),
  opacity:()=>opacitySheet(),blend:()=>blendSheet(),markers:()=>markerSheet(),
  editText:()=>styleSheet(null),styleText:()=>styleSheet('style'),anim:()=>animSheet('in')};
function newText(){return{id:nid('o'),kind:'text',text:'Текст',start:T,dur:3,row:0,tf:{x:.5,y:.5,scale:9,rot:0},opacity:1,blend:'NORMAL',flipH:false,flipV:false,kf:[],font:'ROBOTO',
  style:{color:'#ffffff',alpha:1,formats:['bold'],stroke:{color:'#000000',width:0},shadow:{on:true,color:'#000000',radius:15,dx:0,dy:4},bg:{shape:'none',color:'#000000',alpha:.8,radius:25},layout:{align:'center',line:1.2,letter:0}},
  anim:{entrance:{id:'pop_in',dur:.7,ease:'ease_out'},exit:null,loop:null}}}

/* ================= Шторки ================= */
const sh=$('sheet');let sheetBefore=null;
/* панель открыта → режим редактирования: превью над панелью, заголовок панели — в верхней строке, «⌄» сворачивает */
new MutationObserver(()=>{const on=sh.classList.contains('on');document.body.classList.toggle('editing',on);
  if(on){const h=sh.querySelector('h3');$('edTitle').textContent=h?[...h.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():''}
  requestAnimationFrame(fitCanvas)}).observe(sh,{attributes:true,attributeFilter:['class']});
new ResizeObserver(()=>{document.documentElement.style.setProperty('--shH',sh.classList.contains('on')?sh.offsetHeight+'px':'0px');fitCanvas()}).observe(sh);
new ResizeObserver(()=>fitCanvas()).observe($('cvw'));
new ResizeObserver(()=>placeTrack()).observe(tl);
const doneSheet=()=>{const b=sh.querySelector('h3 button')||sh.querySelector('#spok');b?b.click():closeSheet()};
$('edClose').onclick=$('edDone').onclick=$('shDone').onclick=doneSheet;
/* панель «следует» за выбором: открыта панель текста и нажали другой текст — она сразу показывает его параметры */
let sheetRe=null;
function followable(f){const w=(...a)=>{const r=f(...a);if(sh.classList.contains('on')){const o=find(sel);sheetRe=o?{w,a,id:sel.id,type:sel.type,kind:o.kind}:null}return r};return w}
function sheetFollow(){const r=sheetRe;if(!r||!sh.classList.contains('on')||!sel||sel.id===r.id)return;const o=find(sel);sheetRe=null;
  if(o&&sel.type===r.type&&o.kind===r.kind)r.w(...r.a);else closeSheet()}
function closeSheet(){sheetRe=null;sh.classList.remove('on');if(sheetBefore&&sheetBefore!==snapState()){undoS.push(sheetBefore);redoS.length=0}sheetBefore=null;changed()}
function openSheet(html){sheetRe=null;const keep=sh.classList.contains('on')?sheetBefore:null;sheetBefore=keep||snapState();sh.innerHTML='<i class="grab"></i>'+html;sh.classList.add('on');const b=sh.querySelector('h3 button');if(b&&!b.onclick)b.onclick=closeSheet;sh.querySelector('.grab').onclick=()=>{const c=sh.querySelector('h3 button');c?c.click():closeSheet()}}
function sheet(title,rows){const s=find(sel);if(!s)return;
  openSheet(`<h3>${title}<button>${L_('done')}</button></h3>`+rows.map(([k,l,mn,mx,st,f])=>`<div class="row"><label>${l}</label><input type="range" id="r_${k}" min="${mn}" max="${mx}" step="${st}" value="${s[k]}"><output id="o_${k}">${f(s[k])}</output></div>`).join(''));
  for(const [k,,,,,f] of rows){$('r_'+k).oninput=e=>{const v=+e.target.value;s[k]=v;$('o_'+k).textContent=f(v);if(k==='speed')renderTL();sync()}}}
function opacitySheet(){const o=find(sel);const v=valAt(o,T);
  openSheet(`<h3>${L_('text_param_alpha')}<button>${L_('done')}</button></h3>${slider('opv',L_('text_param_alpha'),0,1,.01,v.opacity,x=>Math.round(x*100)+'%')}${o.kf?.length?'<p class="hint">Есть ключевые кадры: значение запишется в кадр под курсором.</p>':''}`);
  bindRange('opv',x=>setTf(o,{opacity:x}),x=>Math.round(x*100)+'%')}
function blendSheet(){const o=find(sel);
  openSheet(`<h3>${L_('blend')}<button>${L_('done')}</button></h3><div class="chips" id="bl">${Object.keys(BLEND).map(b=>`<button class="chip${o.blend===b?' on':''}" data-v="${b}">${esc(blendName(b))}</button>`).join('')}</div>`);
  pick('bl',v=>o.blend=v)}
