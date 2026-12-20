
/* ================= Маркеры и авто-биты (MarkerColor, режимы и частота — из APK) ================= */
const MCOL={RED:'#ff3b30',ORANGE:'#ff9500',GREEN:'#34c759',BLUE:'#007aff',PURPLE:'#af52de',CYAN:'#32ade6',PINK:'#ff2d55'};
let markerColor='RED';const BEAT={mode:'beats',freq:'normal',src:'project'};
function markerSheet(){const srcName={project:'beats_source_project',music:'beats_source_mode_music',sequence:'beats_source_mode_sequence'};
  openSheet(`<h3>${L_('markers')}<button>${L_('done')}</button></h3>
  <div class="mrow"><button id="mPrev" title="${esc(L_('markers_previous'))}">${ic('chevron_left')}</button><button class="mid" id="mAdd">${ic('marker')}${esc(L_('markers_add'))}</button><button id="mNext" title="${esc(L_('markers_next'))}">${ic('chevron_right')}</button></div>
  <div class="colors" id="mc"><button class="clr" id="mClr" title="${esc(L_('markers_reset_color'))}">${ic('restart')}</button>${Object.entries(MCOL).map(([k,c])=>`<button class="${k===markerColor?'on':''}" data-v="${k}" style="background:${c}" title="${k}"></button>`).join('')}</div>
  <div class="ab"><div><b>${esc(L_('beats_auto'))}</b><small id="bsrc">${esc(L_('beats_source'))} · ${esc(L_(srcName[BEAT.src]))} ›</small></div><button class="chip" id="bGo">${esc(L_('beats_generate'))}</button></div>
  <div class="row"><label>${L_('beats_mode')}</label><div class="tabs" style="margin:0">${chips('bm',[['beats','beats_mode_beats'],['hits','beats_mode_hits'],['bass','beats_mode_bass'],['highs','beats_mode_highs'],['melody','beats_mode_melody'],['sections','beats_mode_sections']].map(([k,s])=>[k,L_(s)]),BEAT.mode).replace('class="chips"','class="chips" style="flex-wrap:nowrap"')}</div></div>
  <div class="row"><label>${L_('beats_frequency')}</label><div class="tabs" style="margin:0">${chips('bf',[['rare','beats_freq_rare'],['normal','beats_freq_normal'],['dense','beats_freq_dense'],['max','beats_freq_max']].map(([k,s])=>[k,L_(s)]),BEAT.freq).replace('class="chips"','class="chips" style="flex-wrap:nowrap"')}</div></div>
  <p class="hint">${esc(L_('markers_info_intro'))}</p>`);
  pick('mc',v=>{markerColor=v;const m=S.markers.find(m=>Math.abs(m.t-T)<1/30);if(m){m.color=v;renderTL()}});
  pick('bm',v=>BEAT.mode=v);pick('bf',v=>BEAT.freq=v);
  $('bsrc').onclick=()=>{const o=['project','music','sequence'];BEAT.src=o[(o.indexOf(BEAT.src)+1)%3];$('bsrc').textContent=`${L_('beats_source')} · ${L_(srcName[BEAT.src])} ›`};
  $('mAdd').onclick=()=>{if(!S.markers.some(m=>Math.abs(m.t-T)<1/30)){S.markers.push({t:T,color:markerColor,kind:'manual'});S.markers.sort((a,b)=>a.t-b.t);renderTL()}else{const i=S.markers.findIndex(m=>Math.abs(m.t-T)<1/30);S.markers.splice(i,1);renderTL()}};
  $('mClr').onclick=e=>{e.stopPropagation();S.markers=S.markers.filter(m=>m.color!==markerColor);renderTL()};
  $('mPrev').onclick=()=>{const m=[...S.markers].reverse().find(m=>m.t<T-1/60);m?seekTo(m.t):toast(L_('markers_none_before'))};
  $('mNext').onclick=()=>{const m=S.markers.find(m=>m.t>T+1/60);m?seekTo(m.t):toast(L_('markers_none_after'))};
  $('bGo').onclick=genBeats}
/* --- анализ звука --- */
/** Звук файла в PCM. Сначала decodeAudioData; если браузер не справился (большой .MOV с iPhone и т. п.) —
    разбираем контейнер mp4box и декодируем дорожку AudioDecoder'ом (WebCodecs). */
async function decodeOf(m){if(m.buf)return m.buf;const base=m.base?media[m.base]:m;if(base?.buf)return m.buf=base.buf;const f=m.file||base?.file;if(!f)return null;ensureAudio();
  // большой файл целиком в память на iPhone не влезет — сначала потоковый разбор (mp4box + AudioDecoder)
  if(f.size>150*1048576&&window.AudioDecoder)try{m.buf=await demuxAudio(f)}catch(e){m.buf=null}
  if(!m.buf)try{m.buf=await (actx||new AudioContext()).decodeAudioData(await f.arrayBuffer())}catch(e){console.warn('decodeAudioData',e);m.buf=null}
  if(!m.buf)try{m.buf=await demuxAudio(f)}catch(e){console.warn('demuxAudio',e);m.buf=null}
  if(base&&m.buf)base.buf=m.buf;return m.buf}
