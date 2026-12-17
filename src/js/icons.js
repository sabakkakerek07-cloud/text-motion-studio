/* Иконки: линейные SVG в стиле Lucide (MIT), нарисованы для проекта. Вставляются в [data-ic]. */
(function (root) {
  'use strict';
  const P = {
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    maximize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    minimize: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    pencil: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    rotate: '<path d="M21 3v6h-6"/><path d="M21 9a9 9 0 1 0 1.5 6"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    split: '<path d="M8 4H5v16h3M16 4h3v16h-3M12 2v20"/>',
    text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    textPlus: '<path d="M3 7V4h12v3M9 4v16M6 20h6M18 12v8M14 16h8"/>',
    style: '<text x="2" y="18" font-size="15" font-family="Georgia,serif" fill="currentColor" stroke="none">A</text><text x="13" y="19" font-size="11" font-family="Georgia,serif" fill="currentColor" stroke="none">a</text>',
    font: '<path d="M4 20 10 4h1l6 16M6.5 14h8"/><path d="M19 9v11"/>',
    anim: '<circle cx="15" cy="12" r="6"/><path d="M8 6.5a8 8 0 0 0 0 11M4.5 8a6 6 0 0 0 0 8"/>',
    video: '<rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    deselect: '<path d="m15 18-6-6 6-6"/>'
  };
  function svg(name) {
    return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  }
  function apply(scope) {
    const sc = scope || root.document;
    const list = [...sc.querySelectorAll('[data-ic]')];
    if (sc.matches && sc.matches('[data-ic]')) list.unshift(sc); // сама кнопка тоже (иначе play/pause не меняется)
    for (const el of list) {
      const name = el.dataset.ic;
      if (el.dataset.icDone === name) continue;
      const holder = el.querySelector(':scope > svg');
      if (holder) holder.remove();
      el.insertAdjacentHTML('afterbegin', svg(name));
      el.dataset.icDone = name;
    }
  }
  root.TMSIcons = { svg, apply };
})(window);
