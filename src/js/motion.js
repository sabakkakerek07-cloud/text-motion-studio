/* Анимации интерфейса: шторка, окно экспорта, экраны, вкладки, кнопки.
 * Движок — anime.js (MIT). При включённом «Уменьшении движения» в системе всё применяется сразу, без анимации. */
import { animate } from 'animejs';

const reduced = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const live = new WeakMap();

// Запускает анимацию элемента; предыдущая на нём отменяется. Инлайн-стили после конца убираются.
function run(el, props, { duration = 260, ease = 'outQuint', clear = ['transform', 'opacity'], done } = {}) {
  const prev = live.get(el);
  if (prev) { try { prev.cancel(); } catch (e) { /* уже закончена */ } live.delete(el); }
  const finish = () => {
    live.delete(el);
    for (const k of clear) el.style[k] = '';
    if (done) done();
  };
  if (reduced()) { finish(); return null; }
  const a = animate(el, { ...props, duration, ease, onComplete: finish });
  live.set(el, a);
  return a;
}

const px = (el) => (el.offsetHeight || 400) + 24;
let dragY = 0; // текущий сдвиг шторки при перетаскивании (px)

const M = {
  reduced,

  sheetIn(sheet) {
    dragY = 0;
    run(sheet, { translateY: [px(sheet), 0], opacity: [0.4, 1] }, { duration: 340, ease: 'outQuint' });
  },
  // from — откуда уходит (если шторку уже потянули), done — когда спрятать элемент
  sheetOut(sheet, done) {
    const from = dragY; dragY = 0;
    run(sheet, { translateY: [from, px(sheet)], opacity: [1, 0.6] }, { duration: 220, ease: 'inQuad', done });
  },

  // Потянуть шторку за ручку вниз, чтобы закрыть (быстрый свайп тоже закрывает)
  bindSheetDrag(grab, sheet, onDismiss) {
    let id = null, y0 = 0, t0 = 0, lastY = 0, lastT = 0, v = 0;
    grab.addEventListener('pointerdown', (e) => {
      id = e.pointerId; y0 = lastY = e.clientY; t0 = lastT = performance.now(); v = 0;
      const prev = live.get(sheet); if (prev) { try { prev.cancel(); } catch (x) { /* ок */ } live.delete(sheet); }
      try { grab.setPointerCapture(id); } catch (x) { /* синтетический указатель */ }
    });
    grab.addEventListener('pointermove', (e) => {
      if (id !== e.pointerId) return;
      const now = performance.now();
      dragY = Math.max(0, e.clientY - y0);
      sheet.style.transform = `translateY(${dragY}px)`;
      const dt = now - lastT;
      if (dt > 0) v = 0.8 * v + 0.2 * ((e.clientY - lastY) / dt);
      lastY = e.clientY; lastT = now;
    });
    const end = (e) => {
      if (id !== e.pointerId) return;
      id = null;
      const h = sheet.offsetHeight || 400;
      if (dragY > h * 0.28 || v > 0.7) { onDismiss(); return; }
      const from = dragY; dragY = 0;
      run(sheet, { translateY: [from, 0] }, { duration: 300, ease: 'outBack' });
    };
    grab.addEventListener('pointerup', end);
    grab.addEventListener('pointercancel', end);
  },

  modalIn(modal) {
    const box = modal.querySelector('.modalBox');
    run(modal, { opacity: [0, 1] }, { duration: 200, ease: 'outQuad' });
    if (box) run(box, { translateY: [px(box), 0] }, { duration: 320, ease: 'outQuint' });
  },
  modalOut(modal, done) {
    const box = modal.querySelector('.modalBox');
    if (box) run(box, { translateY: [0, px(box)] }, { duration: 200, ease: 'inQuad' });
    run(modal, { opacity: [1, 0] }, { duration: 200, ease: 'inQuad', done });
  },

  // Смена экрана: лёгкий сдвиг и появление. dir: 1 — вперёд, -1 — назад
  screenIn(el, dir = 1) {
    run(el, { opacity: [0, 1], translateX: [dir * 22, 0] }, { duration: 240, ease: 'outCubic' });
  },

  // Кнопки панели появляются по очереди
  stagger(items) {
    [...items].forEach((el, i) => {
      setTimeout(() => run(el, { opacity: [0, 1], translateY: [10, 0] }, { duration: 220, ease: 'outCubic' }), i * 22);
    });
  },

  // Иконка play/pause «вспыхивает» при смене
  pop(el) {
    const s = el.querySelector('svg');
    if (s) run(s, { scale: [0.6, 1], opacity: [0, 1] }, { duration: 180, ease: 'outBack' });
  },

  // Полоска под вкладками плавно переезжает к активной
  moveInk(tabs) {
    let ink = tabs.querySelector('.tabInk');
    const on = tabs.querySelector('button.on');
    if (!on) return;
    if (!ink) { ink = document.createElement('i'); ink.className = 'tabInk'; tabs.append(ink); ink.dataset.placed = ''; }
    const left = on.offsetLeft, width = on.offsetWidth;
    if (!width) return; // шторка скрыта
    // активная вкладка всегда целиком на виду
    const vis0 = tabs.scrollLeft, vis1 = vis0 + tabs.clientWidth;
    if (left < vis0 + 14) tabs.scrollTo({ left: Math.max(0, left - 14), behavior: reduced() ? 'auto' : 'smooth' });
    else if (left + width > vis1 - 14) tabs.scrollTo({ left: left + width - tabs.clientWidth + 14, behavior: reduced() ? 'auto' : 'smooth' });
    if (!ink.dataset.placed || reduced()) {
      ink.style.left = left + 'px'; ink.style.width = width + 'px'; ink.dataset.placed = '1';
      return;
    }
    const a = live.get(ink); if (a) { try { a.cancel(); } catch (x) { /* ок */ } }
    live.set(ink, animate(ink, { left, width, duration: 260, ease: 'outQuint', onComplete: () => live.delete(ink) }));
  },
  resetInk(tabs) { const ink = tabs.querySelector('.tabInk'); if (ink) ink.dataset.placed = ''; }
};

window.TMSMotion = M;
