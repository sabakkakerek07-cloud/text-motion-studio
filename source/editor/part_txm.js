
/* ================= Text Motion — анимация пользователя (text-animation-kit 1.0.0) =================
   Движок text-animation.js подключён как есть (единственное дополнение — наружу отдан drawLayer).
   Слой монтажа kind:'txm' хранит все настройки движка в o.txm; положение/масштаб/поворот рамки (o.tf) и ключевые кадры
   редактора накладываются сверху. Время анимации отсчитывается от начала слоя, конец слоя = end (для fadeOut).
   В GL-режиме буквы движка рисуются прямо в общий GPU-кадр (спрайт буквы → текстура один раз), без перерисовки холста. */
const TXK=window.TextMotion,TXI=window.TMS;
const txmOK=()=>!!(TXK&&TXI&&TXI.drawLayer);
/* кэш спрайтов букв движка + их GPU-текстуры (удаляются вместе со спрайтом) */
const TXCache=TXI?class extends TXI.SpriteCache{
  set(k,v){this.map.set(k,v);this.bytes+=v.bytes;while(this.bytes>this.max&&this.map.size>1){const f=this.map.keys().next().value,o=this.map.get(f);this.map.delete(f);this.bytes-=o.bytes;if(o.c._gt&&GL.on)GL.del(o.c._gt)}}
  clear(){if(GL.on)this.map.forEach(o=>o.c._gt&&GL.del(o.c._gt));super.clear()}}:null;
const txmMctx=document.createElement('canvas').getContext('2d');
const txmEnv=TXI?{logicalW:TXI.LOGICAL_W,logicalH:640,pixelScale:1,ctx:null,cache:new TXCache((matchMedia('(pointer:coarse)').matches?24:96)<<20),
  measure(f,ch){if(txmMctx.font!==f)txmMctx.font=f;return txmMctx.measureText(ch).width}}:null;
/** «Контекст» с API canvas, который вместо рисования кладёт спрайты букв в GL-кадр. */
/* Точная рамка: внутренние углы каждой нарисованной буквы (без запаса под тень/свечение) — с учётом наклона, «стены», дуги, полёта */
const txmBB={on:false,pts:[],pad:0,size:0,add(M,x,y,w,h){if(!this.on)return;const ix=Math.max(1,w/2-this.pad-this.size*.25),iy=Math.max(1,h/2-this.pad-this.size*.3),cx=x+w/2,cy=y+h/2;
  for(const [u,v] of [[cx-ix,cy-iy],[cx+ix,cy-iy],[cx-ix,cy+iy],[cx+ix,cy+iy]])this.pts.push(M[0]*u+M[2]*v+M[4],M[1]*u+M[3]*v+M[5])}};
const txmPad=l=>Math.ceil(Math.max(5,l.stroke*2,l.glow?l.glowBlur*2:0,l.shadow?l.shadowBlur*2+Math.max(Math.abs(l.sx),Math.abs(l.sy)):0));
const txmMeasure={M:[1,0,0,1,0,0],st:[],globalAlpha:1,save(){this.st.push(this.M)},restore(){this.M=this.st.pop()||this.M},
  translate(a,b){this.M=mTr(this.M,a,b)},rotate(a){this.M=mRot(this.M,a)},scale(a,b){this.M=mScale(this.M,a,b)},
  transform(a,b,c,d,e,f){const M=this.M;this.M=[M[0]*a+M[2]*b,M[1]*a+M[3]*b,M[0]*c+M[2]*d,M[1]*c+M[3]*d,M[0]*e+M[2]*f+M[4],M[1]*e+M[3]*f+M[5]]},
  setTransform(a,b,c,d,e,f){this.M=[a,b,c,d,e,f]},drawImage(img,x,y,w,h){txmBB.add(this.M,x,y,w,h)}};
function txmFitBox(box,pts){if(pts.length<8)return false;const a=-box.rot*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(let i=0;i<pts.length;i+=2){const u=pts[i]*ca-pts[i+1]*sa,v=pts[i]*sa+pts[i+1]*ca;x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)}
  const pad=6,mu=(x0+x1)/2,mv=(y0+y1)/2;box.w=x1-x0+pad*2;box.h=y1-y0+pad*2;box.cx=mu*ca+mv*sa;box.cy=-mu*sa+mv*ca;return true}
