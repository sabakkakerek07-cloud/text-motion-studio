
/* ================= Видео, которое этот браузер не может показать =================
   Частый случай: ролик с iPhone в HEVC/H.265 (часто 10-бит HDR) открыт в Chrome/Edge на ноутбуке — звук идёт, картинка чёрная.
   Проверяем: нет размера кадра, либо кадр совсем чёрный и кодек HEVC/Dolby Vision. Тогда перекодируем ролик в H.264 прямо в браузере
   (ffmpeg.wasm, файлы лежат рядом с сайтом) и подменяем исходник — дальше он работает везде, экспорт тоже из него. */
async function probeCodec(file){try{const mp=MP4Box.createFile();let info=null;mp.onReady=i=>info=i;mp.onError=()=>{};
  let off=0;const CH=1<<21,LIM=Math.min(file.size,96<<20);while(!info&&off<LIM){const b=await file.slice(off,off+CH).arrayBuffer();b.fileStart=off;const nx=mp.appendBuffer(b);off=nx&&nx>off?nx:off+b.byteLength}
  if(!info&&file.size>LIM){const st=file.size-(8<<20),b=await file.slice(st).arrayBuffer();b.fileStart=st;mp.appendBuffer(b)}
  return info?.videoTracks?.[0]?.codec||''}catch(e){return''}}
function frameIsBlack(el){try{const c=document.createElement('canvas');c.width=24;c.height=24;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(el,0,0,24,24);
  const d=g.getImageData(0,0,24,24).data;let mx=0;for(let i=0;i<d.length;i+=4)mx=Math.max(mx,d[i],d[i+1],d[i+2]);return mx<6}catch(e){return false}}
const convDone=new Set();
async function picCheck(m){if(m.kind!=='video'||m.base||!m.file||convDone.has(m.file)){m.checked=true;return}
  try{await picCheck2(m)}finally{m.checked=true}}
async function picCheck2(m){let bad=!m.el.videoWidth;
  if(!bad){const el=document.createElement('video');el.muted=true;el.playsInline=true;el.preload='auto';el.src=m.url;
    try{await new Promise((ok,no)=>{el.onloadeddata=ok;el.onerror=no;setTimeout(ok,4000)});el.currentTime=Math.min(1,(el.duration||2)/2);
      await new Promise(ok=>{el.onseeked=ok;setTimeout(ok,3000)});
      // чёрными должны быть все три пробы (25/50/75%) — иначе это просто тёмный кадр, а не «браузер не видит картинку»
      let black=frameIsBlack(el);for(const f of [.25,.75]){if(!black)break;el.currentTime=(el.duration||2)*f;await new Promise(ok=>{el.onseeked=ok;setTimeout(ok,3000)});black=frameIsBlack(el)}
      if(black){const codec=await probeCodec(m.file);bad=/^(hvc1|hev1|dvh1|dvhe)/i.test(codec)}}catch(e){}
    el.removeAttribute('src');el.load()}
  if(!bad)return;convDone.add(m.file);m.converting=true;try{await convertForBrowser(m)}finally{m.converting=false}}
let FF=null;
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('не загрузился '+src));document.head.appendChild(s)})}
async function loadFF(){if(FF)return FF;const base=new URL('ffmpeg/',location.href).href;
  if(!window.FFmpegWASM)await loadScript(base+'ffmpeg.js');const ff=new FFmpegWASM.FFmpeg();
  await ff.load({coreURL:base+'ffmpeg-core.js',wasmURL:base+'ffmpeg-core.wasm'});return FF=ff}
async function convertForBrowser(m){const id=Object.keys(media).find(k=>media[k]===m);
  showOvl('Делаю видео совместимым','Этот браузер не показывает картинку ролика (кодек HEVC/H.265 с iPhone). Перекодирую его в H.264 — один раз, дальше работает везде. Страницу не закрывайте.');
  let cancelled=false;const cl=$('cl').onclick;$('cl').onclick=()=>{cancelled=true;try{FF?.terminate();FF=null}catch(e){}$('ovl').classList.remove('on');$('cl').onclick=cl};
  try{$('op').textContent='Загружаю перекодировщик (≈30 МБ, один раз)…';const ff=await loadFF();if(cancelled)return;
    ff.on('progress',({progress})=>{if(progress>=0&&progress<=1)$('prog').firstChild.style.width=(progress*100)+'%'});
    $('op').textContent='Перекодирую в H.264… Это может занять примерно столько же, сколько длится ролик, или дольше.';
    const ext=(m.file.name.split('.').pop()||'mov').toLowerCase(),inN='in.'+ext;await ff.writeFile(inN,new Uint8Array(await m.file.arrayBuffer()));
    const vf='scale=trunc(iw*min(1\\,1080/min(iw\\,ih))/2)*2:trunc(ih*min(1\\,1080/min(iw\\,ih))/2)*2,format=yuv420p';
    let rc=await ff.exec(['-i',inN,'-map','0:v:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-preset','ultrafast','-crf','20','-c:a','copy','-movflags','+faststart','out.mp4']);
    if(rc!==0&&!cancelled)rc=await ff.exec(['-i',inN,'-map','0:v:0','-map','0:a:0?','-vf',vf,'-c:v','libx264','-preset','ultrafast','-crf','20','-c:a','aac','-b:a','160k','-movflags','+faststart','out.mp4']);
    if(cancelled)return;if(rc!==0)throw new Error('ffmpeg код '+rc);
    const data=await ff.readFile('out.mp4');try{await ff.deleteFile(inN);await ff.deleteFile('out.mp4')}catch(e){}
    const nf=new File([data],m.file.name.replace(/\.[^.]+$/,'')+'.mp4',{type:'video/mp4'});await replaceMediaFile(id,nf);
    $('ovl').classList.remove('on');toast('Готово: видео перекодировано и теперь показывается')}
  catch(e){console.warn('convert',e);if(!cancelled){$('oh').textContent='Не получилось';$('op').textContent='Не удалось перекодировать ('+String(e.message||e).slice(0,80)+'). Откройте проект в Safari или снимайте на iPhone в формате «Наиболее совместимый».';$('cl').textContent=L_('close')}}
  finally{$('cl').onclick=cl}}
/** Подменить файл медиа (и всех его копий-клипов) новым: время, клипы и настройки остаются. */
async function replaceMediaFile(id,nf){const m=media[id];if(!m)return;const url=URL.createObjectURL(nf);convDone.add(nf);
  const all=Object.keys(media).filter(k=>k===id||media[k].base===id);
  for(const k of all){const q=media[k];const el=makeEl('video',url);await new Promise(r=>{el.onloadedmetadata=r;el.onerror=r});
    try{q.el.pause();q.el.remove()}catch(e){}if(q.pel){try{q.pel.remove()}catch(e){}q.pel=null}q.orig=null;q.el=el;q.gain=null;q.url=url;q.file=nf;q.w=el.videoWidth;q.h=el.videoHeight;q._gs=null;q._ge=null;if(actx)route(q)}
  m.thumb=null;makeThumb(m);
  try{if(curProj&&db){const base=id;await tx('files','readwrite',s=>s.put(nf,curProj.id+'/'+base))}}catch(e){}
  if(typeof pxScan==='function')pxScan();sync();renderTL()}
