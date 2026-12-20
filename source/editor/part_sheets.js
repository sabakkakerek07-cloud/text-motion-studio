const COLORS=['#ffffff','#000000','#ff3b30','#ff9500','#ffcc00','#34c759','#00c7be','#32ade6','#007aff','#5856d6','#af52de','#ff2d55','#8e8e93'];
const chips=(id,items,cur)=>`<div class="chips" id="${id}">${items.map(([k,l])=>`<button class="chip${String(cur)===String(k)?' on':''}" data-v="${k}">${l}</button>`).join('')}</div>`;
const swatches=(id,cur)=>`<div class="chips" id="${id}">${COLORS.map(c=>`<button class="sw${cur===c?' on':''}" data-v="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`;
const slider=(id,label,mn,mx,st,v,f=x=>x)=>`<div class="row"><label>${label}</label><input type="range" id="${id}" min="${mn}" max="${mx}" step="${st}" value="${v}"><output id="${id}o">${f(v)}</output></div>`;
function pick(id,fn){const el=$(id);if(!el)return;el.onclick=e=>{const b=e.target.closest('[data-v]');if(!b)return;fn(b.dataset.v,b);if(!el.dataset.multi)el.querySelectorAll('[data-v]').forEach(n=>n.classList.toggle('on',n===b))}}
function bindRange(id,fn,f=x=>x){const el=$(id);if(!el)return;el.oninput=e=>{const v=+e.target.value;fn(v);$(id+'o').textContent=f(v)}}
function textSheet(){const x=find(sel);if(!x||x.kind!=='text')return;
  openSheet(`<h3>${L_('text')}<button>${L_('done')}</button></h3><textarea id="tx" rows="3">${esc(x.text)}</textarea>
  <p class="hint">Положение и размер меняйте прямо на кадре: тащите текст пальцем.</p>`);
  $('tx').oninput=e=>{x.text=e.target.value||' ';renderTL()};setTimeout(()=>$('tx').focus(),250)}