const txmGL={M:[1,0,0,1,0,0],st:[],globalAlpha:1,a0:1,mode:0,sx:0,sy:0,n:0,
  save(){this.st.push([this.M,this.globalAlpha])},restore(){const s=this.st.pop();if(s){this.M=s[0];this.globalAlpha=s[1]}},
  translate(x,y){this.M=mTr(this.M,x,y)},rotate(a){this.M=mRot(this.M,a)},scale(x,y){this.M=mScale(this.M,x,y)},
  transform(a,b,c,d,e,f){const M=this.M;this.M=[M[0]*a+M[2]*b,M[1]*a+M[3]*b,M[0]*c+M[2]*d,M[1]*c+M[3]*d,M[0]*e+M[2]*f+M[4],M[1]*e+M[3]*f+M[5]]},
  setTransform(a,b,c,d,e,f){this.M=[a,b,c,d,e,f]},
  drawImage(img,x,y,w,h){const a=this.globalAlpha*this.a0;if(a<=0.002)return;if(a>.15)txmBB.add(this.M,x,y,w,h);let tex=img._gt;if(!tex){tex=img._gt=GL.canvasTex(img);img.width=img.height=1}  // пиксели уже в GPU — память canvas освобождаем (важно для iPhone)
    GL.layer({tex,M:this.M,x,y,w,h,uv:[0,0,1,1],a,mode:this.mode})}};
/** Настройки движка на кадр t: o.txm + рамка редактора (tf/ключевые кадры). */
function txmLayer(o,t){const v=valAt(o,t),k=v.scale/100,x=o.txm;
  return Object.assign({},x,{id:o.id,start:0,end:o.dur,x:v.x*100,y:v.y*100,rotation:(x.rotation||0)+v.rot,scaleX:x.scaleX*k,scaleY:x.scaleY*k,opacity:x.opacity*Math.max(0,Math.min(1,v.opacity))})}
