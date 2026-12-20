import asyncio,sys
from playwright.async_api import async_playwright
W,H=int(sys.argv[1]),int(sys.argv[2]);out=sys.argv[3];mode=sys.argv[4] if len(sys.argv)>4 else 'base'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':W,'height':H},has_touch=True);errs=[];pg.on('pageerror',lambda e:errs.append(str(e)[:300]))
        await pg.goto('http://localhost:8765/index.html');await pg.wait_for_timeout(1500);await pg.click('#pNew');await pg.wait_for_timeout(300)
        await pg.set_input_files('#fMedia',['/tmp/t60.mp4']);await pg.wait_for_timeout(2500)
        await pg.evaluate("()=>{const t=__t();t.ACT.addTXM();t.ACT.addTXM();const o=t.S.ov;o[0].tf.y=.3;o[1].tf.y=.7;o[1].txm.text='Второй текст'}")
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=out+'_a.png')
        await pg.click('#shDone');await pg.wait_for_timeout(400);await pg.screenshot(path=out+'_b.png')
        print(errs);await b.close()
asyncio.run(main())
