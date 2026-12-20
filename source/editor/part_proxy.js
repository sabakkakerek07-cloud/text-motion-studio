
/* ================= Предпросмотр и прокси — из APK =================
   qph  «Настройки предпросмотра»: фон предпросмотра, разрешение предпросмотра (Resolution: 480p/720p/1080p/2/4K), прокси-файлы.
   tu8.a defaultPreviewResolution: 1080p на сильных устройствах, иначе 720p.
   processing/proxy: ProxyTranscodeRequest — короткая сторона = разрешение прокси, fps = как у исходника,
   битрейт = clamp(w*h*4, 1 Мбит, 8 Мбит), ключевой кадр каждые 0.5 с (быстрая перемотка); ij8: прокси только если
   разрешение прокси ≤ короткой стороны исходника; при экспорте всегда берутся исходные файлы. */
const PREV=(()=>{let s=null;try{s=JSON.parse(localStorage.getItem('tk-prev')||'null')}catch(e){}
  const strong=(navigator.hardwareConcurrency||4)>=8&&!matchMedia('(pointer:coarse)').matches;
  return{res:strong?1080:720,fps:0,bg:'surroundings',...(s||{})}})();
const savePrev=()=>{try{localStorage.setItem('tk-prev',JSON.stringify(PREV))}catch(e){}};
const RES_LIST=[[480,'480p'],[720,'720p'],[1080,'1080p'],[2160,'2/4K']];
/** Размер холста предпросмотра: пропорции проекта, короткая сторона = выбранному разрешению. */
function previewDims(r=S.ratio){const [w,h]=ratioDims(r),k=PREV.res/Math.min(w,h);return[Math.round(w*k/2)*2,Math.round(h*k/2)*2]}
/* Шахматный фон предпросмотра (bg_checkerboard.webp / bg_checkerboard_dark.webp из APK: клетки #FFF/#E0E0E0 и #464646/#343434) */
let bgCache=null;
function previewBg(W,H){if(PREV.bg==='surroundings'||exporting)return null;const k=W+'x'+H+PREV.bg;if(bgCache?.k===k)return bgCache.c;
  const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),d=PREV.bg==='dark',n=Math.max(8,Math.round(W/20));
  g.fillStyle=d?'#464646':'#ffffff';g.fillRect(0,0,W,H);g.fillStyle=d?'#343434':'#e0e0e0';for(let y=0;y*n<H;y++)for(let x=0;x*n<W;x++)if((x+y)%2)g.fillRect(x*n,y*n,n,n);
  if(bgCache?.t&&GL.on)GL.del(bgCache.t);bgCache={k,c,t:null};return c}

/* ---------- Прокси ---------- */
const PX=(()=>{let s=null;try{s=JSON.parse(localStorage.getItem('tk-proxy')||'null')}catch(e){}return{on:true,res:0,...(s||{}),items:{},queue:[],busy:false,hold:false,dirty:false}})();
const savePx=()=>{try{localStorage.setItem('tk-proxy',JSON.stringify({on:PX.on,res:PX.res}))}catch(e){}};
const pxRes=()=>PX.res||720;           // «Авто» — 720p
const pxCanRT=()=>!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
const pxCan=()=>typeof VideoDecoder!=='undefined'&&typeof VideoEncoder!=='undefined'&&typeof MP4Box!=='undefined'&&typeof Mp4Muxer!=='undefined';
function pxKey(m){const f=m?.file;return f?['v2',f.name,f.size,f.lastModified,pxRes(),PREV.fps||0].join('|'):null}
const baseM=id=>media[media[id]?.base||id];
function pxEligible(m){const w=m?.w||m?.el?.videoWidth,h=m?.h||m?.el?.videoHeight;return m?.kind==='video'&&m.file&&m.checked&&!m.converting&&m.el?.videoWidth&&w&&Math.min(w,h)>=pxRes()}
/** Новые видео → ищем готовый прокси в кэше, иначе ставим в очередь (как ProxyRequest.isAutomatic в APK). */
async function pxScan(){if(!pxCan())return;for(const id in media){const m=media[id];if(m.base||m.kind!=='video'||!m.file||!m.checked||m.converting)continue;const k=pxKey(m);if(!k||PX.items[k])continue;
    const it=PX.items[k]={key:k,id,st:'none',p:0,name:m.name,url:null,size:0};
    const b=await pxLoad(k);if(b){it.url=URL.createObjectURL(b);it.size=b.size;it.st='ready';pxApply();pxRefresh();continue}
    if(PX.on&&pxEligible(m)){it.st='queued';PX.queue.push(it)}}
  pxPump()}
