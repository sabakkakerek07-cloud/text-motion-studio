/* Только в APK: сохранение файлов через Android и кнопка «Назад» */
(function(){
  if(!window.AndroidSaver)return;
  document.documentElement.classList.add('android-app');
  const toast=m=>{const t=document.getElementById('toast');if(!t)return;t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),2600)};
  async function save(url,name){
    try{
      const blob=await (await fetch(url)).blob();
      const id=AndroidSaver.begin(name||'montage',blob.type||'application/octet-stream');
      if(!id){toast('Не удалось сохранить');return}
      const CH=1<<20;let ok=true;
      for(let o=0;o<blob.size&&ok;o+=CH){
        const u=new Uint8Array(await blob.slice(o,o+CH).arrayBuffer());let s='';
        for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
        ok=AndroidSaver.chunk(id,btoa(s));
      }
      const where=AndroidSaver.end(id,ok);
      if(!ok||!where)toast('Не удалось сохранить');
    }catch(e){toast('Не удалось сохранить')}
  }
  const isFile=a=>a&&a.hasAttribute('download')&&/^(blob|data):/.test(a.href);
  const orig=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){if(isFile(this)){save(this.href,this.download);return}return orig.call(this)};
  document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[download]');if(isFile(a)){e.preventDefault();save(a.href,a.download)}},true);
  /* «Назад»: закрыть панель → выйти из полноэкранного → к проектам → свернуть приложение */
  window.__androidBack=function(){
    const $=id=>document.getElementById(id);
    if($('ovl')&&$('ovl').classList.contains('on'))return true;          // идёт экспорт — не прерываем случайно
    if($('dlg')&&$('dlg').classList.contains('on')){const n=$('dlg').querySelector('button:not(.red)');if(n){n.click();return true}}
    if(document.body.classList.contains('fs')){$('fs').click();return true}
    if($('sheet').classList.contains('on')){$('shDone').click();return true}
    if(!$('projects').classList.contains('on')){$('projBtn').click();return true}
    return false};
})();
