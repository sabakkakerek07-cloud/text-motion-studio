import { createStore } from 'zustand/vanilla';
import { temporal } from 'zundo';
/* Text Motion Studio — состояние проекта, история (Undo/Redo), шаблоны, сохранение. */
(function (root) {
  'use strict';
  const TMS = (root.TMS = root.TMS || {});
  const clamp = TMS.clamp;
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // Значения по умолчанию слоя. Ключи совпадают с V2, поэтому старые проекты открываются.
  const DEFAULTS = {
    text: 'Текст', start: 0, end: 3,
    x: 50, y: 50, size: 58, weight: '700', font: 'Arial', color: '#ffffff',
    spacing: -2, opacity: 100,
    rotation: 0, skewX: 0, skewY: 0, scaleX: 100, scaleY: 100, rx: 0, ry: 0, perspective: 700,
    path: 'line', radius: 95, arc: 150, offset: 0, oval: 75, fit: true,
    glow: 0, glowColor: '#ffda29', glowBlur: 18,
    shadow: 45, shadowColor: '#000000', sx: 5, sy: 8, shadowBlur: 12,
    stroke: 0, strokeColor: '#000000',
    preset: 'fly', dir: 'right', speed: 2, letterSpeed: 1, distance: 100, motionBlur: 0, entryBlur: 0, fadeOut: 0.32,
    letterAmp: 40, letterDelay: 0.06, letterFreq: 1.8, letterDecay: 5, autoLetters: true,
    curve: TMS.FINAL_CURVE
  };

  // Параметры интерфейса: [ключ, подпись, мин, макс, шаг, единица]
  const CONTROLS = {
    style: [
      ['size', 'Размер', 10, 170, 1, ' px'],
      ['spacing', 'Интервал букв', -8, 24, 0.1, ' px'],
      ['opacity', 'Непрозрачность', 0, 100, 1, '%']
    ],
    motion: [
      ['speed', 'Скорость прилёта слова', 0.3, 3, 0.05, '×'],
      ['distance', 'Расстояние прилёта', 0, 200, 5, '%'],
      ['motionBlur', 'Motion Blur', 0, 12, 0.5, ' px'],
      ['entryBlur', 'Размытие появления', 0, 20, 0.5, ' px'],
      ['fadeOut', 'Исчезновение в конце', 0, 1.5, 0.01, ' с']
    ],
    letters: [
      ['letterAmp', 'Сила отскока букв', 0, 100, 1, ' px'],
      ['letterDelay', 'Задержка между буквами', 0, 0.15, 0.005, ' с'],
      ['letterFreq', 'Частота отскока', 0.5, 3, 0.1, ' Гц'],
      ['letterDecay', 'Затухание отскока', 2, 15, 0.1, ''],
      ['letterSpeed', 'Скорость букв', 0.5, 3, 0.05, '×']
    ],
    geometry: [
      ['x', 'Позиция X', -25, 125, 0.1, '%'],
      ['y', 'Позиция Y', -25, 125, 0.1, '%'],
      ['rotation', 'Поворот', -180, 180, 1, '°'],
      ['skewX', 'Наклон X', -45, 45, 1, '°'],
      ['skewY', 'Наклон Y', -45, 45, 1, '°'],
      ['scaleX', 'Ширина', 20, 200, 1, '%'],
      ['scaleY', 'Высота', 20, 200, 1, '%']
    ],
    wall: [
      ['rx', 'Стена: поворот X', -70, 70, 1, '°'],
      ['ry', 'Стена: поворот Y', -70, 70, 1, '°'],
      ['perspective', 'Перспектива', 160, 1500, 10, ' px']
    ],
    arc: [
      ['radius', 'Радиус контура', 25, 200, 1, ' px'],
      ['arc', 'Угол дуги', 15, 360, 1, '°'],
      ['offset', 'Положение по контуру', -180, 180, 1, '°'],
      ['oval', 'Высота овала', 30, 150, 1, '%']
    ],
    glow: [
      ['glow', 'Сила свечения', 0, 100, 1, '%'],
      ['glowBlur', 'Радиус свечения', 0, 60, 1, ' px']
    ],
    shadow: [
      ['shadow', 'Сила тени', 0, 100, 1, '%'],
      ['sx', 'Тень X', -40, 40, 1, ' px'],
      ['sy', 'Тень Y', -40, 40, 1, ' px'],
      ['shadowBlur', 'Размытие тени', 0, 50, 1, ' px']
    ],
    stroke: [
      ['stroke', 'Толщина обводки', 0, 8, 0.1, ' px']
    ]
  };
  const COLOR_KEYS = { color: 'Цвет текста', glowColor: 'Цвет свечения', shadowColor: 'Цвет тени', strokeColor: 'Цвет обводки' };
  const PATHS = ['line', 'up', 'down', 'circle', 'oval'];
  const PRESETS = ['fly', 'bounce', 'wave', 'fade', 'zoom', 'none'];

  // Ключи, которые НЕ входят в стиль (шаблон и наследование их не переносят)
  const NOT_STYLE = ['id', 'text', 'start', 'end', 'x', 'y'];

  function newId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

  function makeLayer(o) { return Object.assign(clone(DEFAULTS), { id: newId() }, clone(o || {})); }

  // Приводит слой из файла/шаблона к допустимым значениям
  function cleanLayer(o) {
    const l = makeLayer();
    if (!o || typeof o !== 'object') return l;
    for (const [k, v] of Object.entries(DEFAULTS)) {
      if (k === 'curve') continue;
      if (typeof v === 'number' && Number.isFinite(o[k])) l[k] = o[k];
      else if (typeof v === 'string' && typeof o[k] === 'string') l[k] = o[k].slice(0, 500);
      else if (typeof v === 'boolean' && typeof o[k] === 'boolean') l[k] = o[k];
    }
    for (const items of Object.values(CONTROLS)) {
      for (const [k, , a, b] of items) l[k] = clamp(l[k], a, b);
    }
    for (const k of Object.keys(COLOR_KEYS)) if (!/^#[0-9a-f]{6}$/i.test(l[k])) l[k] = DEFAULTS[k];
    if (!PATHS.includes(l.path)) l.path = 'line';
    if (!PRESETS.includes(l.preset)) l.preset = 'fly';
    if (!TMS.DIRS[l.dir]) l.dir = 'right';
    if (Array.isArray(o.curve) && o.curve.length === 6 && o.curve.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) {
      l.curve = clone(o.curve);
      l.curve[0] = [0, 0];
      l.curve[5] = [1, 1];
      for (let i = 1; i < 5; i++) {
        l.curve[i][0] = clamp(l.curve[i][0], l.curve[i - 1][0] + 0.001, 1 - (5 - i) * 0.001);
        l.curve[i][1] = clamp(l.curve[i][1], l.curve[i - 1][1], 1);
      }
    }
    l.start = Math.max(0, l.start);
    l.end = Math.max(l.start + 0.05, l.end);
    if (typeof o.id === 'string' && o.id) l.id = o.id.slice(0, 64);
    return l;
  }

  // ---------- состояние ----------
  const S = { layers: [], selectedId: null, duration: 5, videoName: '', fps: 30 };
  // История: zundo (временной слой над zustand). Рабочее состояние S меняется на месте,
  // а в историю попадает снимок после каждого изменения (внутри жеста — один снимок на весь жест).
  const cur = () => ({ layers: clone(S.layers), selectedId: S.selectedId });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const hist = createStore(temporal(() => cur(), { limit: 200, equality: same }));
  const T = () => hist.temporal.getState();
  const listeners = new Set();
  let editing = false, saveTimer = 0;

  function notify(kind) { for (const f of listeners) f(kind); }
  function commit() { hist.setState(cur()); }
  // выбор слоя не пишется в историю, но «до изменения» в ней должен стоять актуальный выбор
  function syncSelection() {
    if (hist.getState().selectedId === S.selectedId) return;
    T().pause(); hist.setState({ selectedId: S.selectedId }); T().resume();
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 400);
  }

  // Изменение данных. history=false — не писать в историю (внутри жеста).
  function mutate(fn, opts) {
    opts = opts || {};
    if (!editing && opts.history !== false) syncSelection();
    fn(S);
    if (!editing && opts.history !== false) commit();
    notify(opts.kind || 'data');
    scheduleSave();
  }

  // Жест (перетаскивание, поле ввода): одна запись в историю на весь жест
  function beginEdit() { if (!editing) syncSelection(); editing = true; }
  function endEdit() {
    if (!editing) return;
    editing = false;
    commit(); // zundo сам пропустит, если ничего не изменилось
    scheduleSave();
  }

  function restore() {
    const p = clone(hist.getState());
    S.layers = p.layers;
    S.selectedId = p.selectedId;
    notify('data');
    scheduleSave();
  }
  function undo() {
    if (editing || !T().pastStates.length) return;
    T().undo();
    restore();
  }
  function redo() {
    if (editing || !T().futureStates.length) return;
    T().redo();
    restore();
  }
  function resetHistory() {
    T().pause();
    hist.setState(cur());
    T().resume();
    T().clear();
  }

  function selected() { return S.layers.find((l) => l.id === S.selectedId) || null; }
  function select(id) {
    if (S.selectedId === id) return;
    S.selectedId = id;
    notify('select');
    scheduleSave();
  }

  function addLayer(o, opts) {
    const l = makeLayer(o);
    mutate((st) => { st.layers.push(l); st.selectedId = l.id; }, opts);
    return l;
  }
  function removeSelected() {
    const cur = selected();
    if (!cur) return;
    mutate((st) => {
      const i = st.layers.indexOf(cur);
      st.layers.splice(i, 1);
      st.selectedId = (st.layers[i] || st.layers[i - 1] || { id: null }).id;
    });
  }
  function duplicateSelected() {
    const cur = selected();
    if (!cur) return;
    const copy = clone(cur);
    copy.id = newId();
    copy.x = clamp(cur.x + 4, -25, 125);
    copy.y = clamp(cur.y + 5, -25, 125);
    mutate((st) => { st.layers.push(copy); st.selectedId = copy.id; });
  }

  // ---------- стиль: наследование и шаблоны ----------
  function styleOf(l) {
    const s = clone(l);
    for (const k of NOT_STYLE) delete s[k];
    return s;
  }
  // Новый текст берёт стиль выбранного (или последнего) слоя, но ставится рядом, а не поверх
  function inheritedLayerData(text, start, end) {
    const base = selected() || S.layers[S.layers.length - 1];
    const style = base ? styleOf(base) : {};
    const y = base ? clamp(base.y + 9, -25, 125) : 50;
    return Object.assign({}, DEFAULTS, style, { text, start, end, y, x: base ? base.x : 50 });
  }
  function applyStyleToSelected(p) {
    const cur = selected();
    if (!cur) return;
    const patch = styleOf(cleanLayer(Object.assign(clone(cur), clone(p))));
    mutate((st) => {
      const l = st.layers.find((x) => x.id === cur.id);
      if (l) Object.assign(l, patch);
    });
  }

  const TEMPLATE_KEY = 'tms-desktop-templates-v1';
  const templates = {};
  function loadTemplates() {
    try { Object.assign(templates, JSON.parse(localStorage.getItem(TEMPLATE_KEY) || '{}')); } catch (e) { /* пусто */ }
  }
  function saveTemplates() {
    try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify(templates)); } catch (e) { /* квота */ }
  }
  function saveTemplate(name) {
    const cur = selected();
    if (!cur || !name) return false;
    templates[name] = styleOf(cur);
    saveTemplates();
    notify('templates');
    return true;
  }
  function deleteTemplate(name) { delete templates[name]; saveTemplates(); notify('templates'); }
  function applyTemplate(name) { if (templates[name]) applyStyleToSelected(templates[name]); }
  function templateJSON(name) { return JSON.stringify({ format: 'tms-template', version: 2, style: templates[name] || styleOf(selected() || {}) }, null, 2); }
  function importTemplateJSON(text) {
    const p = JSON.parse(text);
    if (!p || typeof p.style !== 'object') throw new Error('bad template');
    applyStyleToSelected(p.style);
  }

  // ---------- проект (файл и автосохранение) ----------
  function projectData() {
    return { format: 'text-motion-studio', version: 2, videoName: S.videoName, duration: S.duration, fps: S.fps, selectedId: S.selectedId, layers: clone(S.layers) };
  }
  function loadProjectData(p) {
    if (!p || !Array.isArray(p.layers)) throw new Error('Некорректный проект');
    S.layers = p.layers.slice(0, 200).map(cleanLayer);
    S.selectedId = S.layers.some((l) => l.id === p.selectedId) ? p.selectedId : (S.layers[0] ? S.layers[0].id : null);
    if (typeof p.videoName === 'string') S.videoName = p.videoName;
    if (Number.isFinite(p.duration) && !S.hasVideo) S.duration = clamp(p.duration, 0.5, 3600);
    if (Number.isFinite(p.fps)) S.fps = clamp(p.fps, 1, 240);
    resetHistory();
    notify('data');
    scheduleSave();
  }
  const PROJECT_KEY = 'tms-desktop-project-v2';
  function persist() {
    try { localStorage.setItem(PROJECT_KEY, JSON.stringify(projectData())); } catch (e) { /* квота */ }
  }
  function restoreAutosave() {
    try {
      const raw = localStorage.getItem(PROJECT_KEY) || localStorage.getItem('tm-studio-v1');
      if (raw) loadProjectData(JSON.parse(raw));
    } catch (e) { /* повреждённое автосохранение игнорируем */ }
  }

  // ---------- публичный API ----------
  TMS.DEFAULTS = DEFAULTS;
  TMS.CONTROLS = CONTROLS;
  TMS.COLOR_KEYS = COLOR_KEYS;
  TMS.PATHS = PATHS;
  TMS.PRESETS = PRESETS;
  TMS.cleanLayer = cleanLayer;
  TMS.store = {
    S, templates,
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    mutate, beginEdit, endEdit, undo, redo, select, selected, addLayer, removeSelected, duplicateSelected,
    inheritedLayerData, applyStyleToSelected,
    loadTemplates, saveTemplate, deleteTemplate, applyTemplate, templateJSON, importTemplateJSON,
    projectData, loadProjectData, restoreAutosave, persist,
    canUndo: () => T().pastStates.length > 0, canRedo: () => T().futureStates.length > 0,
    resetHistory
  };
})(window);
