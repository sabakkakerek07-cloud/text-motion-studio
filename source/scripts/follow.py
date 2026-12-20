import asyncio,sys
from playwright.async_api import async_playwright
W,H=int(sys.argv[1]),int(sys.argv[2]);out=sys.argv[3]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':W,'height':H},has_touch=True);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto('http://localhost:8765/index.html');await pg.wait_for_timeout(1500);await pg.click('#pNew');await pg.wait_for_timeout(300)
        await pg.set_input_files('#fMedia',['/tmp/t60.mp4']);await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{const t=__t();t.ACT.addTXM();t.ACT.addTXM();const o=t.S.ov;o[0].tf.y=.25;o[0].txm.text='Первый';o[1].tf.y=.7;o[1].txm.text='Второй текст';o.forEach(q=>{q.start=0;q.dur=4})}")
        await pg.evaluate("()=>__t().seekTo(2.5)");await pg.wait_for_timeout(500)
        v=await pg.input_value('#tx_text');print('panel before:',v)
        r=await pg.evaluate("(()=>{const r=document.getElementById('cv').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()")
        await pg.mouse.click(r[0]+r[2]*.5,r[1]+r[3]*.25);await pg.wait_for_timeout(400)
        print('panel after tap on first:',await pg.input_value('#tx_text'),'| sheet on:',await pg.evaluate("document.getElementById('sheet').classList.contains('on')"))
        await pg.mouse.click(r[0]+r[2]*.5,r[1]+r[3]*.7);await pg.wait_for_timeout(400)
        print('panel after tap on second:',await pg.input_value('#tx_text'))
        # empty tap keeps panel
        await pg.mouse.click(r[0]+5,r[1]+r[3]*.5);await pg.wait_for_timeout(300)
        print('after empty tap, sheet on:',await pg.evaluate("document.getElementById('sheet').classList.contains('on')"),await pg.input_value('#tx_text'))
        await pg.click('#txtab [data-v=anim]');await pg.wait_for_timeout(300)
        await pg.screenshot(path=out+'_anim.png')
        await pg.click('#tx_preset [data-v=bounce]');await pg.wait_for_timeout(700)
        print('playing after preset pick:',await pg.evaluate("__t().T"), await pg.evaluate("document.getElementById('play').title"))
        await pg.wait_for_timeout(3600)
        print('after preview T:',round(await pg.evaluate("__t().T"),2))
        await pg.click('#shDone');await pg.wait_for_timeout(300)
        print('closed:',not await pg.evaluate("document.getElementById('sheet').classList.contains('on')"))
        await pg.screenshot(path=out+'_closed.png')
        print(errs);await b.close()
asyncio.run(main())
