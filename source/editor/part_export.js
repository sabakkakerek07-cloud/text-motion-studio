/* ================= Экспорт ================= */
let downloads=null,exporting=false,rec=null,chunks=[],outBlob=null,outExt='mp4';
window.claude?.use?.('downloads').then(d=>downloads=d).catch(()=>{});
$('exp').onclick=()=>{if(!S.clips.length&&!S.texts.length)return toast('Сначала добавьте видео');if(!cv.captureStream||!window.MediaRecorder)return toast('Этот браузер не умеет записывать видео');startExport()};
function startExport(){pause();ensureAudio();sel=null;changed();
  const stream=cv.captureStream(30);if(actx){const dst=actx.createMediaStreamDestination();master.connect(dst);exportDst=dst;dst.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}
  const mime=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';
  outExt=mime.includes('mp4')?'mp4':'webm';chunks=[];outBlob=null;
  try{rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:8e6}:{})}catch(e){return toast('Запись не поддерживается')}
  rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  rec.onstop=()=>{if(exportDst){try{master.disconnect(exportDst)}catch(e){}exportDst=null}if(!exporting)return;exporting=false;outBlob=new Blob(chunks,{type:mime||'video/webm'});
    $('oh').textContent='Готово';$('op').textContent=`Ролик ${fmt(total())}, ${(outBlob.size/1048576).toFixed(1)} МБ.`+(downloads?'':' Сохранение файлов в этом окне недоступно — откройте страницу в браузере.');$('save').hidden=!downloads;$('cl').textContent='Закрыть';$('prog').firstChild.style.width='100%'};
  exporting=true;$('oh').textContent='Экспорт';$('op').textContent='Ролик проигрывается и записывается. Не закрывайте страницу.';$('save').hidden=true;$('cl').textContent='Отмена';$('ovl').classList.add('on');
  T=0;placeTrack();sync();setTimeout(()=>{rec.start(250);play();progLoop()},300)}
let exportDst=null;
function progLoop(){if(!exporting)return;$('prog').firstChild.style.width=(curT()/Math.max(.1,total())*100)+'%';requestAnimationFrame(progLoop)}
function finishExport(){setTimeout(()=>rec&&rec.state!=='inactive'&&rec.stop(),200)}
$('cl').onclick=()=>{if(exporting){exporting=false;rec?.state!=='inactive'&&rec.stop();pause()}$('ovl').classList.remove('on')};
$('save').onclick=async()=>{if(!outBlob||!downloads)return;try{await downloads.save({filename:'montage.'+outExt,data:outBlob});toast('Сохранено')}catch(e){toast(e?.code==='declined'?'Отменено':e?.code==='host_unavailable'?'Это приложение не умеет сохранять файлы — откройте страницу в браузере':'Не удалось сохранить')}};

