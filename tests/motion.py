import json, time
from playwright.sync_api import sync_playwright
APP='http://localhost:8765/index.html'
R=[]
def check(n,c,d=''): R.append((n,bool(c),str(d))); print(('PASS' if c else 'FAIL'),n,'—',d)
Q=lambda pg,js: pg.evaluate(js)
ST="""(sel)=>{const e=document.querySelector(sel);const cs=getComputedStyle(e);return {h:e.hidden,tr:cs.transform,op:cs.opacity,inl:e.style.transform+'|'+e.style.opacity}}"""
def run(reduced=False):
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,accept_downloads=True,reduced_motion='reduce' if reduced else 'no-preference')
        pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
        pg.goto(APP); pg.wait_for_timeout(500)
        pg.set_input_files('#fileVideo','/home/claude/testdata/portrait8.mp4'); pg.wait_for_timeout(1800)
        tag='[reduced] ' if reduced else ''
        # 1 открытие шторки
        pg.evaluate("TMSMobile.addText()")
        pg.wait_for_timeout(40)
        mid=pg.evaluate(ST,'#sheet')
        pg.wait_for_timeout(600)
        pg.fill('#textInput','Привет')
        end=pg.evaluate(ST,'#sheet')
        if not reduced: check(tag+'шторка в движении сразу после открытия', mid['tr']!='none' or mid['inl']!='|', mid)
        check(tag+'шторка открыта, стили очищены', (not end['h']) and end['tr']=='none' and end['inl']=='|' and end['op']=='1', end)
        # 2 вкладка: полоска
        pg.locator('#sheetTabs button[data-tab=fonts]').click(); pg.wait_for_timeout(450)
        ink=pg.evaluate("()=>{const i=document.querySelector('.tabInk'),b=document.querySelector('#sheetTabs button.on');return {il:i&&i.offsetLeft,iw:i&&i.offsetWidth,bl:b.offsetLeft,bw:b.offsetWidth,t:b.dataset.tab}}")
        check(tag+'полоска под активной вкладкой', ink['il'] is not None and abs(ink['il']-ink['bl'])<=1 and abs(ink['iw']-ink['bw'])<=1 and ink['t']=='fonts', ink)
        pg.locator('#sheetTabs button[data-tab=anim]').click(); pg.wait_for_timeout(450)
        ink=pg.evaluate("()=>{const i=document.querySelector('.tabInk'),b=document.querySelector('#sheetTabs button.on');return {il:i.offsetLeft,iw:i.offsetWidth,bl:b.offsetLeft,bw:b.offsetWidth}}")
        check(tag+'полоска переехала на «Анимации»', abs(ink['il']-ink['bl'])<=1 and abs(ink['iw']-ink['bw'])<=1, ink)
        # 3 малое перетаскивание — возврат
        box=pg.locator('#sheetGrab').bounding_box(); x=box['x']+box['width']/2; y=box['y']+box['height']/2
        pg.mouse.move(x,y); pg.mouse.down(); 
        for i in range(1,5): pg.mouse.move(x,y+i*10); pg.wait_for_timeout(16)
        drag=pg.evaluate(ST,'#sheet'); 
        pg.mouse.up(); pg.wait_for_timeout(600)
        back=pg.evaluate(ST,'#sheet')
        check(tag+'шторку потянули вниз (сдвиг виден)', drag['tr']!='none', drag['tr'])
        check(tag+'малый сдвиг: шторка вернулась', (not back['h']) and back['tr']=='none' and back['inl']=='|', back)
        # 4 большое перетаскивание — закрытие
        box=pg.locator('#sheetGrab').bounding_box(); x=box['x']+box['width']/2; y=box['y']+box['height']/2
        pg.mouse.move(x,y); pg.mouse.down()
        for i in range(1,13): pg.mouse.move(x,y+i*25); pg.wait_for_timeout(16)
        pg.mouse.up(); pg.wait_for_timeout(600)
        closed=pg.evaluate(ST,'#sheet'); 
        check(tag+'большой сдвиг: шторка закрылась', closed['h'], closed)
        # 5 повторное открытие
        pg.evaluate("TMSMobile.openSheet('styles')"); pg.wait_for_timeout(600)
        again=pg.evaluate(ST,'#sheet')
        check(tag+'после закрытия жестом шторка открывается снова', (not again['h']) and again['tr']=='none', again)
        # 6 быстро: закрыть и сразу открыть
        pg.evaluate("TMSMobile.closeSheet(); setTimeout(()=>TMSMobile.openSheet('styles'),60)"); pg.wait_for_timeout(800)
        fast=pg.evaluate(ST,'#sheet')
        check(tag+'закрыть и сразу открыть: шторка остаётся открытой', (not fast['h']) and fast['tr']=='none' and fast['op']=='1', fast)
        pg.evaluate("TMSMobile.closeSheet()"); pg.wait_for_timeout(600)
        check(tag+'закрытие кнопкой', pg.evaluate(ST,'#sheet')['h'])
        # 7 экспорт
        pg.locator('.exportBtn').click(); pg.wait_for_timeout(600)
        m=pg.evaluate(ST,'#expModal'); bx=pg.evaluate(ST,'#expModal .modalBox')
        check(tag+'окно экспорта открыто, стили очищены', (not m['h']) and m['op']=='1' and bx['tr']=='none' and bx['inl']=='|', (m,bx))
        pg.locator('#expClose').click(); pg.wait_for_timeout(600)
        check(tag+'окно экспорта закрылось', pg.evaluate(ST,'#expModal')['h'])
        # 8 экраны
        pg.locator('#btnHome').click(); pg.wait_for_timeout(700)
        home=pg.evaluate(ST,'#home')
        check(tag+'главная показана, стили очищены', pg.evaluate("document.getElementById('home').classList.contains('active')") and home['op']=='1' and home['tr']=='none' and home['inl']=='|', home)
        # 9 play/pause
        pg.locator('.draft').first.click(); pg.wait_for_timeout(1500)
        pg.locator('#btnPlay').click(); pg.wait_for_timeout(400)
        pl=pg.evaluate("()=>{const s=document.querySelector('#btnPlay svg');return {ic:document.getElementById('btnPlay').dataset.ic,inl:s.style.transform+'|'+s.style.opacity}}")
        check(tag+'play→pause, иконка без остаточных стилей', pl['ic']=='pause' and pl['inl']=='|', pl)
        pg.locator('#btnPlay').click(); pg.wait_for_timeout(300)
        # 10 панель
        tb=pg.evaluate("()=>[...document.querySelectorAll('#toolBar .tool')].map(e=>e.style.opacity+'|'+e.style.transform)")
        check(tag+'кнопки панели без остаточных стилей', all(t=='|' for t in tb), tb)
        check(tag+'ошибок в консоли нет', not errs, errs[:4])
        b.close()
run(False); run(True)
print(f"{sum(1 for r in R if r[1])}/{len(R)}")
