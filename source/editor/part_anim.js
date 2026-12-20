const loadedFonts=new Set();
function fontFamily(id){return (A.fonts.find(f=>f.id===id)||{family:'Roboto'}).family}
/* Шрифты. Основной путь — файлы woff2 с jsDelivr (Fontsource, те же Google-шрифты): работает и внутри просмотрщика Claude,
   где Google Fonts заблокированы. Подмножества latin + cyrillic + cyrillic-ext (казахские ә, ғ, қ, ң, ө, ұ, ү, һ, і — в cyrillic-ext). */
const FONT_SUBSETS=[['latin','U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
  ['cyrillic','U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],['cyrillic-ext','U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F']];
function fontsChanged(){try{sprites.forEach(s=>s.gt&&GL.del(s.gt));sprites.clear()}catch(e){}try{window.TMS?.resetFontCaches()}catch(e){}if(!playing)draw()}
function ensureFont(id,weight){const f=A.fonts.find(q=>q.id===id);if(!f||f.user)return;const fam=f.family,w=+weight||400,key=fam+w;if(loadedFonts.has(key))return;loadedFonts.add(key);
  const slug=fam.toLowerCase().replace(/[^a-z0-9]+/g,'-'),faces=[];
  for(const [sub,range] of FONT_SUBSETS)for(const st of ['normal','italic']){const ff=new FontFace(fam,`url(https://cdn.jsdelivr.net/fontsource/fonts/${slug}@latest/${sub}-${w}-${st}.woff2) format('woff2')`,{weight:String(w),style:st,unicodeRange:range});
    faces.push(ff.load().then(x=>{document.fonts.add(x);return 1},()=>0))}
  Promise.all(faces).then(r=>{if(r.some(Boolean))fontsChanged();else{ // запасной путь — Google Fonts (на GitHub Pages)
    const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+encodeURIComponent(fam)+':ital,wght@0,'+w+';1,'+w+'&display=swap';document.head.appendChild(l);
    l.onload=()=>document.fonts.load(`${w} 40px "${fam}"`).then(fontsChanged).catch(()=>{})}})}
/* Свой шрифт с устройства (.ttf .otf .woff .woff2): добавляется в список и хранится в браузере */
async function addUserFont(file){const name=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim()||'Мой шрифт',fam='U '+name;
  try{const ff=new FontFace(fam,await file.arrayBuffer());await ff.load();document.fonts.add(ff)}catch(e){toast('Не удалось открыть шрифт: '+file.name);return null}
  const id='USER_'+name.toUpperCase().replace(/[^A-Z0-9А-ЯЁ]+/gi,'_');if(!A.fonts.find(q=>q.id===id))A.fonts.unshift({id,family:fam,name,user:true});
  try{const d=await new Promise((ok,no)=>{const r=indexedDB.open('tracket-fonts',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=no});d.transaction('f','readwrite').objectStore('f').put(file,id)}catch(e){}
  fontsChanged();toast('Шрифт «'+name+'» добавлен');return id}
async function loadUserFonts(){try{const d=await new Promise((ok,no)=>{const r=indexedDB.open('tracket-fonts',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=no});
  const st=d.transaction('f').objectStore('f');const keys=await new Promise(ok=>{const q=st.getAllKeys();q.onsuccess=()=>ok(q.result)});
  for(const id of keys){const file=await new Promise(ok=>{const q=d.transaction('f').objectStore('f').get(id);q.onsuccess=()=>ok(q.result)});if(!file)continue;
    const name=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim(),fam='U '+name;try{const ff=new FontFace(fam,await file.arrayBuffer());await ff.load();document.fonts.add(ff);if(!A.fonts.find(q=>q.id===id))A.fonts.unshift({id,family:fam,name,user:true})}catch(e){}}
  if(keys.length)fontsChanged()}catch(e){}}
const hex=(c,a=1)=>{const n=parseInt(c.slice(1),16);return`rgba(${n>>16&255},${n>>8&255},${n&255},${a})`};
/* --- анимации: каталог из APK (id, слот, категория, длительность); движение — моя реализация --- */
const EASE={linear:t=>t,ease_in:t=>t*t*t,ease_out:t=>1-(1-t)**3,ease_in_out:t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,
  snappy:t=>1-(1-t)**5,cinematic:t=>t<.5?16*t**5:1-(-2*t+2)**5/2,spring:t=>t>=1?1:1-Math.exp(-6*t)*Math.cos(t*Math.PI*3.2)};
const back=t=>{const c=1.70158;return 1+(c+1)*(t-1)**3+c*(t-1)**2};
const bounce=t=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375};
const wob=(p,f=3,k=5)=>Math.exp(-k*p)*Math.sin(p*Math.PI*2*f);
// e — прогресс после сглаживания (0 → скрыт, 1 → на месте), p — линейный прогресс
const MOTION={
 fade:(e)=>({a:e}),slide:(e)=>({a:e,dy:(1-e)*.6}),grow:(e)=>({a:e,s:.4+.6*e}),shrink:(e)=>({a:e,s:1.6-.6*e}),
 soft_slide:(e)=>({a:e,dx:-(1-e)*.5,blur:(1-e)*14}),defocus:(e)=>({a:e,blur:(1-e)*24}),soft_zoom:(e)=>({a:e,s:1.18-.18*e,blur:(1-e)*10}),
 smear_slide:(e)=>({a:e,dx:(1-e)*.9,sx:1+(1-e)*.8,blur:(1-e)*12}),lens_rush:(e)=>({a:e,s:2.4-1.4*e,blur:(1-e)*18}),prism_focus:(e)=>({a:e,blur:(1-e)*16,s:1.06-.06*e}),mist_bloom:(e)=>({a:e,blur:(1-e)*30,s:1.1-.1*e}),
 pop:(e,p)=>({a:Math.min(1,p*3),s:Math.max(.01,back(p))}),bounce_slide:(e,p)=>({a:Math.min(1,p*4),dy:-(1-bounce(p))*1.2}),
 rubber:(e,p)=>({a:Math.min(1,p*4),sx:1+wob(p,2.5,4)*.45,sy:1-wob(p,2.5,4)*.35}),jelly:(e,p)=>({a:Math.min(1,p*4),sx:1+wob(p,3,4)*.3,sy:1+wob(p+.08,3,4)*.3,s:.6+.4*e}),
 slingshot:(e,p)=>({a:Math.min(1,p*3),dx:-(1-back(p))*1.4}),spring_hinge:(e,p)=>({a:Math.min(1,p*3),r:-90*(1-EASE.spring(p)),ox:-.5}),
 impact_rebound:(e,p)=>({a:Math.min(1,p*4),s:1+(1-bounce(p))*.9}),magnetic_dock:(e,p)=>({a:Math.min(1,p*2),dx:(1-back(p))*1.6}),
 spin:(e)=>({a:e,r:-(1-e)*180,s:.3+.7*e}),tilt:(e)=>({a:e,r:-(1-e)*25,dy:(1-e)*.3}),arc_roll:(e)=>({a:e,r:-(1-e)*120,dx:-(1-e)*.9,dy:-(1-e)*.3}),
 card_flip:(e)=>({a:e>0?1:0,sx:Math.max(.01,Math.cos((1-e)*Math.PI/2))}),swoop:(e)=>({a:e,dx:(1-e)*1.2,dy:-(1-e)*.8,r:(1-e)*30,s:.5+.5*e}),
 orbit_dock:(e)=>({a:e,dx:Math.cos(e*Math.PI)*(1-e)*1.2,dy:Math.sin(e*Math.PI)*(1-e)*.8,s:.5+.5*e}),corkscrew:(e)=>({a:e,r:-(1-e)*720,s:Math.max(.01,e)}),
 wipe:(e)=>({clip:['wipe',e]}),iris:(e)=>({clip:['iris',e]}),radial_sweep:(e)=>({clip:['radial',e]}),checker:(e)=>({clip:['checker',e]}),
 strip_cascade:(e)=>({clip:['strips',e]}),tile_wave:(e)=>({clip:['tiles',e]}),shutter_fold:(e)=>({a:e,sy:Math.max(.01,e)}),
 // циклы: t — секунды от начала цикла, d — период
 float:(t,d)=>({dy:Math.sin(t/d*Math.PI*2)*.08}),breathe:(t,d)=>({s:1+Math.sin(t/d*Math.PI*2)*.05}),
 handheld:(t)=>({dx:(Math.sin(t*1.7)+Math.sin(t*3.1)*.5)*.02,dy:(Math.sin(t*1.3)+Math.sin(t*2.7)*.5)*.02,r:Math.sin(t*1.1)*1.2}),
 focus_breath:(t,d)=>({blur:(1-Math.cos(t/d*Math.PI*2))*4}),soft_drift:(t,d)=>({dx:Math.sin(t/d*Math.PI*2)*.06,blur:2}),prism_drift:(t,d)=>({dx:Math.sin(t/d*Math.PI*2)*.04}),
 bounce:(t,d)=>({dy:-Math.abs(Math.sin(t/d*Math.PI))*.25}),squash:(t,d)=>{const k=Math.sin(t/d*Math.PI*2);return{sx:1+k*.08,sy:1-k*.08}},
 jelly_orbit:(t,d)=>({sx:1+Math.sin(t/d*Math.PI*2)*.06,sy:1+Math.cos(t/d*Math.PI*2)*.06,dx:Math.sin(t/d*Math.PI*2)*.03}),
 swing:(t,d)=>({r:Math.sin(t/d*Math.PI*2)*10}),tilt_orbit:(t,d)=>({r:Math.sin(t/d*Math.PI*2)*6,dy:Math.cos(t/d*Math.PI*2)*.05}),
 infinity_drift:(t,d)=>{const a=t/d*Math.PI*2;return{dx:Math.sin(a)*.12,dy:Math.sin(2*a)*.06}},pendulum_depth:(t,d)=>{const k=Math.sin(t/d*Math.PI*2);return{r:k*12,s:1+Math.abs(k)*.06}},
 iris_peek:(t,d)=>({clip:['iris',.55+.45*Math.abs(Math.cos(t/d*Math.PI))]}),wipe_sway:(t,d)=>({clip:['wipe',.6+.4*Math.abs(Math.cos(t/d*Math.PI))]}),venetian_pulse:(t,d)=>({clip:['strips',.5+.5*Math.abs(Math.cos(t/d*Math.PI))]}),
};
const baseId=id=>id.replace(/_(in|out|loop)$/,'');
const animName=id=>A.animNames[id]||A.str['animation_'+baseId(id)]||baseId(id).replace(/_/g,' ');
const SUPPORTED=new Set(['basic','soft','elastic','rotation','reveals']);
function animState(x,t){const st={a:1,dx:0,dy:0,s:1,sx:1,sy:1,r:0,blur:0,clip:null,ox:0};const mix=o=>{if(!o)return;st.a*=o.a??1;st.dx+=o.dx||0;st.dy+=o.dy||0;st.s*=o.s??1;st.sx*=o.sx??1;st.sy*=o.sy??1;st.r+=o.r||0;st.blur+=o.blur||0;if(o.clip)st.clip=o.clip;if(o.ox)st.ox=o.ox};
  const an=x.anim||{},rel=t-x.start;
  if(an.loop){const f=MOTION[baseId(an.loop.id)];if(f)mix(f(rel,an.loop.dur))}
  if(an.entrance&&rel<an.entrance.dur){const p=Math.max(0,rel/an.entrance.dur),f=MOTION[baseId(an.entrance.id)];if(f)mix(f((EASE[an.entrance.ease]||EASE.ease_out)(p),p))}
  if(an.exit){const left=x.start+x.dur-t;if(left<an.exit.dur){const p=Math.max(0,left/an.exit.dur),f=MOTION[baseId(an.exit.id)];if(f)mix(f((EASE[an.exit.ease]||EASE.ease_out)(p),p))}}
  return st}
function clipPath(g,c,w,h){const [k,v]=c;g.beginPath();
  if(k==='wipe')g.rect(-w/2,-h/2,w*v,h);
  else if(k==='iris'){g.arc(0,0,Math.hypot(w,h)/2*v,0,Math.PI*2)}
  else if(k==='radial'){g.moveTo(0,0);g.arc(0,0,Math.hypot(w,h),-Math.PI/2,-Math.PI/2+Math.PI*2*v);g.closePath()}
  else if(k==='checker'||k==='tiles'){const n=6,cw=w/n,rows=Math.ceil(h/cw);for(let i=0;i<n;i++)for(let j=0;j<rows;j++){const d=k==='checker'?((i+j)%2)*.5:(i+j)/(n+rows),q=Math.min(1,Math.max(0,(v-d*.5)/.5));if(q>0)g.rect(-w/2+i*cw+cw*(1-q)/2,-h/2+j*cw+cw*(1-q)/2,cw*q,cw*q)}}
  else if(k==='strips'){const n=8,sh=h/n;for(let i=0;i<n;i++){const q=Math.min(1,Math.max(0,(v*1.6-i/n*.6)));g.rect(-w/2,-h/2+i*sh,w*q,sh)}}
  g.clip()}