async function demuxAudio(file){if(!window.AudioDecoder||typeof MP4Box==='undefined')return null;
  const mp=MP4Box.createFile();let at=null,err=null,dec=null,ch=2,sr=48000,ready=false;const pcm=[];
  mp.onError=e=>err=e;
  mp.onReady=i=>{ready=true;at=i.audioTracks[0];if(!at)return;ch=at.audio.channel_count;sr=at.audio.sample_rate;const asc=pxAsc(mp.getTrackById(at.id));
    dec=new AudioDecoder({output:d=>{const n=d.numberOfFrames,c=[];for(let k=0;k<d.numberOfChannels;k++){const a=new Float32Array(n);d.copyTo(a,{planeIndex:k,format:'f32-planar'});c.push(a)}pcm.push(c);d.close()},error:e=>err=e});
    dec.configure({codec:at.codec,sampleRate:sr,numberOfChannels:ch,...(asc?{description:asc}:{})});mp.setExtractionOptions(at.id,null,{nbSamples:200});mp.start()};
  mp.onSamples=(id,u,ss)=>{for(const s of ss)dec.decode(new EncodedAudioChunk({type:'key',timestamp:Math.round(s.cts*1e6/s.timescale),duration:Math.round(s.duration*1e6/s.timescale),data:s.data}));if(ss.length)mp.releaseUsedSamples(id,ss[ss.length-1].number+1)};
  let off=0;const CH=1<<22;while(off<file.size){const b=await file.slice(off,off+CH).arrayBuffer();b.fileStart=off;off+=b.byteLength;mp.appendBuffer(b);if(err)throw err;if(ready&&!at)return null;if(dec)while(dec.decodeQueueSize>50)await new Promise(r=>setTimeout(r,5))}
  mp.flush();if(!dec)return null;await dec.flush();dec.close();if(err)throw err;
  const len=pcm.reduce((s,c)=>s+c[0].length,0);if(!len)return null;const out=new AudioBuffer({length:len,numberOfChannels:Math.max(1,ch),sampleRate:sr});
  for(let k=0;k<out.numberOfChannels;k++){const dst=out.getChannelData(k);let p=0;for(const c of pcm){dst.set(c[Math.min(k,c.length-1)],p);p+=c[0].length}}return out}
async function analysisMix(src,sr){const dur=total();if(dur<=0)return null;const oc=new OfflineAudioContext(1,Math.ceil(dur*sr),sr);let n=0;
  const put=async(m,start,len,inT,rate,vol)=>{const b=await decodeOf(m);if(!b||len<=0)return;const s=oc.createBufferSource(),g=oc.createGain();s.buffer=b;s.playbackRate.value=rate;g.gain.value=vol;s.connect(g);g.connect(oc.destination);s.start(start,inT,len*rate);n++};
  if(src!=='music')for(const o of seq()){const c=o.c,m=media[c.src];if(m?.kind==='video'&&!c.hold&&monotonic(c))await put(m,o.start,o.end-o.start,c.in,1/F(c),c.vol)}
  if(src!=='sequence')for(const a of S.audios)await put(media[a.src],a.start,audDur(a),a.in,a.speed||1,a.vol);
  if(!n)return null;return oc.startRendering()}
async function bandpass(buf,type){if(type==='full')return buf;const oc=new OfflineAudioContext(1,buf.length,buf.sampleRate),s=oc.createBufferSource();s.buffer=buf;let node=s;
  const add=(t,f,q=.7)=>{const b=oc.createBiquadFilter();b.type=t;b.frequency.value=f;b.Q.value=q;node.connect(b);node=b};
  if(type==='bass')add('lowpass',160);if(type==='highs')add('highpass',4000);if(type==='melody'){add('highpass',300);add('lowpass',2200)}
  node.connect(oc.destination);s.start();return oc.startRendering()}
function onsetEnv(buf,hop){const d=buf.getChannelData(0),n=Math.floor(d.length/hop),e=new Float32Array(n);for(let i=0;i<n;i++){let s=0;for(let j=i*hop;j<(i+1)*hop;j++)s+=d[j]*d[j];e[i]=Math.log(1e-9+s/hop)}
  const f=new Float32Array(n);for(let i=1;i<n;i++)f[i]=Math.max(0,e[i]-e[i-1]);return f}
function pickPeaks(f,fps,minGap,k){const W=Math.round(fps*.5),out=[];for(let i=1;i<f.length-1;i++){if(f[i]<f[i-1]||f[i]<f[i+1])continue;let s=0,c=0;for(let j=Math.max(0,i-W);j<Math.min(f.length,i+W);j++){s+=f[j];c++}
    if(f[i]>s/c*k+.05&&(!out.length||i-out[out.length-1]>=minGap*fps))out.push(i)}return out.map(i=>i/fps)}
function tempo(f,fps){let best=0,bl=0,sum=0;for(let lag=Math.round(fps*60/180);lag<=Math.round(fps*60/60);lag++){let s=0;for(let i=lag;i<f.length;i++)s+=f[i]*f[i-lag];sum+=s;if(s>best){best=s;bl=lag}}
  const n=Math.round(fps*60/60)-Math.round(fps*60/180)+1;return{lag:bl,strength:best/(sum/n||1)}}