const TABS=[['fonts','text_param_fonts'],['style','text_param_style'],['stroke','text_param_stroke'],['shadow','text_param_shadow'],['bg','background'],['layout','text_param_layout'],['alpha','text_param_alpha']];
function styleSheet(tab){const x=find(sel);if(!x||x.kind!=='text')return;const st=x.style;
  let body='';const typing=!tab;
  if(tab==='style')body=`<div class="row"><label>${L_('color')}</label>${swatches('co',st.color)}</div>
    <div class="row"><label>Начертание</label><div class="chips" id="fm" data-multi="1">${[['bold','format_bold'],['italic','format_italic'],['underline','format_underline'],['strike','format_strikethrough']].map(([k,i])=>`<button class="chip ico${st.formats.includes(k)?' on':''}" data-v="${k}">${ic(i)}</button>`).join('')}</div></div>
    ${slider('sz','Размер',3,24,.5,valAt(x,T).scale)}`;
  if(tab==='fonts')body=`<div class="hrow"><button class="chip" id="fup">${ic('add')} Свой шрифт</button><input type="file" id="fupf" accept=".ttf,.otf,.woff,.woff2,font/*" hidden></div><div class="fonts hscroll" id="fl">${A.fonts.map(f=>`<button class="fnt${x.font===f.id?' on':''}" data-v="${f.id}" title="${esc(f.family)}">${f.user?`<span style="font-family:'${esc(f.family)}';font-size:16px">${esc(f.name)}</span>`:f.preview?`<svg viewBox="${f.preview[0]}" class="fp" style="width:${Math.min(112,24*f.preview[0].split(' ')[2]/f.preview[0].split(' ')[3])}px">${f.preview[1]}</svg>`:esc(f.family)}</button>`).join('')}</div>`;
  if(tab==='layout')body=`<div class="row"><label>Выравнивание</label><div class="chips" id="al">${[['left','format_align_left'],['center','format_align_center'],['right','format_align_right']].map(([k,i])=>`<button class="chip ico${st.layout.align===k?' on':''}" data-v="${k}">${ic(i)}</button>`).join('')}</div></div>
    ${slider('ls','Межстрочный',.8,2.4,.05,st.layout.line)}${slider('lt','Межбуквенный',-2,10,.1,st.layout.letter)}`;
  if(tab==='stroke')body=`${slider('sw','Толщина',0,30,.5,st.stroke.width)}<div class="row"><label>${L_('color')}</label>${swatches('sc',st.stroke.color)}</div>`;
  if(tab==='shadow')body=`<div class="row"><label>Тень</label>${chips('so',[['1','Вкл'],['0','Выкл']],st.shadow.on?1:0)}</div>${slider('sr','Размытие',0,60,1,st.shadow.radius)}${slider('sx','Сдвиг X',-30,30,1,st.shadow.dx)}${slider('sy','Сдвиг Y',-30,30,1,st.shadow.dy)}<div class="row"><label>${L_('color')}</label>${swatches('shc',st.shadow.color)}</div>`;
  if(tab==='bg')body=`<div class="row"><label>Форма</label><div class="chips" id="bs"><button class="chip${st.bg.shape==='none'?' on':''}" data-v="none">Нет</button><button class="chip ico${st.bg.shape==='box'?' on':''}" data-v="box">${ic('text_bg_shape_box')}</button><button class="chip ico${st.bg.shape==='multibox'?' on':''}" data-v="multibox">${ic('text_bg_shape_multibox')}</button></div></div>
    <div class="row"><label>${L_('color')}</label>${swatches('bc',st.bg.color)}</div>${slider('ba','Плотность',0,1,.05,st.bg.alpha,v=>Math.round(v*100)+'%')}${slider('br','Скругление',0,100,1,st.bg.radius)}`;
  if(tab==='alpha')body=slider('op',L_('text_param_alpha'),0,1,.05,st.alpha,v=>Math.round(v*100)+'%');
  openSheet(`<h3>${esc(L_('history_edit_text'))}<button>${L_('done')}</button></h3><div class="tin">${ic('text')}<input id="tx1" class="sheet-in" placeholder="${esc(L_('hint_write_text'))}" value="${esc(x.text==='Текст'?'':x.text)}"></div><div class="tabs">${TABS.map(([k,s])=>`<button class="tab${k===tab?' on':''}" data-t="${k}">${L_(s)}</button>`).join('')}</div>${body}`);
  sh.querySelector('.tabs').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;$('tx1').blur();styleSheet(b.dataset.t===tab?null:b.dataset.t)};
  // как в APK: без вкладки — только поле ввода и клавиатура; вкладка открыта — клавиатура прячется, видно её содержимое
  if(typing)setTimeout(()=>{const i=$('tx1');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},200);
  $('tx1').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();closeSheet()}};
  $('tx1').oninput=e=>{x.text=e.target.value||L_('hint_write_text');renderTL()};
  pick('co',v=>st.color=v);pick('sc',v=>st.stroke.color=v);pick('shc',v=>st.shadow.color=v);pick('bc',v=>st.bg.color=v);
  pick('fm',(v,b)=>{const i=st.formats.indexOf(v);if(i<0)st.formats.push(v);else st.formats.splice(i,1);b.classList.toggle('on',i<0)});
  pick('fl',v=>{x.font=v;ensureFont(v,st.formats.includes('bold')?700:400)});
  if($('fup')){$('fup').onclick=()=>$('fupf').click();$('fupf').onchange=async e=>{const f=e.target.files[0];if(!f)return;const id=await addUserFont(f);if(id){x.font=id;styleSheet('fonts')}}}pick('al',v=>st.layout.align=v);pick('so',v=>st.shadow.on=v==='1');pick('bs',v=>st.bg.shape=v);
  bindRange('sz',v=>setTf(x,{scale:v}));bindRange('ls',v=>st.layout.line=v);bindRange('lt',v=>st.layout.letter=v);bindRange('sw',v=>st.stroke.width=v);
  bindRange('sr',v=>st.shadow.radius=v);bindRange('sx',v=>st.shadow.dx=v);bindRange('sy',v=>st.shadow.dy=v);bindRange('ba',v=>st.bg.alpha=v,v=>Math.round(v*100)+'%');bindRange('br',v=>st.bg.radius=v);bindRange('op',v=>st.alpha=v,v=>Math.round(v*100)+'%')}