setInterval(()=>{if(!exporting)pxScan()},1500);
/* старые прокси (сделанные записью в реальном времени) удаляем из кэша */
setTimeout(()=>{try{const q=db?.transaction('proxies','readwrite').objectStore('proxies').openCursor();if(q)q.onsuccess=()=>{const c=q.result;if(!c)return;if(!String(c.key).startsWith('v2|'))c.delete();c.continue()}}catch(e){}},4000);
setInterval(()=>{if(PX.hold&&!exporting)pxHold(false)},300);
async function pxPump(){if(PX.busy)return;const it=PX.queue.shift();if(!it)return;PX.busy=true;
  try{if(it.st==='queued'){const m=media[it.id];if(m){
      // только точный путь (покадровый, WebCodecs). Запись в реальном времени давала рывки и рассинхрон звука — её больше не используем.
      if(!pxCan())throw new Error('браузер не умеет WebCodecs');await pxGen(it,m)}}}
  catch(e){console.warn('proxy',e);if(it.st!=='none')it.st=it.cancel?'none':'failed';it.err=String(e.message||e)+(it.err1&&it.err1!==String(e.message||e)?' / '+it.err1:'')}
  finally{PX.busy=false;it.cancel=false;pxRefresh();pxPump()}}
/** Подменяем видео-элементы на прокси (или обратно). Время, громкость, звук — общие. */
function pxApply(){if(playing){PX.dirty=true;return}PX.dirty=false;
  for(const id in media){const m=media[id];if(m.kind!=='video')continue;const it=PX.items[pxKey(baseM(id))],use=PX.on&&!PX.hold&&it?.st==='ready';
    if(use){if(!m.orig)m.orig=m.el;if(!m.pel||m.pel._url!==it.url){if(m.pel){m.pel.pause();m.pel.remove()}m.pel=makeEl('video',it.url);m.pel._url=it.url;if(actx)routeEl(m,m.pel)}
      if(m.el!==m.pel){const t=m.orig.currentTime;m.orig.pause();m.pel.currentTime=t;m.el=m.pel;m._gs=null}}
    else if(m.orig&&m.el!==m.orig){const t=m.el.currentTime;m.el.pause();m.orig.currentTime=t;m.el=m.orig;m._gs=null}}
  if(!playing)sync()}
/** Экспорт — только из исходников (APK: «при экспорте используются исходные файлы»). */
function pxHold(on){PX.hold=on;pxApply()}