async function genBeats(){const btn=$('bGo');btn.disabled=true;btn.textContent='…';
  try{const sr=22050,hop=512,fps=sr/hop;const mix=await analysisMix(BEAT.src,sr);
    if(!mix){toast(L_('beats_no_sources'));return}
    const band={bass:'bass',highs:'highs',melody:'melody'}[BEAT.mode]||'full';const f=onsetEnv(await bandpass(mix,band),hop);
    const fr={rare:0,normal:1,dense:2,max:3}[BEAT.freq];let times=[],kinds=[];
    if(BEAT.mode==='beats'){const tp=tempo(f,fps);
      if(tp.strength<1.25||!tp.lag){toast(L_('beats_no_tempo'));times=pickPeaks(f,fps,.25,[2,1.6,1.3,1.1][fr]);kinds=times.map(()=>'hit')}
      else{const L=tp.lag;let ph=0,bs=-1;for(let p=0;p<L;p++){let s=0;for(let i=p;i<f.length;i+=L)s+=f[i];if(s>bs){bs=s;ph=p}}
        const div=[.25,1,2,4][fr],step=L/div;let bar=0,bp=-1;for(let p=0;p<4;p++){let s=0;for(let i=ph+p*L;i<f.length;i+=4*L)s+=f[Math.round(i)]||0;if(s>bp){bp=s;bar=p}}
        for(let i=ph,j=0;i<f.length;i+=step,j++){const beatIdx=j/div;if(fr===0&&j%1)continue;times.push(i/fps);kinds.push(Number.isInteger(beatIdx)&&((Math.round(beatIdx)-bar)%4+4)%4===0?'bar':'beat')}
        if(fr===0){times=times.filter((t,i)=>kinds[i]==='bar');kinds=times.map(()=>'bar')}}}
    else if(BEAT.mode==='sections'){const d=mix.getChannelData(0),win=sr,rms=[];for(let i=0;i+win<=d.length;i+=win){let s=0;for(let j=i;j<i+win;j++)s+=d[j]*d[j];rms.push(Math.sqrt(s/win))}
      const minGap=[16,8,6,4][fr];let last=-99;for(let i=2;i<rms.length-2;i++){const a=(rms[i-2]+rms[i-1])/2,b=(rms[i]+rms[i+1])/2,ch=Math.abs(Math.log((b+1e-4)/(a+1e-4)));if(ch>.45&&i-last>=minGap){times.push(i);kinds.push('section');last=i}}}
    else{times=pickPeaks(f,fps,[.5,.25,.15,.08][fr],[2.2,1.8,1.5,1.25][fr]);kinds=times.map(()=>'hit')}
    if(!times.length){toast(L_('beats_none_found'));return}
    commit(()=>{S.markers=S.markers.filter(m=>m.color!==markerColor);times.forEach((t,i)=>{if(t<=total())S.markers.push({t,color:markerColor,kind:kinds[i]})});S.markers.sort((a,b)=>a.t-b.t)});
    toast(L_('markers')+': '+times.length)}
  catch(e){console.warn(e);toast(L_('beats_failed'))}
  finally{if($('bGo')){btn.disabled=false;btn.textContent=L_('beats_generate')}}}

/* ================= Экспорт: настройки как в приложении (разрешение, кадр/с, битрейт) =================
   Если браузер умеет WebCodecs — точная покадровая сборка MP4 (не зависит от скорости телефона, реверс и ремап без рывков).
   Иначе — запись в реальном времени (MediaRecorder). */
let downloads=null,exporting=false,rec=null,chunks=[],outBlob=null,outExt='mp4',exportDst=null,forcedT=null,cancelExport=false;
window.claude?.use?.('downloads').then(d=>downloads=d).catch(()=>{});
const EXP={res:1080,fps:30,q:'medium'};const QBR={low:.5,medium:1,high:1.6};
const canWC=()=>!!(window.VideoEncoder&&window.VideoFrame);let aacOk=false;
if(window.AudioEncoder)AudioEncoder.isConfigSupported({codec:'mp4a.40.2',numberOfChannels:2,sampleRate:48000,bitrate:160000}).then(r=>aacOk=!!r.supported).catch(()=>{});
const modeName=()=>canWC()?'Точная сборка MP4':'Запись в реальном времени';
function expSize(){const [w,h]=RATIOS[S.ratio],k=EXP.res/Math.min(w,h);return[Math.round(w*k/2)*2,Math.round(h*k/2)*2]}
function bitrate(){const [w,h]=expSize();return Math.round(w*h*EXP.fps*.1*QBR[EXP.q])}
$('exp').onclick=()=>{if(!S.clips.length&&!S.ov.length)return toast('Сначала добавьте видео');pause();exportSheet()};
function exportSheet(){const est=()=>{const mb=(bitrate()+128e3)*total()/8/1048576;return L_('export_estimated_file_size').replace('%1$s',mb.toFixed(1)+' MB')};const mbps=()=>(bitrate()/1e6).toFixed(1)+' Mbps';
  openSheet(`<div class="lbl">${L_('export_resolution')}</div>${chips('xr',[[480,'480p'],[720,'720p'],[1080,'1080p'],[1440,'2K'],[2160,'4K']],EXP.res).replace('class="chips"','class="chips g5"')}
   <div class="lbl">${L_('export_frame_rate')}</div>${chips('xf',[15,24,30,50,60].map(v=>[v,v]),EXP.fps).replace('class="chips"','class="chips g5"')}
   <div class="lbl">${L_('export_bitrate_label')}<small id="xm">${mbps()}</small></div>${chips('xq',[['low','Низкий'],['medium','Средний'],['high','Высокий']],EXP.q).replace('class="chips"','class="chips g3"')}
   <button class="big" id="xgo">${L_('export')}</button><p class="center" id="xe">${est()}</p><p class="hint" style="text-align:center">${modeName()}</p>`);
  const upd=()=>{$('xe').textContent=est();$('xm').textContent=mbps()};
  pick('xr',v=>{EXP.res=+v;upd()});pick('xf',v=>{EXP.fps=+v;upd()});pick('xq',v=>{EXP.q=v;upd()});
  $('xgo').onclick=()=>{sh.classList.remove('on');sheetBefore=null;startExport()}}