/* --- шторка анимаций: вкладки Вход / Выход / Цикл и категории, как в приложении --- */
let animCat='basic';
function animSheet(slot){const x=find(sel);if(!x||x.kind!=='text')return;const key=slot==='in'?'entrance':slot==='out'?'exit':'loop',cur=x.anim[key];
  const cats=Object.keys(A.animCats).filter(c=>SUPPORTED.has(c));if(!cats.includes(animCat))animCat=cats[0];
  const list=A.anim.filter(a=>a.slot===slot&&a.cat===animCat&&MOTION[baseId(a.id)]);
  const eases=[['ease_out','animation_ease_out'],['ease_in','animation_ease_in'],['ease_in_out','animation_ease_in_out'],['spring','animation_ease_spring'],['snappy','animation_ease_snappy'],['cinematic','animation_ease_cinematic'],['linear','animation_linear']];
  openSheet(`<h3>${L_('animations')}<button>${L_('done')}</button></h3>
   <div class="tabs" id="slots">${[['in','animation_in'],['out','animation_out'],['loop','animation_loop']].map(([k,s])=>`<button class="tab${k===slot?' on':''}" data-t="${k}">${L_(s)}${x.anim[k==='in'?'entrance':k==='out'?'exit':'loop']?' •':''}</button>`).join('')}</div>
   <div class="chips cats" id="cats">${cats.map(c=>`<button class="chip${c===animCat?' on':''}" data-v="${c}">${esc(A.animCats[c])}</button>`).join('')}</div>
   <div class="anims" id="al"><button class="an${!cur?' on':''}" data-v="">${ic('close')}<span>Нет</span></button>${list.map(a=>`<button class="an${cur?.id===a.id?' on':''}" data-v="${a.id}">${ic('animations')}<span>${esc(animName(a.id))}</span></button>`).join('')}</div>
   ${cur?slider('ad',L_('animation_duration'),.1,slot==='loop'?6:3,.05,cur.dur,v=>v+' с')+`<div class="row"><label>${L_('animation_easing')}</label>${slot==='loop'?'—':chips('ae',eases.map(([k,s])=>[k,L_(s)]),cur.ease)}</div>`:''}`);
  $('slots').onclick=e=>{const b=e.target.closest('[data-t]');if(b)animSheet(b.dataset.t)};
  pick('cats',v=>{animCat=v;animSheet(slot)});
  pick('al',v=>{if(!v)x.anim[key]=null;else{const a=A.anim.find(a=>a.id===v);x.anim[key]={id:v,dur:a.dur,ease:x.anim[key]?.ease||'ease_out'}}animSheet(slot);previewAnim(x,slot)});
  bindRange('ad',v=>{x.anim[key].dur=v},v=>v+' с');pick('ae',v=>{x.anim[key].ease=v;previewAnim(x,slot)})}
function previewAnim(x,slot){const a=x.anim[slot==='in'?'entrance':slot==='out'?'exit':'loop'];if(!a)return;const from=slot==='out'?Math.max(x.start,x.start+x.dur-a.dur-.3):x.start;seekTo(from);play();const stopAt=slot==='loop'?from+Math.min(x.dur,a.dur*1.5):slot==='in'?x.start+a.dur+.4:x.start+x.dur;clearTimeout(previewAnim.t);previewAnim.t=setTimeout(()=>{if(playing)pause()},(stopAt-from)*1000+50)}

/* ================= Скорость — макет APK (editor/sheets/speed: gw1, xca, ada) =================
   Сверху: сброс (ic_restart) + переключатель «Обычная / Кривая» на 60% ширины, строка 56dp.
   Обычная: шкала 0.1…10× (fda), 1× посередине. Кривая: 9 пресетов Curve.d (плитки 48dp, радиус 8, красная кривая #EA0A54) и редактор.
   Внизу: «исходная длительность → новая» (onSurface 80%, стрелка 12dp, bodyMedium). */
