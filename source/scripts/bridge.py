import asyncio
from playwright.async_api import async_playwright
MOCK="""window.__saved={};window.AndroidSaver={begin:(n,m)=>{__saved={name:n,mime:m,b64:[]};return 7},chunk:(id,b)=>{__saved.b64.push(b);return true},end:(id,ok)=>{__saved.ok=ok;return 'Movies/Montazh'}};"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':1280,'height':800},has_touch=True);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.add_init_script(MOCK)
        await pg.goto('http://localhost:8766/index.html');await pg.wait_for_timeout(1500)
        print('android class:',await pg.evaluate("document.documentElement.classList.contains('android-app')"))
        await pg.evaluate("""()=>{const u=new Uint8Array(3*1024*1024+17);for(let i=0;i<u.length;i++)u[i]=i*7&255;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([u],{type:'video/mp4'}));a.download='test.mp4';document.body.appendChild(a);a.click();a.remove()}""")
        await pg.wait_for_timeout(1500)
        r=await pg.evaluate("""()=>{const s=__saved;let n=0,okb=true,idx=0;for(const c of s.b64){const d=atob(c);for(let i=0;i<d.length;i++){if(d.charCodeAt(i)!==((idx*7)&255))okb=false;idx++}}return [s.name,s.mime,s.ok,idx,okb,s.b64.length]}""")
        print('saved:',r)
        print('back on projects ->',await pg.evaluate("__androidBack()"))
        await pg.click('#pNew');await pg.wait_for_timeout(300)
        await pg.set_input_files('#fMedia',['/tmp/t60.mp4']);await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{const t=__t();t.ACT.addTXM()}");await pg.wait_for_timeout(400)
        print('sheet on:',await pg.evaluate("document.getElementById('sheet').classList.contains('on')"))
        print('back1 ->',await pg.evaluate("__androidBack()"),'sheet on:',await pg.evaluate("document.getElementById('sheet').classList.contains('on')"))
        print('back2 ->',await pg.evaluate("__androidBack()"));await pg.wait_for_timeout(800)
        print('projects on:',await pg.evaluate("document.getElementById('projects').classList.contains('on')"))
        print(errs);await b.close()
asyncio.run(main())