function showOvl(title,text){$('oh').textContent=title;$('op').textContent=text;$('save').hidden=true;$('cl').textContent=L_('cancel');$('prog').firstChild.style.width='0';$('ovl').classList.add('on')}
function doneOvl(blob,ext){outBlob=blob;outExt=ext;$('oh').textContent='Готово';$('op').textContent=`Ролик ${fmt(total())}, ${(blob.size/1048576).toFixed(1)} МБ.`;$('save').hidden=false;$('cl').textContent=L_('close');$('prog').firstChild.style.width='100%'}
async function startExport(){ensureAudio();pxHold(true);sel=null;changed();cancelExport=false;exporting=true;
  if(canWC()){try{await exportWC();return}catch(e){console.warn(e);if(cancelExport){exporting=false;return}toast('Точная сборка не удалась ('+String(e.message||e).slice(0,60)+'), пишу в реальном времени')}}
  exportRT()}
/* --- покадровая сборка --- */
function seekEl(el,t){return new Promise(r=>{if(Math.abs(el.currentTime-t)<.004&&el.readyState>=2)return r();const done=()=>{el.removeEventListener('seeked',done);clearTimeout(to);r()};const to=setTimeout(done,3000);el.addEventListener('seeked',done);el.currentTime=t})}
async function prepFrame(t){const jobs=[];const a=seq().find(o=>t>=o.start&&t<o.end);
  if(a){const m=media[a.c.src];if(m?.kind==='video')jobs.push(seekEl(m.el,srcAt(a.c,t-a.start)))}
  for(const o of S.ov){if(o.kind!=='video')continue;const r=t-o.start;if(r>=0&&r<ovDur(o))jobs.push(seekEl(media[o.src].el,srcAt(o,r)))}
  await Promise.all(jobs)}
function aacASC(sr,ch){const fi=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000,7350].indexOf(sr);const v=(2<<11)|((fi<0?3:fi)<<7)|(ch<<3);return new Uint8Array([v>>8,v&255])}
function isSilent(ab){for(let k=0;k<ab.numberOfChannels;k++){const d=ab.getChannelData(k);for(let i=0;i<d.length;i+=64)if(Math.abs(d[i])>1e-4)return false}return true}
async function mixAudio(dur,sr){const oc=new OfflineAudioContext(2,Math.max(1,Math.ceil(dur*sr)),sr);
  const buf=decodeOf;
  const place=async(m,start,len,inT,rate,vol,fi,fo)=>{const b=await buf(m);if(!b||len<=0)return;const s=oc.createBufferSource();s.buffer=b;s.playbackRate.value=rate;const g=oc.createGain();s.connect(g);g.connect(oc.destination);
    g.gain.setValueAtTime(fi>0?0:vol,start);if(fi>0)g.gain.linearRampToValueAtTime(vol,start+fi);if(fo>0){g.gain.setValueAtTime(vol,Math.max(start,start+len-fo));g.gain.linearRampToValueAtTime(0,start+len)}
    s.start(start,inT,len*rate)};
  for(const o of seq()){const c=o.c,m=media[c.src];if(c.hold||m?.kind!=='video'||c.curve||(c.preset&&c.preset!=='DIRECT'))continue;await place(m,o.start,o.end-o.start,c.in,c.speed,c.vol,c.fadeIn,c.fadeOut)}
  for(const o of S.ov){if(o.kind!=='video'||o.curve||(o.preset&&o.preset!=='DIRECT'))continue;await place(media[o.src],o.start,ovDur(o),o.in,o.speed,o.vol,0,0)}
  for(const a of S.audios)await place(media[a.src],a.start,audDur(a),a.in,a.speed||1,a.vol,a.fadeIn,a.fadeOut);
  return oc.startRendering()}
/** Кадр для кодировщика. Если браузер не берёт WebGL-холст напрямую — копируем его в 2D-холст. */
let grabC=null;function grabFrame(src,ts,du){try{return new VideoFrame(src,{timestamp:ts,duration:du})}catch(e){
  if(!grabC)grabC=document.createElement('canvas');if(grabC.width!==src.width||grabC.height!==src.height){grabC.width=src.width;grabC.height=src.height}
  grabC.getContext('2d').drawImage(src,0,0);return new VideoFrame(grabC,{timestamp:ts,duration:du})}}