function speedSheet(tab){const s=find(sel);if(!s||s.hold)return;tab=tab||(s.curve?'curve':'regular');
  const srcLen=(s.out-s.in);
  const durRow=`<div class="spdur"><span>${fmt(srcLen)}</span>${ic('arrow_forward_bold')}<b id="spd">${fmt(clipDur(s))}</b></div>`;
  const head=`<div class="sphead"><button class="ib" id="spr" title="${esc(L_('reset'))}">${ic('restart')}</button><div class="seg" id="spt"><button class="${tab==='regular'?'on':''}" data-t="regular">${L_('speed_regular')}</button><button class="${tab==='curve'?'on':''}" data-t="curve">${L_('speed_curve')}</button></div><button class="done" id="spok">${L_('done')}</button></div>`;
  const body=tab==='regular'
    ?`<div class="spval" id="spv">${(s.speed||1).toFixed(1)}×</div><input type="range" id="sps" min="0" max="1" step=".001" value="${1-spdToY(s.speed||1)}"><div class="spscale"><span>0.1×</span><span>0.5×</span><span>1×</span><span>5×</span><span>10×</span></div>`
    :`<div class="sptiles" id="spc">${SPEED_CURVES.map((cv,i)=>`<button data-i="${i}"><canvas width="96" height="96"></canvas></button>`).join('')}</div><canvas id="crv" width="720" height="380"></canvas>`;
  openSheet(head+body+durRow);sh.querySelector('h3')?.remove();
  $('spok').onclick=closeSheet;
  $('spt').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;if(b.dataset.t==='curve'&&!s.curve){s.curve=SPEED_CURVES[0].map(p=>[...p]);s.preset=null}if(b.dataset.t==='regular')s.curve=null;renderTL();speedSheet(b.dataset.t)};
  $('spr').onclick=()=>{if(tab==='regular')s.speed=1;else s.curve=SPEED_CURVES[0].map(p=>[...p]);renderTL();sync();speedSheet(tab)};
  const upd=()=>{$('spd').textContent=fmt(clipDur(s))};
  if(tab==='regular'){$('sps').oninput=e=>{let v=yToSpd(1-+e.target.value);if(Math.abs(v-1)<.04)v=1;s.speed=Math.round(v*100)/100;$('spv').textContent=s.speed.toFixed(s.speed<1?2:1)+'×';renderTL();upd();sync()};return}
  if(!s.curve){s.curve=SPEED_CURVES[0].map(p=>[...p]);s.preset=null}s.curve=normCurve(s.curve);
  const RED='#EA0A54',drawCurve=(g,cv,W,H,pad,pts)=>{g.clearRect(0,0,W,H);const X=x=>pad+x*(W-2*pad),Y=y=>pad+y*(H-2*pad);
    if(pts){g.strokeStyle='#E6E0E914';g.lineWidth=2;for(const v of [.1,.5,1,5,10]){const y=Y(spdToY(v));g.beginPath();g.moveTo(pad,y);g.lineTo(W-pad,y);g.stroke();g.fillStyle='#CAC4D0';g.font='400 22px Roboto';g.fillText(v+'×',4,y-6)}}
    g.strokeStyle=RED;g.lineWidth=pts?5:4;g.lineJoin='round';g.beginPath();curveSamples(cv).forEach(([x,y],i)=>i?g.lineTo(X(x),Y(y)):g.moveTo(X(x),Y(y)));g.stroke();
    if(pts)normCurve(cv).forEach(([x,v])=>{g.fillStyle='#fff';g.beginPath();g.arc(X(x),Y(spdToY(v)),13,0,7);g.fill()})};
  sh.querySelectorAll('#spc button').forEach(b=>{const cv=b.querySelector('canvas');drawCurve(cv.getContext('2d'),SPEED_CURVES[+b.dataset.i],96,96,10)});
  $('spc').onclick=e=>{const b=e.target.closest('[data-i]');if(!b)return;s.curve=SPEED_CURVES[+b.dataset.i].map(p=>[...p]);draw();renderTL();upd();sync()};
  const c=$('crv'),g=c.getContext('2d'),W=c.width,H=c.height,pad=30,draw=()=>drawCurve(g,s.curve,W,H,pad,true);draw();
  let di=-1;const pos=e=>{const r=c.getBoundingClientRect();return{x:((e.clientX-r.left)*W/r.width-pad)/(W-2*pad),y:((e.clientY-r.top)*H/r.height-pad)/(H-2*pad)}};
  c.onpointerdown=e=>{const p=pos(e),P=s.curve;di=P.reduce((b,q,i)=>Math.hypot(q[0]-p.x,(spdToY(q[1])-p.y)*.6)<Math.hypot(P[b][0]-p.x,(spdToY(P[b][1])-p.y)*.6)?i:b,0);
    if(Math.abs(P[di][0]-p.x)>.06){P.push([Math.min(.99,Math.max(.01,p.x)),yToSpd(p.y)]);P.sort((a,b)=>a[0]-b[0]);di=P.findIndex(q=>q[0]===Math.min(.99,Math.max(.01,p.x)))}
    c.setPointerCapture(e.pointerId);c.onpointermove(e)};
  c.onpointermove=e=>{if(di<0)return;const p=pos(e),P=s.curve;let v=yToSpd(p.y);if(Math.abs(spdToY(v)-.5)<.02)v=1;P[di][1]=Math.round(v*100)/100;
    if(di>0&&di<P.length-1)P[di][0]=Math.min(P[di+1][0]-.02,Math.max(P[di-1][0]+.02,p.x));s.curve=P.map(q=>[...q]);draw();renderTL();upd()};
  c.ondblclick=e=>{const p=pos(e),P=s.curve,i=P.findIndex(q=>Math.abs(q[0]-p.x)<.04);if(i>0&&i<P.length-1){P.splice(i,1);draw();renderTL();upd()}};
  c.onpointerup=()=>{di=-1;sync()}}