function drawTXM(o,t){if(!txmOK())return;const W=cv.width,H=cv.height,l=txmLayer(o,t),k=W/TXI.LOGICAL_W;
  txmEnv.logicalH=TXI.LOGICAL_W*H/W;txmEnv.pixelScale=k;
  if(o.txm.font&&o.txm.fid)ensureFont(o.txm.fid,+o.txm.weight||400);
  const lay=TXI.layout(txmEnv,l),b=TXI.boxOf(l,lay);
  // рамка едет вместе со словом во время прилёта (та же формула, что в drawLayer движка)
  let fx=0,fy=0;const age=t-o.start;if(l.preset==='fly'&&age>=0){const d=(0.46/Math.pow(2.75,0.35)+0.04)/l.speed,z=Math.max(0,Math.min(1,(age-0.06)/d)),p=TXI.curveAt(l.curve,z)[0],fl=(1-p)*110*l.distance/100,D=TXI.DIRS[l.dir]||TXI.DIRS.right;fx=D[0]*fl*k;fy=D[1]*fl*k}
  const box={id:o.id,cx:l.x/100*W+fx,cy:l.y/100*H+fy,w:b.w*k*l.scaleX/100,h:b.h*k*l.scaleY/100,rot:l.rotation};boxes.push(box);
  txmBB.pad=txmPad(l);txmBB.size=lay.size;
  const still=()=>{txmBB.on=true;txmBB.pts=[];txmMeasure.M=[k,0,0,k,0,0];txmMeasure.st=[];txmEnv.ctx=txmMeasure;TXI.drawLayer(txmEnv,{...l,start:0,end:0},1,false);txmBB.on=false;
    const p=txmBB.pts;for(let i=0;i<p.length;i+=2){p[i]+=fx;p[i+1]+=fy}txmFitBox(box,p)};
  if(GL.on){txmGL.M=[k,0,0,k,0,0];txmGL.st=[];txmGL.globalAlpha=1;txmGL.a0=1;txmGL.mode=BMODE[o.blend]||0;txmEnv.ctx=txmGL;
    txmBB.on=true;txmBB.pts=[];TXI.drawLayer(txmEnv,l,t-o.start,false);txmBB.on=false;
    // буквы видны — рамка по ним (едет вместе с полётом); ещё не видны — по итоговому положению
    if(!txmFitBox(box,txmBB.pts))still();return}
  still();
  ctx.save();ctx.setTransform(k,0,0,k,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation=BLEND[o.blend]||'source-over';txmEnv.ctx=ctx;TXI.drawLayer(txmEnv,l,t-o.start,false);ctx.restore()}
/* шрифты: Arial + шрифты редактора (Google Fonts) */
const txmFonts=()=>[['Arial','Arial',''],...A.fonts.map(f=>[f.family,f.name||f.family,f.id])];

/* ---------- шаблоны: встроенные из набора + сохранённые пользователем ---------- */
const TXM_SKIP=['id','text','start','end'];
function txmUserTpl(){try{return JSON.parse(localStorage.getItem('tk-txm-tpl')||'{}')}catch(e){return{}}}
function txmSaveTpl(all){try{localStorage.setItem('tk-txm-tpl',JSON.stringify(all))}catch(e){toast('Не удалось сохранить шаблон')}}
const txmDefName=()=>{try{return localStorage.getItem('tk-txm-def')||''}catch(e){return''}};
const txmSetDef=n=>{try{localStorage.setItem('tk-txm-def',n)}catch(e){}};
/** Шаблон пользователя (v2): точная копия всех настроек слоя + рамка (позиция, масштаб, поворот) + длительность. Ничего не обрезается. */
function txmSnapshot(o){const t={...o.txm};delete t.text;return{v:2,txm:JSON.parse(JSON.stringify(t)),tf:{...o.tf},dur:o.dur}}
const TXM_KEEP=['size','font','fid','weight'];   // встроенные шаблоны меняют стиль и анимацию, но не размер, шрифт и место текста
function txmFrom(d,cur){if(d&&d.v===2)return{txm:{...JSON.parse(JSON.stringify(d.txm)),text:cur?.txm.text??'Текст'},tf:{...d.tf},dur:d.dur};
  if(TXK.TEMPLATES[d?.__name]||d?.__builtin){const base=cur?{...cur.txm}:TXK.layer({});const l=TXK.layer({...base,...Object.fromEntries(Object.entries(TXK.DEFAULTS).filter(([k])=>!TXM_KEEP.includes(k)&&!['text','x','y'].includes(k))),...d});
    for(const k of TXM_KEEP)if(base[k]!==undefined)l[k]=base[k];for(const n of TXM_SKIP)if(n!=='text')delete l[n];l.text=cur?.txm.text??'Текст';return{txm:l,tf:cur?{...cur.tf}:{x:.5,y:.5,scale:100,rot:0}}}
  const l=TXK.layer({...d,text:cur?.txm.text??'Текст'});for(const n of TXM_SKIP)if(n!=='text')delete l[n];if(d?.fid)l.fid=d.fid;return{txm:l,tf:{x:l.x/100,y:l.y/100,scale:100,rot:0},dur:d?.dur}}
function txmTplData(name){const u=txmUserTpl();if(u[name])return u[name];const b=TXK.TEMPLATES[name];return b?{...b,__builtin:1}:null}
/** Применить шаблон к слою: текст и время слоя остаются. */
function txmApply(o,name){const d=txmTplData(name);if(!d)return;const r=txmFrom(d,o);o.txm=r.txm;o.tf=r.tf;o.kf=[];o.tplName=name}
function newTXM(){const name=txmDefName(),d=name&&txmTplData(name);const r=d?txmFrom(d,null):txmFrom({__builtin:1},null);
  return{id:nid('o'),kind:'txm',txm:r.txm,tplName:name||'',start:T,dur:r.dur||3,row:0,tf:r.tf,opacity:1,blend:'NORMAL',flipH:false,flipV:false,kf:[]}}

/* ---------- «Применить ко всем» по одному параметру ---------- */
let txmLink=false;   // режим «Менять у всех»: любое изменение одного параметра сразу уходит во все Text Motion
const TXM_LAB={color:'Цвет текста',glowColor:'Цвет свечения',shadowColor:'Цвет тени',strokeColor:'Цвет обводки',fit:'Уменьшать',autoLetters:'Авто-отскок',
  weight:'Жирность',path:'Контур',preset:'Тип появления',dir:'Направление',font:'Шрифт',curve:'Кривая прилёта'};
function txmParamTo(o,k,list){let n=0;for(const q of list||S.ov)if(q.kind==='txm'&&q!==o){
    if(k==='x'||k==='y')q.tf[k]=o.tf[k];else if(k==='font'){q.txm.font=o.txm.font;q.txm.fid=o.txm.fid}else if(k==='curve')q.txm.curve=JSON.parse(JSON.stringify(o.txm.curve));else q.txm[k]=o.txm[k];
    q.tplName='';n++}return n}
const txmLabel=k=>TXM_LAB[k]||TXK.RANGES[k]?.[3]||k;
const allBtn=k=>`<button class="allb" data-all="${k}" title="Применить «${esc(txmLabel(k))}» ко всем Text Motion">⇉ всем</button>`;

/* ---------- окно настроек ---------- */
const TXM_TABS=[['text','Текст'],['look','Вид'],['form','Форма'],['path','Контур'],['fx','Эффекты'],['anim','Анимация']];
const TXM_GROUPS={look:['size','spacing','opacity'],form:['x','y','rotation','skewX','skewY','scaleX','scaleY','rx','ry','perspective'],
  path:['radius','arc','offset','oval'],fx:['glow','glowBlur','shadow','sx','sy','shadowBlur','stroke'],
  anim:['speed','distance','motionBlur','entryBlur','fadeOut','letterAmp','letterDelay','letterFreq','letterDecay','letterSpeed']};
const TXM_PRESET={fly:'Прилёт',bounce:'Отскок',wave:'Волна',fade:'Плавно',zoom:'Из центра',none:'Без анимации'};
const TXM_DIR={right:'Справа',left:'Слева',top:'Сверху',bottom:'Снизу',tl:'↖',tr:'↗',bl:'↙',br:'↘',topic:'Topic',good:'Good',was:'Was'};
const TXM_PATH={line:'Прямо',up:'Дуга вверх',down:'Дуга вниз',circle:'Круг',oval:'Овал'};
const txmFmt=(k,v)=>{const st=TXK.RANGES[k]?.[2]||1;return st<1?(+v).toFixed(st<.01?3:st<.1?2:1).replace(/\.?0+$/,''):Math.round(v)};
let txmTab='text';
function txmSheet(tab){const o=find(sel);if(!o||o.kind!=='txm'||!txmOK())return;if(tab)txmTab=tab;const x=o.txm,u=txmUserTpl(),def=txmDefName();
  const val=k=>k==='x'?o.tf.x*100:k==='y'?o.tf.y*100:x[k];
  const sl=k=>{const r=TXK.RANGES[k],v=val(k);return`<div class="srow"><div><span>${esc(r[3])}</span><i>${allBtn(k)}<output id="tx_${k}o">${txmFmt(k,v)}</output></i></div><input type="range" id="tx_${k}" min="${r[0]}" max="${r[1]}" step="${r[2]}" value="${v}"></div>`};
  const col=(k,lab)=>`<div class="crow"><span>${lab}</span><i>${allBtn(k)}<input type="color" id="tx_${k}" value="${x[k]}" class="txcol"></i></div>`;
  const tog=(k,lab)=>`<div class="crow"><span>${lab}</span><i>${allBtn(k)}<button class="chip${x[k]?' on':''}" id="tx_${k}" style="height:30px;padding:0 12px;font-size:13px">${x[k]?'Вкл':'Выкл'}</button></i></div>`;
  const sel_=(k,map)=>`<div class="hrow" id="tx_${k}">${Object.entries(map).map(([v,l])=>`<button class="chip${x[k]===v?' on':''}" data-v="${v}">${esc(l)}</button>`).join('')}</div>`;
  const tpls=[...Object.keys(TXK.TEMPLATES).map(n=>[n,0]),...Object.keys(u).map(n=>[n,1])];
  let body='';
  if(txmTab==='text')body=`<div class="tin">${ic('text')}<input id="tx_text" class="sheet-in" maxlength="250" placeholder="${esc(L_('hint_write_text'))}" value="${esc(x.text)}"></div>
    <div class="sublab">Шаблоны</div>
    <div class="hrow" id="txtpl">${tpls.map(([n,mine])=>`<button class="chip${o.tplName===n?' on':''}" data-v="${esc(n)}">${n===def?'★ ':''}${esc(n)}${mine?' <b data-del="'+esc(n)+'">×</b>':''}</button>`).join('')}</div>
    <div class="hrow"><button class="chip" id="txsave">${ic('add')} Сохранить шаблон</button><button class="chip" id="txdef">★ Для новых</button><button class="chip" id="txall">Ко всем Text Motion</button><button class="chip" id="txexp">Экспорт</button><button class="chip" id="tximp">Импорт</button><input type="file" id="tximpf" accept=".json,application/json" hidden></div>`;
  else if(txmTab==='look')body=`<div class="sublab">Шрифт ${allBtn('font')}</div><div class="hrow"><button class="chip" id="txfup">${ic('add')} Свой шрифт</button><input type="file" id="txfupf" accept=".ttf,.otf,.woff,.woff2,font/*" hidden></div><div class="hrow" id="tx_font">${txmFonts().map(([fam,lab,id])=>`<button class="chip${x.font===fam?' on':''}" data-v="${esc(fam)}" data-id="${esc(id)}" style="font-family:'${esc(fam)}'">${esc(lab)}</button>`).join('')}</div>
    <div class="sublab">Жирность ${allBtn('weight')}</div>${sel_('weight',{400:'400',500:'500',600:'600',700:'700',800:'800',900:'900'})}
    ${col('color','Цвет текста')}${TXM_GROUPS.look.map(sl).join('')}${tog('fit','Уменьшать, если не помещается')}`;
  else if(txmTab==='form')body=TXM_GROUPS.form.map(sl).join('');
  else if(txmTab==='path')body=`<div class="sublab">Форма контура ${allBtn('path')}</div>${sel_('path',TXM_PATH)}${TXM_GROUPS.path.map(sl).join('')}`;
  else if(txmTab==='fx')body=`${col('glowColor','Цвет свечения')}${sl('glow')}${sl('glowBlur')}${col('shadowColor','Цвет тени')}${['shadow','sx','sy','shadowBlur'].map(sl).join('')}${col('strokeColor','Цвет обводки')}${sl('stroke')}`;
  else body=`<div class="hrow"><button class="chip" id="txprev">${ic('play')} Посмотреть анимацию</button></div><div class="sublab">Тип появления ${allBtn('preset')}</div>${sel_('preset',TXM_PRESET)}<div class="sublab">Откуда прилетает ${allBtn('dir')}</div>${sel_('dir',TXM_DIR)}
    ${TXM_GROUPS.anim.map(sl).join('')}${tog('autoLetters','Авто-отскок для длинных слов')}
    <div class="crow"><span>Кривая прилёта слова</span><i>${allBtn('curve')}<button class="chip" id="txcr0" style="height:30px;padding:0 12px;font-size:13px">${L_('reset')}</button></i></div><canvas id="txcrv" class="txcrv"></canvas>`;
  openSheet(`<h3>Text Motion<button>${L_('done')}</button></h3><div class="tabs" id="txtab">${TXM_TABS.map(([k,l])=>`<button class="tab${txmTab===k?' on':''}" data-v="${k}">${l}</button>`).join('')}</div><div class="crow linkrow"><span>Менять у всех Text Motion сразу</span><button class="chip${txmLink?' on':''}" id="txlink" style="height:30px;padding:0 12px;font-size:13px">${txmLink?'Вкл':'Выкл'}</button></div>${body}`);
  const redraw=()=>{renderTL();if(!playing)draw()};
  const sync=k=>{if(txmLink)txmParamTo(o,k)};
  const setX=(k,v)=>{o.txm[k]=v;o.tplName='';sync(k);redraw()};
  pick('txtab',v=>txmSheet(v));
  $('txlink').onclick=()=>{txmLink=!txmLink;toast(txmLink?'Теперь каждое изменение применяется ко всем Text Motion':'Изменения снова только у этого слоя');txmSheet()};
  sh.querySelectorAll('[data-all]').forEach(b=>b.onclick=e=>{e.stopPropagation();e.preventDefault();const k=b.dataset.all,n=txmParamTo(o,k);redraw();toast(n?`«${txmLabel(k)}» применено к ${n} Text Motion`:'Других Text Motion в проекте нет')});
  for(const k of Object.keys(TXK.RANGES))bindRange('tx_'+k,v=>{if(k==='x')o.tf.x=v/100;else if(k==='y')o.tf.y=v/100;else o.txm[k]=v;o.tplName='';sync(k);redraw()},v=>txmFmt(k,v));
  for(const k of TXK.COLORS){const el=$('tx_'+k);if(el)el.oninput=e=>setX(k,e.target.value)}
  for(const k of ['fit','autoLetters']){const el=$('tx_'+k);if(el)el.onclick=()=>{setX(k,!o.txm[k]);txmSheet();if(k==='autoLetters')txmPreview(o)}}
  for(const k of ['weight','path','preset','dir'])pick('tx_'+k,v=>{setX(k,v);if(k!=='weight')txmPreview(o)});
  if($('txprev'))$('txprev').onclick=()=>txmPreview(o,0);
  if(txmTab==='anim')for(const k of TXM_GROUPS.anim){const el=$('tx_'+k);if(el)el.addEventListener('change',()=>txmPreview(o))}
  pick('tx_font',(v,b)=>{o.txm.font=v;o.txm.fid=b.dataset.id||'';if(o.txm.fid)ensureFont(o.txm.fid,+o.txm.weight||700);o.tplName='';sync('font');redraw()});
  if($('txfup')){$('txfup').onclick=()=>$('txfupf').click();$('txfupf').onchange=async e=>{const f=e.target.files[0];if(!f)return;const id=await addUserFont(f);if(id){const q=A.fonts.find(z=>z.id===id);o.txm.font=q.family;o.txm.fid=id;redraw();txmSheet()}}}
  const ta=$('tx_text');if(ta){ta.oninput=()=>{o.txm.text=ta.value.slice(0,250);redraw()};ta.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ta.blur()}}}
  if(txmTab==='text'){
    $('txtpl').onclick=e=>{const d=e.target.closest('[data-del]');if(d){e.stopPropagation();const all=txmUserTpl();delete all[d.dataset.del];txmSaveTpl(all);if(txmDefName()===d.dataset.del)txmSetDef('');txmSheet();return}
      const b=e.target.closest('[data-v]');if(!b)return;txmApply(o,b.dataset.v);redraw();txmSheet();txmPreview(o)};
    $('txsave').onclick=()=>{const n=(prompt('Название шаблона',o.tplName&&txmUserTpl()[o.tplName]?o.tplName:'Мой шаблон')||'').trim();if(!n)return;
      const all=txmUserTpl();all[n]=txmSnapshot(o);txmSaveTpl(all);o.tplName=n;toast('Шаблон «'+n+'» сохранён');txmSheet()};
    $('txdef').onclick=()=>{const n=o.tplName;if(!n)return toast('Сначала выберите или сохраните шаблон');txmSetDef(n);toast('Новые Text Motion будут с шаблоном «'+n+'»');txmSheet()};
    $('txall').onclick=()=>{const snap=txmSnapshot(o);let c=0;
      for(const q of S.ov)if(q.kind==='txm'&&q!==o){const r=txmFrom(snap,q);q.txm=r.txm;q.tf=r.tf;q.kf=[];q.tplName=o.tplName;c++}
      redraw();toast(c?'Применено к '+c+' слоям':'Других Text Motion нет')};
    $('txexp').onclick=()=>{const all=txmUserTpl();if(!Object.keys(all).length)return toast('Нет сохранённых шаблонов');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({kind:'text-motion-templates',version:TXK.version,templates:all},null,1)],{type:'application/json'}));a.download='text-motion-templates.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
    $('tximp').onclick=()=>$('tximpf').click();
    $('tximpf').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const j=JSON.parse(await f.text()),src=j.templates||j;const all=txmUserTpl();let c=0;
        for(const [n,d] of Object.entries(src))if(d&&typeof d==='object'){all[n]=d;c++}txmSaveTpl(all);toast('Импортировано шаблонов: '+c);txmSheet()}catch(x){toast('Файл не похож на шаблоны')}}}
  if(txmTab==='anim')txmCurve(o,redraw)}