/** Записать сведённый звук в AAC через MediaRecorder (реальное время) и достать AAC-пакеты (mp4box). */
async function recordAAC(ab){const mt=['audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/aac'].find(m=>window.MediaRecorder&&MediaRecorder.isTypeSupported?.(m));if(!mt||!actx)return null;
  const src=actx.createBufferSource();src.buffer=ab;const dst=actx.createMediaStreamDestination();src.connect(dst);
  const rec=new MediaRecorder(dst.stream,{mimeType:mt,audioBitsPerSecond:160000}),parts=[];rec.ondataavailable=e=>e.data.size&&parts.push(e.data);
  const stopped=new Promise(r=>rec.onstop=r),started=new Promise(r=>rec.onstart=r);rec.start(250);await started;src.start(actx.currentTime+.3);await new Promise(r=>src.onended=r);await new Promise(r=>setTimeout(r,200));rec.stop();await stopped;
  const buf0=await new Blob(parts).arrayBuffer();const buf=buf0.slice(0);buf.fileStart=0;const mp=MP4Box.createFile();let info=null;const samples=[];mp.onReady=i=>{info=i;const a=i.audioTracks?.[0];if(a){mp.setExtractionOptions(a.id,null,{nbSamples:50});mp.start()}};
  mp.onSamples=(id,u,ss)=>{for(const s of ss)samples.push({data:s.data,ts:Math.round(s.cts*1e6/s.timescale),dur:Math.round(s.duration*1e6/s.timescale)})};
  mp.appendBuffer(buf);const at=info?.audioTracks?.[0];if(!at)return null;const opus=/opus/i.test(at.codec),asc=opus?undefined:pxAsc(mp.getTrackById(at.id));if(!opus&&!asc)return null;
  mp.flush();
  // задержка старта записи: находим первый громкий сэмпл в записи и в исходном сведении, лишнее начало отрезаем пакетами
  const loud=b=>{const d=b.getChannelData(0);for(let i=0;i<d.length;i++)if(Math.abs(d[i])>.02)return i/b.sampleRate;return -1};
  let lead=0;try{const dec=await actx.decodeAudioData(buf0.slice(0));const a=loud(dec),m=loud(ab);if(a>=0&&m>=0)lead=Math.max(0,a-m)}catch(e){}
  const t00=samples.length?samples[0].ts:0;const keep=samples.filter(s=>s.ts-t00+s.dur>lead*1e6+1);
  const t0=keep.length?keep[0].ts:0;keep.forEach(s=>s.ts-=t0);samples.length=0;samples.push(...keep);
  return{samples,codec:opus?'opus':at.codec,mux:opus?'opus':'aac',ch:at.audio.channel_count,sr:at.audio.sample_rate,asc}}
async function exportWC(){const [W,H]=expSize(),fps=EXP.fps,dur=total(),N=Math.max(1,Math.round(dur*fps)),sr=48000;
  showOvl(L_('export'),'Собираю видео покадрово. Можно не держать экран, но страницу не закрывайте.');
  const codecs=['avc1.640034','avc1.4d0034','avc1.640028','avc1.42003e','avc1.42001f'];let vcfg=null;
  for(const c of codecs){const cfg={codec:c,width:W,height:H,bitrate:bitrate(),framerate:fps};try{if((await VideoEncoder.isConfigSupported(cfg)).supported){vcfg=cfg;break}}catch(e){}}
  if(!vcfg)throw new Error('нет кодека');
  const acfg={codec:'mp4a.40.2',numberOfChannels:2,sampleRate:sr,bitrate:160000};const aOk=!!(window.AudioEncoder&&window.AudioData&&(await AudioEncoder.isConfigSupported(acfg).catch(()=>({}))).supported);
  const hasSound=S.audios.length||S.clips.some(c=>media[c.src]?.kind==='video')||S.ov.some(o=>o.kind==='video');
  /* Браузер без AAC-кодировщика (Safari на части iPhone): видео всё равно собираем покадрово (ровно, без рывков),
     а звук пишем MediaRecorder'ом в AAC параллельно и вклеиваем его пакеты в MP4 без перекодирования. */
  let recA=null;if(!aOk&&hasSound){$('op').textContent='Свожу звук…';const ab0=await mixAudio(dur,sr);recA=recordAAC(ab0).catch(e=>{console.warn('rec aac',e);return null})}
  const vq=[];let muxer=null;const mkMux=a=>new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:W,height:H,frameRate:fps},...(a?{audio:{codec:a.mux||'aac',numberOfChannels:a.ch,sampleRate:a.sr}}:{}),fastStart:'in-memory',firstTimestampBehavior:'offset'});
  if(!recA)muxer=mkMux(aOk?{ch:2,sr}:null);
  let err=null;const ve=new VideoEncoder({output:(c,m)=>muxer?muxer.addVideoChunk(c,m):vq.push([c,m]),error:e=>err=e});ve.configure(vcfg);
  // звук: сводим всё в OfflineAudioContext и кодируем в AAC
  if(aOk){$('op').textContent='Свожу звук…';const ab=await mixAudio(dur,sr);if(hasSound&&isSilent(ab))toast('Звук исходного видео не удалось прочитать в этом браузере');let aFirst=true;const ae=new AudioEncoder({output:(c,m)=>{
      // Safari может не прислать AudioSpecificConfig — без него звук в MP4 не играет. Собираем его сами (AAC-LC).
      if(aFirst){m={...(m||{}),decoderConfig:{codec:'mp4a.40.2',numberOfChannels:2,sampleRate:sr,...(m?.decoderConfig||{})}};if(!m.decoderConfig.description)m.decoderConfig.description=aacASC(sr,2);aFirst=false}
      muxer.addAudioChunk(c,m)},error:e=>err=e});ae.configure(acfg);
    const L=ab.getChannelData(0),R=ab.numberOfChannels>1?ab.getChannelData(1):L,step=sr;for(let i=0;i<ab.length;i+=step){const n=Math.min(step,ab.length-i),d=new Float32Array(n*2);d.set(L.subarray(i,i+n),0);d.set(R.subarray(i,i+n),n);
      const ad=new AudioData({format:'f32-planar',sampleRate:sr,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(i/sr*1e6),data:d});ae.encode(ad);ad.close()}
    await ae.flush();ae.close()}
  // видео: рисуем каждый кадр в нужном разрешении
  const keepW=cv.width,keepH=cv.height;cv.width=W;cv.height=H;fitCanvas();$('op').textContent='Собираю видео покадрово. Страницу не закрывайте.';
  try{for(let i=0;i<N;i++){if(cancelExport)throw new Error('cancel');if(err)throw err;const t=Math.min(dur-1e-3,i/fps);forcedT=t;await prepFrame(t);draw();
      const fr=grabFrame(GL.on?glc:cv,Math.round(i*1e6/fps),Math.round(1e6/fps));ve.encode(fr,{keyFrame:i%(fps*2)===0});fr.close();
      while(ve.encodeQueueSize>6)await new Promise(r=>setTimeout(r,5));
      if(i%3===0){$('prog').firstChild.style.width=(i/N*100)+'%';await new Promise(r=>setTimeout(r,0))}}
    await ve.flush();ve.close();
    if(recA){$('op').textContent='Добавляю звук…';const a=await recA;muxer=mkMux(a);for(const [c,m] of vq)muxer.addVideoChunk(c,m);
      if(a){let first=true;for(const s of a.samples){muxer.addAudioChunkRaw(s.data,'key',s.ts,s.dur,first?{decoderConfig:{codec:a.codec,numberOfChannels:a.ch,sampleRate:a.sr,...(a.asc?{description:a.asc}:{})}}:undefined);first=false}}
      else toast('Звук не удалось записать в этом браузере')}
    muxer.finalize()}
  finally{forcedT=null;cv.width=keepW;cv.height=keepH;fitCanvas();exporting=false}
  doneOvl(new Blob([muxer.target.buffer],{type:'video/mp4'}),'mp4')}