/* --- генерация: mp4box (разбор файла) → VideoDecoder → уменьшение (с учётом поворота) → VideoEncoder H.264 → Mp4Muxer; звук AAC копируется без перекодирования --- */
function pxDesc(trak){for(const e of trak.mdia.minf.stbl.stsd.entries){const b=e.avcC||e.hvcC||e.vpcC||e.av1C;if(b){const s=new DataStream(undefined,0,DataStream.BIG_ENDIAN);b.write(s);return new Uint8Array(s.buffer,8)}}return undefined}
function pxAsc(trak){try{const e=trak.mdia.minf.stbl.stsd.entries[0].esds;return e.esd.descs[0].descs[0].data}catch(x){return null}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function pxGen(it,m){it.st='gen';it.p=0;pxRefresh();const file=m.file,R=pxRes();
  const mp=MP4Box.createFile();let info=null,perr=null;mp.onReady=i=>info=i;mp.onError=e=>perr=e;
  let off=0;const CH=1<<21;const feed=async()=>{const b=await file.slice(off,off+CH).arrayBuffer();b.fileStart=off;off+=b.byteLength;mp.appendBuffer(b);if(off>=file.size)mp.flush()};
  while(!info&&!perr&&off<file.size)await feed();
  if(!info)throw new Error(perr||'формат не поддерживается');
  const vt=info.videoTracks[0],at=info.audioTracks[0];if(!vt)throw new Error('нет видео');
  const mx=vt.matrix||[65536,0,0,0,65536,0],rot=((Math.round(Math.atan2(mx[1],mx[0])*180/Math.PI/90)*90)%360+360)%360;
  const sw=vt.video.width,sh=vt.video.height,[dw,dh]=rot%180?[sh,sw]:[sw,sh],k=Math.min(1,R/Math.min(dw,dh));
  const ow=Math.max(2,Math.round(dw*k/2)*2),oh=Math.max(2,Math.round(dh*k/2)*2);
  const srcFps=vt.nb_samples/Math.max(.001,vt.duration/vt.timescale),fps=Math.max(1,Math.round(PREV.fps?Math.min(srcFps,PREV.fps):srcFps));
  const aac=at&&/^mp4a/.test(at.codec)?pxAsc(mp.getTrackById(at.id)):null;
  if(at&&!aac)throw new Error('звук не AAC');
  const dcfg={codec:vt.codec.startsWith('avc1')||vt.codec.startsWith('hvc1')||vt.codec.startsWith('hev1')?vt.codec:vt.codec,codedWidth:sw,codedHeight:sh,description:pxDesc(mp.getTrackById(vt.id))};
  if(!(await VideoDecoder.isConfigSupported(dcfg).catch(()=>({}))).supported)throw new Error('кодек '+vt.codec);
  const bitrate=Math.min(8e6,Math.max(1e6,ow*oh*4));let ecfg=null;
  for(const c of ['avc1.42E01F','avc1.4D401F','avc1.640028','avc1.42E028','avc1.640033']){const cf={codec:c,width:ow,height:oh,bitrate,framerate:fps};try{if((await VideoEncoder.isConfigSupported(cf)).supported){ecfg=cf;break}}catch(e){}}
  if(!ecfg)throw new Error('нет кодировщика H.264');
  const muxer=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:ow,height:oh,frameRate:fps},
    ...(aac?{audio:{codec:'aac',numberOfChannels:at.audio.channel_count,sampleRate:at.audio.sample_rate}}:{}),fastStart:'in-memory',firstTimestampBehavior:'offset'});
  let err=null,lastKey=-1e12,nextTs=-1e12,firstA=true;const step=1e6/fps;
  const oc=Object.assign(document.createElement('canvas'),{width:ow,height:oh}),g=oc.getContext('2d');
  const enc=new VideoEncoder({output:(c,md)=>muxer.addVideoChunk(c,md),error:e=>err=e});enc.configure(ecfg);
  const dec=new VideoDecoder({error:e=>err=e,output:fr=>{try{const ts=fr.timestamp;
      if(fps<srcFps-.5&&ts<nextTs-step*.4)return;nextTs=Math.max(nextTs+step,ts);
      g.setTransform(1,0,0,1,0,0);g.translate(ow/2,oh/2);g.rotate(rot*Math.PI/180);const[a,b]=rot%180?[oh,ow]:[ow,oh];g.drawImage(fr,-a/2,-b/2,a,b);
      const vf=new VideoFrame(oc,{timestamp:ts,duration:Math.round(step)}),key=ts-lastKey>=5e5;if(key)lastKey=ts;enc.encode(vf,{keyFrame:key});vf.close()}finally{fr.close()}}});
  dec.configure(dcfg);
  mp.onSamples=(id,user,ss)=>{for(const s of ss){const ts=Math.round(s.cts*1e6/s.timescale),du=Math.round(s.duration*1e6/s.timescale);
      if(user==='v')dec.decode(new EncodedVideoChunk({type:s.is_sync?'key':'delta',timestamp:ts,duration:du,data:s.data}));
      else{muxer.addAudioChunkRaw(s.data,'key',ts,du,firstA?{decoderConfig:{codec:at.codec,numberOfChannels:at.audio.channel_count,sampleRate:at.audio.sample_rate,description:aac}}:undefined);firstA=false}}
    if(ss.length)mp.releaseUsedSamples(id,ss[ss.length-1].number+1)};
  mp.setExtractionOptions(vt.id,'v',{nbSamples:30});if(aac)mp.setExtractionOptions(at.id,'a',{nbSamples:100});mp.start();
  const busy=()=>dec.decodeQueueSize>12||enc.encodeQueueSize>6;
  while(off<file.size){if(it.cancel)throw new Error('cancel');if(err)throw err;while(busy()){await sleep(8);if(err)throw err;if(it.cancel)throw new Error('cancel')}
    await feed();it.p=off/file.size*.97;pxProg(it)}
  mp.flush();await dec.flush();await enc.flush();if(err)throw err;dec.close();enc.close();muxer.finalize();
  const blob=new Blob([muxer.target.buffer],{type:'video/mp4'});it.url=URL.createObjectURL(blob);it.size=blob.size;it.p=1;it.st='ready';
  pxSave(it.key,blob);pxApply();pxRefresh()}