/* ================= Ремап времени: пресеты TimePreset из APK ================= */
function remapSheet(){const s=find(sel);if(!s||s.hold)return;const cur=s.preset||'DIRECT';
  // Параметры пресета — как в APK (TimeRemapRecipe: repeats, smoothness, pivot = «точка поворота»)
  const P={...PRESET_DEF(cur),...(s.pp||{})},hasRep=['PING_PONG','PULSE','STUTTER'].includes(cur),hasP=!['DIRECT','REVERSE'].includes(cur);
  openSheet(`<h3>${L_('time_remap')}<button>${L_('done')}</button></h3>
   <div class="anims" id="tp">${PRESET_ORDER.map(k=>`<button class="an${cur===k?' on':''}" data-v="${k}">${ic(k==='REVERSE'||k==='SMOOTH_REVERSE'?'reverse':k==='FREEZE'?'freeze':'time_remap')}<span>${esc(L_('time_preset_'+k.toLowerCase()))}</span></button>`).join('')}</div>
   ${hasP?slider('tpv',L_('time_turn_point'),.05,1,.01,P.pv,x=>Math.round(x*100)+'%')+slider('tps',L_('time_smoothness'),0,1,.01,P.sm,x=>Math.round(x*100)+'%'):''}
   ${hasRep?slider('tpr',L_('time_repeats'),1,10,1,P.rep,x=>x):''}
   <p class="hint">${L_('time_duration')}: <b id="tpd">${fmt(clipDur(s))}</b></p>
   <div class="chips"><button class="chip" id="tpx">${esc(L_('time_remove'))}</button></div>`);
  const upd=()=>{tmCache.clear();$('tpd').textContent=fmt(clipDur(s));renderTL()};
  pick('tp',v=>{s.preset=v==='DIRECT'?null:v;s.pp=null;s.curve=null;upd();remapSheet();const o=seq().find(q=>q.c.id===s.id);seekTo(o?o.start:s.start);play()});
  const setP=k=>x=>{s.pp={...PRESET_DEF(cur),...(s.pp||{}),[k]:x};upd()};
  if(hasP){bindRange('tpv',setP('pv'),x=>Math.round(x*100)+'%');bindRange('tps',setP('sm'),x=>Math.round(x*100)+'%')}if(hasRep)bindRange('tpr',setP('rep'),x=>x);
  $('tpx').onclick=()=>{s.preset=null;s.pp=null;s.curve=null;remapSheet();renderTL()}}

/* ================= Кадрирование ================= */
function cropSheet(){const s=find(sel);if(!s)return;s.crop=s.crop||{l:0,t:0,r:0,b:0};const c=s.crop,f=v=>Math.round(v*100)+'%';
  openSheet(`<h3>${L_('crop')}<button>${L_('done')}</button></h3>${slider('cl','Слева',0,.9,.01,c.l,f)}${slider('cr','Справа',0,.9,.01,c.r,f)}${slider('ct','Сверху',0,.9,.01,c.t,f)}${slider('cb','Снизу',0,.9,.01,c.b,f)}
   <div class="chips"><button class="chip" id="cfv">${ic('flip_vertical')} ${esc(L_('flip'))} ↕</button><button class="chip" id="crs">${esc(L_('crop_reset'))}</button></div>`);
  const lim=()=>{if(c.l+c.r>.9)c.r=.9-c.l;if(c.t+c.b>.9)c.b=.9-c.t};
  bindRange('cl',v=>{c.l=v;lim()},f);bindRange('cr',v=>{c.r=v;lim()},f);bindRange('ct',v=>{c.t=v;lim()},f);bindRange('cb',v=>{c.b=v;lim()},f);
  $('cfv').onclick=()=>{s.flipV=!s.flipV};$('crs').onclick=()=>{s.crop=null;cropSheet()}}

/* ================= Соотношение сторон (как в приложении) ================= */
function ratioSheet(){openSheet(`<h3>${L_('aspect_ratio')}</h3><div class="tiles" id="rt">${RATIO_LIST.map(r=>{const [w,h]=ratioDims(r),k=24/Math.max(w,h);return`<button class="tile${S.ratio===r?' on':''}" data-v="${r}"><i style="width:${Math.max(6,w*k)}px;height:${Math.max(6,h*k)}px"></i>${r==='orig'?esc(L_('aspect_ratio_original')):r}</button>`}).join('')}</div>`);
  pick('rt',v=>{commit(()=>{S.ratio=v;$('ratio').value=v;setRatio()})})}