/* --- запись в реальном времени (запасной способ) --- */
function exportRT(){const [W,H]=expSize(),keepW=cv.width,keepH=cv.height;cv.width=W;cv.height=H;fitCanvas();
  const stream=(GL.on?glc:cv).captureStream(EXP.fps);if(actx){const dst=actx.createMediaStreamDestination();master.connect(dst);exportDst=dst;dst.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}
  const mime=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';
  chunks=[];try{rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:bitrate()}:{})}catch(e){exporting=false;cv.width=keepW;cv.height=keepH;return toast('Запись не поддерживается')}
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onstop=()=>{cv.width=keepW;cv.height=keepH;fitCanvas();if(exportDst){try{master.disconnect(exportDst)}catch(e){}exportDst=null}if(!exporting)return;exporting=false;doneOvl(new Blob(chunks,{type:mime||'video/webm'}),mime.includes('mp4')?'mp4':'webm')};
  showOvl(L_('export'),'Ролик проигрывается и записывается. Не закрывайте страницу.');
  T=0;placeTrack();sync();setTimeout(()=>{rec.start(250);play();progLoop()},300)}
function progLoop(){if(!exporting||forcedT!=null)return;$('prog').firstChild.style.width=(curT()/Math.max(.1,total())*100)+'%';requestAnimationFrame(progLoop)}
function finishExport(){setTimeout(()=>rec&&rec.state!=='inactive'&&rec.stop(),200)}
$('cl').onclick=()=>{cancelTrack=true;if(exporting){cancelExport=true;if(rec&&rec.state!=='inactive'){exporting=false;rec.stop();pause()}}$('ovl').classList.remove('on')};
$('save').onclick=async()=>{if(!outBlob)return;const fname=(curProj?.name||'montage').replace(/[^\p{L}\p{N} _.-]/gu,'')+'.'+outExt;
  if(!downloads){const a=document.createElement('a');a.href=URL.createObjectURL(outBlob);a.download=fname;document.body.appendChild(a);a.click();a.remove();return}try{await downloads.save({filename:(curProj?.name||'montage').replace(/[^\p{L}\p{N} _.-]/gu,'')+'.'+outExt,data:outBlob});toast('Сохранено')}catch(e){toast(e?.code==='declined'?'Отменено':e?.code==='host_unavailable'?'Это приложение не умеет сохранять файлы — откройте страницу в браузере':e?.code==='too_large'?'Файл слишком большой для этого приложения':'Не удалось сохранить')}};

/* ================= Проекты: хранятся в этом браузере (IndexedDB) ================= */
let db=null,curProj=null,saveTimer=0;
function idb(){return new Promise((res,rej)=>{try{const r=indexedDB.open('tracket-web',2);r.onupgradeneeded=()=>{const d=r.result,has=n=>d.objectStoreNames.contains(n);if(!has('projects'))d.createObjectStore('projects',{keyPath:'id'});if(!has('files'))d.createObjectStore('files');if(!has('proxies'))d.createObjectStore('proxies')};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}})}
const tx=(store,mode,fn)=>new Promise((res,rej)=>{const t=db.transaction(store,mode),s=t.objectStore(store),out=fn(s);t.oncomplete=()=>res(out?.result??out);t.onerror=()=>rej(t.error)});
const usedMedia=()=>[...new Set([...S.clips.map(c=>c.src),...S.ov.filter(o=>o.src).map(o=>o.src),...S.audios.map(a=>a.src)])].filter(id=>media[id]);
scheduleSave=()=>{if(!db||!curProj||exporting)return;clearTimeout(saveTimer);saveTimer=setTimeout(saveProject,1200)};
/* Safari может выгрузить страницу сразу после сворачивания — сохраняем немедленно (и правки из открытой панели тоже) */
const flushSave=()=>{if(!db||!curProj||exporting)return;clearTimeout(saveTimer);try{saveProject()}catch(e){}};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushSave()});addEventListener('pagehide',flushSave);
async function saveProject(){if(!db||!curProj)return;try{sessionStorage.setItem('tk-open',curProj.id)}catch(e){}try{const ids=usedMedia(),mt=[];
    for(const id of ids){const m=media[id],base=m.base||id;mt.push({id,base,kind:m.kind,name:m.name,type:(m.file||media[base]?.file)?.type||''});
      if(!curProj.stored.includes(base)){const f=m.file||media[base]?.file;if(f){await tx('files','readwrite',s=>s.put(f,curProj.id+'/'+base));curProj.stored.push(base)}}}
    let thumb=curProj.thumb;try{const c=document.createElement('canvas');c.width=180;c.height=Math.round(180*cv.height/cv.width);c.getContext('2d').drawImage((draw(),GL.on?glc:cv),0,0,c.width,c.height);thumb=c.toDataURL('image/jpeg',.6)}catch(e){}
    curProj={...curProj,updated:Date.now(),thumb,media:mt,state:JSON.parse(snapState())};await tx('projects','readwrite',s=>s.put(curProj))}catch(e){console.warn('save',e)}}
