import time
from playwright.sync_api import sync_playwright
APP='http://localhost:8765/index.html'
R=[]; errs=[]
def check(n, ok, info=''):
    R.append(ok); print(('PASS ' if ok else 'FAIL ')+n+(' — '+str(info) if info!='' else ''), flush=True)
import math
Math_round=lambda v: math.floor(v+0.5)
def L(pg, js): return pg.evaluate(js)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required','--no-sandbox'])
    pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True).new_page()
    pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(APP); pg.wait_for_timeout(400)
    pg.set_input_files('#fileVideo','/home/claude/testdata/portrait8.mp4')
    pg.wait_for_function("document.getElementById('video').readyState>=2", timeout=60000)
    pg.wait_for_function("TMSMobile.thumbCount>=8", timeout=60000); pg.wait_for_timeout(600)
    L(pg,"TMSMobile.addText(); document.getElementById('textInput').value='Привет'; document.getElementById('textInput').dispatchEvent(new Event('input'))")
    pg.wait_for_timeout(200); pg.locator('#btnSheetDone').click(); pg.wait_for_timeout(400)
    # видео показывает <video>, холст прозрачный
    vr=pg.locator('#video').bounding_box(); cr=pg.locator('#canvas').bounding_box()
    check('видео стоит ровно под холстом', all(abs(vr[k]-cr[k])<1 for k in ('x','y','width','height')), (vr,cr))
    a=L(pg,"(()=>{const c=document.getElementById('canvas');return c.getContext('2d').getImageData(2,2,1,1).data[3]})()")
    check('холст не перерисовывает видео (фон прозрачный)', a==0, a)
    check('раскадровка не пустая', L(pg,"TMSMobile.thumbCount")>0)
    pg.locator('#btnPlay').click(); pg.wait_for_timeout(300)
    check('Play: иконка стала паузой', L(pg,"document.getElementById('btnPlay').dataset.ic")=='pause' and L(pg,"!!document.querySelector('#btnPlay svg path[d^=\"M8 5\"]')"))
    x0=L(pg,"document.getElementById('tlTrack').getBoundingClientRect().left"); pg.wait_for_timeout(700)
    x1=L(pg,"document.getElementById('tlTrack').getBoundingClientRect().left")
    ph=L(pg,"document.querySelector('.playhead').getBoundingClientRect().left")
    check('при Play лента стоит на месте', abs(x1-x0)<0.6, (round(x0,1),round(x1,1)))
    check('…а курсор едет по ней', ph>195+10, round(ph,1))
    pg.locator('#btnPlay').click(); pg.wait_for_timeout(700)
    check('пауза: иконка снова «играть»', L(pg,"document.getElementById('btnPlay').dataset.ic")=='play')
    check('…курсор вернулся в центр', abs(L(pg,"document.querySelector('.playhead').getBoundingClientRect().left")-194)<3)
    # воспроизведение
    L(pg,"TMSMobile.seekTo(1)"); pg.wait_for_timeout(500)
    pg.locator('#btnPlay').click()
    samples=L(pg,"""new Promise(r=>{const s=[];const t0=performance.now();(function f(){s.push([performance.now()-t0,TMSMobile.clock]);if(performance.now()-t0<1500)requestAnimationFrame(f);else r(s)})()})""")
    ts=[c for _,c in samples]
    mono=all(ts[i+1]>=ts[i]-1e-6 for i in range(len(ts)-1))
    jumps=max(ts[i+1]-ts[i] for i in range(len(ts)-1))
    check('после Play время сразу идёт от точки, назад не прыгает', ts[0]>=0.99 and mono, (round(ts[0],3),mono))
    check('ход ровный (шаг ≤ 0.1 с)', jumps<=0.1, round(jumps,3))
    check('за 1.5 с прошло ~1.5 с', 1.2<ts[-1]-ts[0]<1.7, round(ts[-1]-ts[0],3))
    drift=L(pg,"Math.abs(document.getElementById('video').currentTime-TMSMobile.clock)")
    check('видео и текст синхронны (< 0.15 с)', drift<0.15, round(drift,3))
    pg.locator('#btnPlay').click(); pg.wait_for_timeout(400)
    c=L(pg,"TMSMobile.clock"); vt=L(pg,"document.getElementById('video').currentTime")
    check('пауза: кадр видео там же, где курсор', abs(c-vt)<0.05, (round(c,3),round(vt,3)))
    # перемотка пальцем и сразу Play — без отката
    tb=pg.locator('#videoRow').bounding_box(); y=tb['y']+tb['height']/2; x=195
    pg.mouse.move(x,y); pg.mouse.down()
    for i in range(10): pg.mouse.move(x-12*(i+1),y); pg.wait_for_timeout(40)
    pg.wait_for_timeout(150); pg.mouse.up()
    target=L(pg,"TMSMobile.clock")
    pg.locator('#btnPlay').click(); pg.wait_for_timeout(300)
    c=L(pg,"TMSMobile.clock")
    check('перемотал → Play: продолжает с той точки', target<=c<target+0.5, (round(target,3),round(c,3)))
    pg.locator('#btnPlay').click(); pg.wait_for_timeout(200)
    # медленный свайп — без инерции
    L(pg,"TMSMobile.seekTo(4)"); pg.wait_for_timeout(300)
    pg.mouse.move(x,y); pg.mouse.down()
    for i in range(8): pg.mouse.move(x-5*(i+1),y); pg.wait_for_timeout(60)
    pg.wait_for_timeout(200); pg.mouse.up(); a1=L(pg,"TMSMobile.clock"); pg.wait_for_timeout(300); a2=L(pg,"TMSMobile.clock")
    check('медленно отпустил — остановилось сразу', abs(a2-a1)<1e-6, (round(a1,3),round(a2,3)))
    # быстрый свайп — инерция
    L(pg,"TMSMobile.seekTo(1)"); pg.wait_for_timeout(300)
    pg.mouse.move(x+100,y); pg.mouse.down()
    for i in range(6): pg.mouse.move(x+100-25*(i+1),y); pg.wait_for_timeout(12)
    pg.mouse.up(); r0=L(pg,"TMSMobile.clock")
    pg.wait_for_timeout(150); r1=L(pg,"TMSMobile.clock"); pg.wait_for_timeout(1500); r2=L(pg,"TMSMobile.clock"); pg.wait_for_timeout(500); r3=L(pg,"TMSMobile.clock")
    check('быстрый свайп: после отпускания едет дальше', r1>r0+0.05, (round(r0,3),round(r1,3)))
    check('…замедляется и сам останавливается', r2>r1 and abs(r3-r2)<1e-6, (round(r2,3),round(r3,3)))
    vt=L(pg,"document.getElementById('video').currentTime")
    check('после инерции кадр видео на месте', abs(vt-r3)<0.05, (round(vt,3),round(r3,3)))
    # касание во время инерции — стоп, выделение не меняется
    L(pg,"TMSMobile.seekTo(1); TMS.store.select(TMS.store.S.layers[0].id)"); pg.wait_for_timeout(300)
    pg.mouse.move(x+100,y); pg.mouse.down()
    for i in range(6): pg.mouse.move(x+100-25*(i+1),y); pg.wait_for_timeout(12)
    pg.mouse.up(); pg.wait_for_timeout(120)
    pg.mouse.click(x,y); f1=L(pg,"TMSMobile.clock"); pg.wait_for_timeout(300); f2=L(pg,"TMSMobile.clock")
    check('тап во время инерции — останавливает', abs(f2-f1)<1e-6, (round(f1,3),round(f2,3)))
    check('…и не снимает выделение', L(pg,"TMS.store.S.selectedId")==L(pg,"TMS.store.S.layers[0].id"))
    # притяжение клипа к курсору
    L(pg,"TMS.store.mutate(s=>{s.layers[0].start=1;s.layers[0].end=3}); TMS.store.select(TMS.store.S.layers[0].id); TMSMobile.seekTo(4)"); pg.wait_for_timeout(300)
    clip=pg.locator('.textClip.sel').bounding_box(); pps=L(pg,"TMSMobile.pps")
    cx,cy=clip['x']+clip['width']/2, clip['y']+clip['height']/2
    dx=(4-1)*pps-6  # не доводим 6 px до курсора
    pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+dx/2,cy,steps=4)
    pg.mouse.move(cx+dx,cy,steps=4); vis=L(pg,"!document.getElementById('snapLine').hidden"); pg.mouse.up(); pg.wait_for_timeout(200)
    st=L(pg,"TMS.store.S.layers[0].start")
    check('клип прилипает к курсору', abs(st-4)<1e-6, round(st,4))
    check('линия притяжения видна во время переноса', vis)
    check('после отпускания линия скрыта', L(pg,"document.getElementById('snapLine').hidden"))
    L(pg,"TMS.store.undo()"); check('отмена возвращает клип', abs(L(pg,"TMS.store.S.layers[0].start")-1)<1e-6)
    # автопрокрутка: тянем правый край клипа к краю экрана и держим
    L(pg,"TMS.store.mutate(s=>{s.layers[0].start=0.5;s.layers[0].end=1.5}); TMS.store.select(TMS.store.S.layers[0].id); TMSMobile.seekTo(1)"); pg.wait_for_timeout(300)
    tr=pg.locator('.textClip.sel .trim.r').bounding_box(); tx,ty=tr['x']+tr['width']/2, tr['y']+tr['height']/2
    c0=L(pg,"TMSMobile.clock")
    pg.mouse.move(tx,ty); pg.mouse.down(); pg.mouse.move(380,ty,steps=6); pg.wait_for_timeout(500)
    c1=L(pg,"TMSMobile.clock"); e1=L(pg,"TMS.store.S.layers[0].end"); pg.mouse.up(); pg.wait_for_timeout(200)
    check('у края экрана лента едет сама', c1>c0+0.8, (round(c0,2),round(c1,2)))
    check('…и край клипа едет вместе с пальцем', e1>c1-0.01 and e1>2.5, (round(e1,2),round(c1,2)))
    # покадровая точность и кнопки кадров
    L(pg,"TMSMobile.seekTo(2)"); pg.wait_for_timeout(200)
    pg.locator('#btnNext').click(); pg.wait_for_timeout(150)
    check('кнопка «кадр вперёд» = 1/30 с', abs(L(pg,"TMSMobile.clock")-(2+1/30))<1e-4, L(pg,"TMSMobile.clock"))
    pg.locator('#btnPrev').click(); pg.locator('#btnPrev').click(); pg.wait_for_timeout(150)
    check('два кадра назад', abs(L(pg,"TMSMobile.clock")-(2-1/30))<1e-4)
    check('время со счётчиком кадров', L(pg,"document.getElementById('clock').textContent")=='00:01:29', L(pg,"document.getElementById('clock').textContent"))
    L(pg,"TMSMobile.seekTo(3.0123)"); check('перемотка встаёт на кадр', abs(L(pg,"TMSMobile.clock")*30-round_(L(pg,"TMSMobile.clock")*30))<1e-6 if False else abs(L(pg,"TMSMobile.clock")*30-Math_round(L(pg,"TMSMobile.clock")*30))<1e-6)
    # зум не ломает ленту, пределы работают
    L(pg,"for(let i=0;i<30;i++){TMSMobile.seekTo(1)}"); 
    check('нет ошибок на странице', not errs, errs[:3])
    print(f'{sum(R)}/{len(R)}')