/* --- запасной путь (браузер без WebCodecs или он отказал): исходник проигрывается и записывается уменьшенным,
       в реальном времени (MediaRecorder). Нужен только для плавного монтажа; экспорт всё равно из исходника. --- */
async function pxGenRT(it,m){const mt=['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1,mp4a','video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported?.(x));
  if(!mt)throw new Error(it.err1||'нет записи видео');ensureAudio();
  const R=pxRes(),w0=m.w||m.el.videoWidth,h0=m.h||m.el.videoHeight,k=Math.min(1,R/Math.min(w0,h0)),ow=Math.max(2,Math.round(w0*k/2)*2),oh=Math.max(2,Math.round(h0*k/2)*2);
  const c=document.createElement('canvas');c.width=ow;c.height=oh;const g=c.getContext('2d');const v=makeEl('video',m.url);v.muted=false;
  await new Promise((ok,no)=>{if(v.readyState>=1)ok();else{v.onloadedmetadata=ok;v.onerror=()=>no(new Error('видео не открылось'))}});
  const fps=Math.round(PREV.fps||30),vs=c.captureStream(fps),tracks=[...vs.getVideoTracks()];
  if(actx){try{const s=actx.createMediaElementSource(v),d=actx.createMediaStreamDestination();s.connect(d);tracks.push(...d.stream.getAudioTracks())}catch(e){}}
  const rec=new MediaRecorder(new MediaStream(tracks),{mimeType:mt,videoBitsPerSecond:Math.min(8e6,Math.max(1e6,ow*oh*4))}),parts=[];rec.ondataavailable=e=>e.data.size&&parts.push(e.data);
  const stopped=new Promise(r=>rec.onstop=r);let alive=true;
  const paint=()=>{if(!alive)return;g.drawImage(v,0,0,ow,oh);it.p=Math.min(.99,v.currentTime/(v.duration||1));pxProg(it);
    'requestVideoFrameCallback' in v?v.requestVideoFrameCallback(paint):requestAnimationFrame(paint)};
  v.currentTime=0;await new Promise(r=>v.readyState>=2?r():v.addEventListener('loadeddata',r,{once:true}));g.drawImage(v,0,0,ow,oh);
  rec.start(500);try{await v.play()}catch(e){alive=false;rec.stop();v.remove();throw new Error('браузер не дал запустить видео — нажмите «Повторить»')}paint();
  await new Promise(r=>{v.onended=r;const iv=setInterval(()=>{if(it.cancel){clearInterval(iv);r()}},200);v.addEventListener('ended',()=>clearInterval(iv),{once:true})});
  alive=false;v.pause();rec.stop();await stopped;v.remove();if(it.cancel)throw new Error('cancel');
  const blob=new Blob(parts,{type:mt.split(';')[0]});it.url=URL.createObjectURL(blob);it.size=blob.size;it.p=1;it.st='ready';it.err='';pxSave(it.key,blob);pxApply();pxRefresh()}

/* --- кэш прокси в IndexedDB (store «proxies») --- */
function pxLoad(k){return db?new Promise(r=>{try{const q=db.transaction('proxies').objectStore('proxies').get(k);q.onsuccess=()=>r(q.result||null);q.onerror=()=>r(null)}catch(e){r(null)}}):Promise.resolve(null)}
function pxSave(k,b){try{db?.transaction('proxies','readwrite').objectStore('proxies').put(b,k)}catch(e){}}
function pxClear(){try{db?.transaction('proxies','readwrite').objectStore('proxies').clear()}catch(e){}
  for(const k in PX.items){const it=PX.items[k];if(it.st==='gen')it.cancel=true;if(it.url)URL.revokeObjectURL(it.url)}PX.items={};PX.queue=[];pxApply();pxRefresh()}
function pxCacheSize(cb){if(!db)return cb(0);let n=0;try{const q=db.transaction('proxies').objectStore('proxies').openCursor();q.onsuccess=()=>{const c=q.result;if(c){n+=c.value?.size||0;c.continue()}else cb(n)};q.onerror=()=>cb(n)}catch(e){cb(0)}}
const fmtB=n=>n>1<<30?(n/(1<<30)).toFixed(1)+' ГБ':n>1<<20?(n/(1<<20)).toFixed(1)+' МБ':Math.round(n/1024)+' КБ';

/* --- «Настройки предпросмотра» (APK qph) --- */
function pxStatus(it){return L_({queued:'proxy_status_queued',gen:'proxy_status_generating',ready:PX.on?'proxy_status_ready':'proxy_status_disabled',failed:'proxy_status_failed',none:'proxy_status_generate',off:'proxy_status_disabled'}[it.st]||'proxy_status_generate')}
function pxAction(it){return it.st==='gen'||it.st==='queued'?['cancel','cancel','px-cancel']:it.st==='ready'?['visibility_off','proxy_disable','px-off']:it.st==='off'?['visibility','proxy_enable','px-on']:it.st==='failed'?['update','retry','px-gen']:['bolt','proxy_generate','px-gen']}
function pxCards(){const vids=Object.keys(media).filter(id=>!media[id].base&&media[id].kind==='video'&&media[id].file);
  if(!vids.length)return`<p class="hint">${esc(L_('proxy_generation_description'))}</p>`;
  return vids.map(id=>{const m=media[id],k=pxKey(m),it=PX.items[k]||{key:k,id,st:'none',p:0};const [ai,al,act]=pxAction(it);
    return`<div class="pxc" data-k="${esc(k)}" style="background-image:url('${m.thumb||''}')"><span class="pxs">${esc(pxStatus(it))}${it.st==='gen'?' '+Math.round(it.p*100)+'%':''}</span>
      <button class="pxa" data-act="${act}" title="${esc(L_(al))}">${ic(ai)}</button>
      <div class="pxn"><b>${esc(m.name)}</b><small>${m.w||m.el.videoWidth}×${m.h||m.el.videoHeight}${it.size?' · '+fmtB(it.size):''}</small>${it.st==='failed'&&it.err?`<small style="color:#F2B8B5">${esc(it.err.slice(0,80))}</small>`:''}</div>
      ${it.st==='gen'?`<i class="pxp" style="width:${it.p*100}%"></i>`:''}</div>`}).join('')}
function pxProg(it){const c=document.querySelector(`.pxc[data-k="${CSS.escape(it.key)}"]`);if(!c)return;const s=c.querySelector('.pxs'),p=c.querySelector('.pxp');if(s)s.textContent=pxStatus(it)+' '+Math.round(it.p*100)+'%';if(p)p.style.width=it.p*100+'%';else pxRefresh()}
function pxRefresh(){const box=document.getElementById('pxcards');if(box)box.innerHTML=pxCards();const cs=document.getElementById('pxcs');if(cs)pxCacheSize(n=>cs.textContent=L_('proxy_cache_size_title').replace('%1$s',fmtB(n)))}
function viewSheet(){const chip=(id,v,lab,on)=>`<button class="chip${on?' on':''}" data-g="${id}" data-v="${v}">${esc(lab)}</button>`;
  openSheet(`<h3>${L_('preview_settings')}<button>${L_('done')}</button></h3>
   <div class="row wide"><label>${L_('preview_background')}</label></div>
   <div class="chips">${[['dark','preview_background_dark_checkerboard'],['light','preview_background_light_checkerboard'],['surroundings','preview_background_surroundings']].map(([v,k])=>chip('bg',v,L_(k),PREV.bg===v)).join('')}</div>
   <div class="row wide"><label>${L_('preview_resolution')}</label></div><p class="hint" style="margin:0 0 8px">${esc(L_('preview_resolution_info'))}</p>
   <div class="chips g4">${RES_LIST.map(([v,l])=>chip('res',v,l,PREV.res===v)).join('')}</div>
   <div class="row wide"><label>Частота кадров предпросмотра</label></div><p class="hint" style="margin:0 0 8px">Только для монтажа: экспорт идёт с частотой, выбранной при экспорте.</p>
   <div class="chips g4">${[[0,'Исходная'],[30,'30'],[24,'24'],[15,'15']].map(([v,l])=>chip('fps',v,l,PREV.fps===v)).join('')}</div>
   <div class="row wide"><label>${L_('proxy_files')}</label><button class="chip${PX.on?' on':''}" id="pxOn" style="margin-left:auto">${esc(L_(PX.on?'proxy_disable':'proxy_enable'))}</button></div>
   <p class="hint" style="margin:0 0 8px">${esc(L_('proxy_settings_info'))}</p>
   ${pxCan()||pxCanRT()?'':`<p class="hint" style="color:#F2B8B5">Этот браузер не умеет создавать прокси (нет WebCodecs). Обновите браузер.</p>`}
   <div class="row wide"><label>${L_('proxy_resolution')}</label></div>
   <div class="chips g4">${[[0,L_('proxy_resolution_auto')],[480,'480p'],[720,'720p'],[1080,'1080p']].map(([v,l])=>chip('pxr',v,l,PX.res===v)).join('')}</div>
   <div class="pxcards" id="pxcards">${pxCards()}</div>
   <div class="row"><label id="pxcs">${esc(L_('proxy_cache_size_title').replace('%1$s','…'))}</label></div><p class="hint" style="margin:0 0 8px">${esc(L_('proxy_cache_size_subtitle'))}</p>
   <div class="chips"><button class="chip" id="pxClr">${esc(L_('proxy_cache_clear'))}</button></div>`);
  pxRefresh();
  sh.querySelector('h3 button').onclick=closeSheet;
  sh.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{const g=b.dataset.g,v=g==='bg'?b.dataset.v:+b.dataset.v;
    if(g==='bg'){PREV.bg=v;previewChecker=v!=='surroundings'}
    else if(g==='res'){PREV.res=v;setRatio()}
    else if(g==='fps'){PREV.fps=v}
    else if(g==='pxr'){PX.res=v;savePx();pxApply()}
    savePrev();if(g==='fps'||g==='pxr'){pxScan().then(pxApply)}viewSheet()});
  $('pxOn').onclick=()=>{PX.on=!PX.on;savePx();if(PX.on)pxScan();pxApply();viewSheet()};
  $('pxClr').onclick=()=>{pxClear();pxScan();viewSheet()};
  $('pxcards').onclick=e=>{const b=e.target.closest('.pxa'),c=e.target.closest('.pxc');if(!b||!c)return;const k=c.dataset.k;
    let it=PX.items[k];if(!it){const id=Object.keys(media).find(i=>pxKey(media[i])===k);it=PX.items[k]={key:k,id,st:'none',p:0}}
    const a=b.dataset.act;
    if(a==='px-cancel'){if(it.st==='queued'){PX.queue=PX.queue.filter(q=>q!==it);it.st='none'}else it.cancel=true}
    else if(a==='px-off'){it.st='off';pxApply()}
    else if(a==='px-on'){it.st=it.url?'ready':'none';pxApply()}
    else if(a==='px-gen'){if(!pxCan())return toast('Этот браузер не умеет создавать прокси');it.st='queued';PX.queue.push(it);pxPump()}
    pxRefresh()}}