async function listProjects(){if(!db)return[];return (await tx('projects','readonly',s=>s.getAll())||[]).sort((a,b)=>b.updated-a.updated)}
function newProject(){curProj={id:nid('p'),name:'Проект '+new Date().toLocaleDateString('ru-RU'),updated:Date.now(),stored:[],media:[],state:null,thumb:''};
  for(const id in media)delete media[id];hid.innerHTML='';Object.assign(S,{clips:[],ov:[],audios:[],markers:[],ratio:'orig',muteMain:false});$('ratio').value=S.ratio;setRatio();undoS.length=redoS.length=0;sel=null;T=0;changed();closeProjects()}
async function openProject(p){try{sessionStorage.setItem('tk-open',p.id)}catch(e){}toast('Открываю…');for(const id in media)delete media[id];hid.innerHTML='';
  const files={};for(const b of new Set(p.media.map(m=>m.base))){files[b]=await tx('files','readonly',s=>s.get(p.id+'/'+b))}
  for(const mm of p.media.filter(m=>m.id===m.base)){const f=files[mm.base];if(!f)continue;const file=f instanceof File?f:new File([f],mm.name,{type:mm.type});
    await new Promise(res=>{const url=URL.createObjectURL(file);if(mm.kind==='image'){const im=new Image();im.onload=()=>{media[mm.id]={kind:'image',el:im,url,dur:Infinity,thumb:url,name:mm.name,file,w:im.naturalWidth,h:im.naturalHeight};res()};im.onerror=res;im.src=url;return}
      const el=makeEl(mm.kind==='audio'&&!file.type.startsWith('video')?'audio':'video',url),m={kind:mm.kind,el,url,dur:0,thumb:null,name:mm.name,file};el.onloadedmetadata=()=>{m.dur=el.duration;m.w=el.videoWidth;m.h=el.videoHeight;media[mm.id]=m;noPicture(m);route(m);if(m.kind==='video')makeThumb(m);if(m.kind==='audio')peaks(m,file);res()};el.onerror=res;el.load()})}
  for(const mm of p.media.filter(m=>m.id!==m.base)){const b=media[mm.base];if(!b)continue;const el=makeEl(b.kind==='audio'?'audio':'video',b.url);media[mm.id]={...b,el,gain:null,base:mm.base};route(media[mm.id])}
  curProj={...p,stored:[...new Set(p.media.map(m=>m.base))]};Object.assign(S,{clips:[],ov:[],audios:[],markers:[]},p.state||{});$('ratio').value=S.ratio;setRatio();undoS.length=redoS.length=0;sel=null;T=0;changed();closeProjects()}
async function deleteProject(p){await tx('projects','readwrite',s=>s.delete(p.id));for(const m of p.media)await tx('files','readwrite',s=>s.delete(p.id+'/'+m.base));if(curProj?.id===p.id)curProj=null;showProjects()}
async function showProjects(){const L=await listProjects(),pv=$('projects');
  pv.innerHTML=`<header class="phead"><h2>${L_('projects')} <span>(${L.length})</span></h2><svg class="star" viewBox="0 0 24 24"><path fill="currentColor" d="M12 2.5l2.9 6.2 6.6.7-5 4.5 1.4 6.6L12 17.2l-5.9 3.3 1.4-6.6-5-4.5 6.6-.7z"/></svg></header>
   ${L.length?`<div class="plist">${L.map(p=>`<div class="pc" data-id="${esc(p.id)}"><div class="pt" style="${p.thumb?`background-image:url(${p.thumb})`:''}"></div><b>${esc(p.name)}</b><small>${new Date(p.updated).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small><div class="pa"><button data-a="ren" title="${esc(L_('rename'))}">${ic('edit')}</button><button data-a="del" title="${esc(L_('delete'))}">${ic('delete')}</button></div></div>`).join('')}</div>`
   :`<div class="pempty"><h3>${esc(L_('projects_empty_title'))}</h3><p>${esc(L_('projects_empty_subtitle_prefix'))} + ${esc(L_('projects_empty_subtitle_suffix'))}</p></div>`}
   <button class="fab" id="pNew" title="${esc(L_('add_project'))}">${ic('add')}</button>
   <nav class="pnav"><button class="on" title="${esc(L_('projects'))}">${ic('folder')}</button><button id="pMedia" title="${esc(L_('media'))}">${ic('video_library')}</button><button id="pSet" title="${esc(L_('settings'))}">${ic('settings')}</button></nav>`;
  pv.classList.add('on');$('pNew').onclick=()=>{newProject();setTimeout(()=>$('fMedia').click(),50)};
  $('pMedia').onclick=()=>{newProject();setTimeout(()=>$('fMedia').click(),50)};
  $('pSet').onclick=()=>{const d=$('dlg');d.innerHTML=`<div><h3>${esc(L_('settings'))}</h3><p class="hint" style="text-align:left">Проекты и видео хранятся только в этом браузере на этом устройстве. Если очистить данные сайта, проекты пропадут.</p><button id="dN">${L_('close')}</button></div>`;d.classList.add('on');$('dN').onclick=()=>d.classList.remove('on')};
  pv.querySelectorAll('.pc').forEach(el=>{const p=L.find(x=>x.id===el.dataset.id);el.onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;
    if(a==='del'){confirmBox(L_('delete')+' «'+p.name+'»?',()=>deleteProject(p))}else if(a==='ren'){renameBox(p)}else openProject(p)}})}