/* редактор кривой прилёта: 6 точек Безье, крайние закреплены, 4 средние тянутся пальцем */
function txmCurve(o,redraw){const c=$('txcrv');if(!c)return;const dpr=devicePixelRatio||1,R=c.getBoundingClientRect();c.width=R.width*dpr;c.height=R.height*dpr;const g=c.getContext('2d');
  const pad=14*dpr,W=c.width-pad*2,H=c.height-pad*2,y0=.15;const X=p=>pad+p[0]*W,Y=p=>pad+H-(p[1]+y0)/(1.3+y0)*H;
  const paint=()=>{const P=o.txm.curve;g.clearRect(0,0,c.width,c.height);g.strokeStyle='rgba(230,224,233,.12)';g.lineWidth=dpr;for(const v of [0,1]){g.beginPath();g.moveTo(pad,Y([0,v]));g.lineTo(pad+W,Y([0,v]));g.stroke()}
    g.strokeStyle='rgba(230,224,233,.25)';g.beginPath();P.forEach((p,i)=>i?g.lineTo(X(p),Y(p)):g.moveTo(X(p),Y(p)));g.stroke();
    g.strokeStyle='#EA0A54';g.lineWidth=2*dpr;g.beginPath();for(let i=0;i<=120;i++){const x=i/120,yv=TXI.curveAt(P,x)[0];i?g.lineTo(X([x,yv]),Y([x,yv])):g.moveTo(X([x,yv]),Y([x,yv]))}g.stroke();
    P.forEach((p,i)=>{g.fillStyle=i===0||i===5?'rgba(230,224,233,.5)':'#fff';g.beginPath();g.arc(X(p),Y(p),(i===0||i===5?4:7)*dpr,0,7);g.fill()})};
  let dragI=-1;const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*dpr,(e.clientY-r.top)*dpr]};
  c.onpointerdown=e=>{const [px,py]=pt(e),P=o.txm.curve;let best=-1,bd=30*dpr;for(let i=1;i<5;i++){const d=Math.hypot(X(P[i])-px,Y(P[i])-py);if(d<bd){bd=d;best=i}}dragI=best;if(best>0)c.setPointerCapture(e.pointerId)};
  c.onpointermove=e=>{if(dragI<1)return;const [px,py]=pt(e),P=o.txm.curve.map(p=>[...p]);P[dragI]=[Math.max(0,Math.min(1,(px-pad)/W)),Math.max(-y0,Math.min(1.3,(pad+H-py)/H*(1.3+y0)-y0))];o.txm.curve=P;o.tplName='';if(txmLink)txmParamTo(o,'curve');paint();redraw()};
  c.onpointerup=c.onpointercancel=()=>{if(dragI>0)txmPreview(o);dragI=-1};
  $('txcr0').onclick=()=>{o.txm.curve=JSON.parse(JSON.stringify(TXI.FINAL_CURVE));o.tplName='';if(txmLink)txmParamTo(o,'curve');paint();redraw();txmPreview(o)};paint()}

/* просмотр анимации прямо с открытой панелью: проигрываем начало слоя (где идёт появление) и останавливаемся */
function txmPreview(o,delay=150){clearTimeout(txmPreview.t);txmPreview.t=setTimeout(()=>{if(!S.ov.includes(o))return;const from=o.start,len=Math.max(.5,Math.min(o.dur,3));
  if(playing)pause();seekTo(from);play();clearTimeout(previewAnim.t);previewAnim.t=setTimeout(()=>{if(playing)pause()},len*1000+60)},delay)}