function closeProjects(){$('projects').classList.remove('on')}
function confirmBox(text,yes){const d=$('dlg');d.innerHTML=`<div><p>${esc(text)}</p><button id="dN">${L_('cancel')}</button><button id="dY" class="red">${L_('delete')}</button></div>`;d.classList.add('on');$('dN').onclick=()=>d.classList.remove('on');$('dY').onclick=()=>{d.classList.remove('on');yes()}}
function renameBox(p){const d=$('dlg');d.innerHTML=`<div><h3>${esc(L_('rename_project'))}</h3><input class="sheet-in" id="dI" value="${esc(p.name)}" maxlength="80"><button id="dN">${L_('cancel')}</button><button id="dY">${L_('save')}</button></div>`;d.classList.add('on');
  $('dN').onclick=()=>d.classList.remove('on');$('dY').onclick=async()=>{p.name=$('dI').value.trim()||p.name;await tx('projects','readwrite',s=>s.put(p));if(curProj?.id===p.id)curProj.name=p.name;d.classList.remove('on');showProjects()}}
$('projBtn').onclick=async()=>{try{sessionStorage.removeItem('tk-open')}catch(e){}await saveProject();showProjects()};
idb().then(async d=>{db=d;
  // если Safari сам перезагрузил вкладку (нехватка памяти и т. п.) — возвращаемся в тот же проект, а не на список
  let last=null;try{last=sessionStorage.getItem('tk-open')}catch(e){}
  if(last){const p=(await listProjects()).find(q=>q.id===last);if(p){openProject(p);toast('Вернулся в проект после перезагрузки страницы');return}}
  showProjects()}).catch(()=>{curProj=null;toast('Сохранение проектов недоступно в этом браузере')});

/* ================= Разное ================= */
let tt;function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),2200)}
$('ratioBtn').onclick=()=>{if(playing)pause();ratioSheet()};
$('eyeBtn').onclick=()=>viewSheet();
$('prevClip').onclick=()=>{const b=[0,...seq().map(o=>o.end)].filter(x=>x<T-.05).pop();seekTo(b??0)};
$('nextClip').onclick=()=>{const b=seq().map(o=>o.start).concat(seq().map(o=>o.end)).sort((a,b)=>a-b).find(x=>x>T+.05);if(b!=null)seekTo(b)};
$('fs').onclick=()=>{const on=!document.body.classList.contains('fs');if(on&&sh.classList.contains('on'))closeSheet();document.body.classList.toggle('fs',on);$('fs').innerHTML=ic(on?'fullscreen_exit':'fullscreen');
  const d=document.documentElement;try{if(on){(d.requestFullscreen||d.webkitRequestFullscreen)?.call(d)?.catch?.(()=>{})}else if(document.fullscreenElement){document.exitFullscreen?.()}}catch(e){}requestAnimationFrame(fitCanvas)};
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('fs')){document.body.classList.remove('fs');$('fs').innerHTML=ic('fullscreen');fitCanvas()}});
addEventListener('keydown',e=>{if(e.target.tagName==='TEXTAREA'||e.target.tagName==='INPUT')return;if(e.code==='Space'){e.preventDefault();playing?pause():play()}
  if((e.ctrlKey||e.metaKey)&&e.key==='z'){e.preventDefault();(e.shiftKey?$('redo'):$('undo')).click()}
  if(e.key==='Delete'||e.key==='Backspace'){if(sel)ACT.del()}
  if(e.key==='ArrowLeft')seekTo(T-1/30);if(e.key==='ArrowRight')seekTo(T+1/30)});
setRatio();changed();loop();
paintIcons();changed();$('play').innerHTML=ic('play');
(function loadFonts(n){fetch('app-assets.json').then(r=>r.json()).then(a=>{A={...a,icons:{...a.icons,...A0.icons},str:{...a.str,...A0.str}};changed();loadUserFonts()}).catch(()=>{if(n<2)setTimeout(()=>loadFonts(n+1),1500)})})(0);
window.__selSet=o=>{sel=o;changed()};window.__snap=()=>snapState();window.__restore=s=>{restore(s);sel=null;changed()};window.__t=()=>({S,audDur,GL,SHP,sel,T,newText,ACT,media,seekTo,PX,PREV,pxScan,viewSheet,get mclk(){return mclk},draw,demuxAudio,previewBg,get bgCache(){return bgCache}});

/* панели, которые следуют за выбором слоя (см. sheetFollow) */
textSheet=followable(textSheet);styleSheet=followable(styleSheet);animSheet=followable(animSheet);txmSheet=followable(txmSheet);
opacitySheet=followable(opacitySheet);blendSheet=followable(blendSheet);cropSheet=followable(cropSheet);speedSheet=followable(speedSheet);
remapSheet=followable(remapSheet);shapeSheet=followable(shapeSheet);sheet=followable(sheet);
