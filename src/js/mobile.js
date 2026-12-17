/* Text Motion Studio — мобильный редактор (iPhone, Safari).
 * Схема экранов повторяет CapCut (replica/recon.md), функции — только наши.
 * Движок, хранилище, экспорт — общие с десктопом. */
(function (root) {
  'use strict';
  const TMS = root.TMS, st = TMS.store, S = st.S, LW = TMS.LOGICAL_W;
  const $ = (id) => root.document.getElementById(id);
  const clamp = TMS.clamp;
  const D = root.TMSDrafts, I = root.TMSIcons, M = root.TMSMotion;
  const h = (tag, cls, text) => { const e = root.document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ---------- элементы ----------
  const canvas = $('canvas'), stage = $('stage'), video = $('video'), selBox = $('selBox');
  const timeline = $('timeline'), tlTrack = $('tlTrack'), ruler = $('ruler'), videoRow = $('videoRow'), textRows = $('textRows');
  const toolBar = $('toolBar'), sheet = $('sheet'), sheetBody = $('sheetBody'), textInput = $('textInput');
  const btnPlay = $('btnPlay'), clockEl = $('clock'), clockTotal = $('clockTotal'), editorEl = $('editor');

  const media = { video, file: null, duration: 0, width: 0, height: 0 };
  TMS.media = media;
  const env = TMS.makeEnv(canvas, null, LW * 16 / 9);

  let clock = 0, playing = false, dirty = true, tlDirty = true, lastTs = 0, videoURL = '';
  let pps = 60; // пикселей на секунду в таймлайне
  let sheetOpen = false, sheetTab = 'templates', animSub = 'in', styleSub = 'text';
  let project = null; // { id, name, created }
  let gesture = null; // текущий жест на превью
  let previewing = false, previewUntil = 0; // проигрывание появления после выбора анимации
  let thumbs = []; // кадры для раскадровки [{t, url}]
  const dur = () => Math.max(0.5, S.duration || 5);
  const sel = () => st.selected();
  const isActive = (l, t) => t >= l.start && t <= l.end;

  // ---------- общее ----------
  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
  }
  const mmss = (t) => { const s = Math.max(0, Math.floor(t + 1e-6)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  let curScreen = '';
  function show(id) {
    const prev = curScreen; curScreen = id;
    for (const s of root.document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === id);
    if (prev && prev !== id) M.screenIn($(id), id === 'editor' ? 1 : -1);
    if (id === 'editor') { layout(); refresh(); }
    if (id === 'home') renderDrafts();
  }

  // ---------- черновики ----------
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function draftName(d) {
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  let saveTimer = 0;
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 700); }
  function makeThumb() {
    try {
      const c = root.document.createElement('canvas');
      const k = 160 / Math.max(canvas.width, canvas.height);
      c.width = Math.max(1, Math.round(canvas.width * k)); c.height = Math.max(1, Math.round(canvas.height * k));
      c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.7);
    } catch (e) { return ''; }
  }
  async function saveDraft() {
    if (!project || !D) return;
    try {
      draw();
      await D.put({ id: project.id, name: project.name, created: project.created, updated: Date.now(),
        data: st.projectData(), thumb: makeThumb(), hasVideo: !!media.file, videoType: media.file ? media.file.type : '', videoName: S.videoName || '' });
    } catch (e) { /* хранилище недоступно — работаем без черновиков */ }
  }
  async function renderDrafts() {
    const box = $('drafts');
    let list = [];
    try { list = D ? await D.list() : []; } catch (e) { list = []; }
    box.replaceChildren();
    $('homeEmpty').hidden = list.length > 0;
    $('draftsTitle').hidden = list.length === 0;
    for (const d of list) {
      const card = h('button', 'draft');
      if (d.thumb) card.style.backgroundImage = `url("${d.thumb}")`;
      card.append(h('span', 'dName', d.name));
      const del = h('span', 'dDel'); del.dataset.ic = 'x'; del.setAttribute('role', 'button'); del.setAttribute('aria-label', 'Удалить черновик');
      card.append(del);
      card.onclick = async (e) => {
        if (e.target.closest('.dDel')) {
          e.stopPropagation();
          if (root.confirm('Удалить черновик «' + d.name + '»?')) { await D.remove(d.id); renderDrafts(); }
          return;
        }
        openDraft(d.id);
      };
      box.append(card);
    }
    I.apply(box);
  }
  async function openDraft(id) {
    await fontsReady;
    const d = await D.get(id);
    if (!d) return;
    project = { id: d.id, name: d.name, created: d.created };
    resetMedia();
    S.hasVideo = false;
    st.loadProjectData(d.data);
    st.resetHistory();
    let blob = null;
    try { blob = d.hasVideo ? await D.getVideo(id) : null; } catch (e) { blob = null; }
    if (blob) {
      const file = new File([blob], d.videoName || 'video.mp4', { type: d.videoType || blob.type || 'video/mp4' });
      await loadVideo(file, { keepProject: true, skipStore: true });
    } else {
      if (d.hasVideo) toast('Видео этого черновика не найдено. Выбери его заново.');
      clock = 0;
      show('editor');
    }
  }
  function resetMedia() {
    pause();
    media.file = null; media.duration = 0;
    S.hasVideo = false;
    thumbs = [];
    if (videoURL) { root.URL.revokeObjectURL(videoURL); videoURL = ''; }
    video.removeAttribute('src');
    try { video.load(); } catch (e) { /* пусто */ }
  }

  // ---------- видео ----------
  function waitMeta(v) {
    return new Promise((res, rej) => {
      if (v.readyState >= 1 && v.duration) return res();
      const ok = () => { off(); res(); }, bad = () => { off(); rej(new Error('Safari не смог открыть это видео')); };
      const off = () => { v.removeEventListener('loadedmetadata', ok); v.removeEventListener('error', bad); };
      v.addEventListener('loadedmetadata', ok); v.addEventListener('error', bad);
    });
  }
  async function loadVideo(file, opts) {
    opts = opts || {};
    if (!opts.keepProject) {
      project = { id: newId(), created: Date.now(), name: draftName(new Date()) };
      st.loadProjectData({ layers: [] });
      st.resetHistory();
    }
    if (videoURL) root.URL.revokeObjectURL(videoURL);
    videoURL = root.URL.createObjectURL(file);
    video.muted = true;
    video.src = videoURL;
    try {
      await waitMeta(video);
    } catch (e) {
      toast(e.message);
      return;
    }
    stage.classList.add('hasVideo');
    media.file = file; media.duration = video.duration; media.width = video.videoWidth; media.height = video.videoHeight;
    env.logicalH = LW * media.height / Math.max(1, media.width);
    S.hasVideo = true; S.videoName = file.name; S.duration = video.duration; S.fps = S.fps || 30;
    clock = 0;
    seekVideo(0);
    show('editor');
    fitTimeline();
    buildThumbs(file);
    if (!opts.skipStore && D) {
      try { await D.putVideo(project.id, file); }
      catch (e) { toast('Видео не поместилось в память черновика. Текст сохранится, видео — нет.'); }
    }
    scheduleSave();
  }
  // раскадровка для дорожки видео: отдельный элемент, чтобы не мешать превью
  async function buildThumbs(file) {
    thumbs = [];
    const n0 = Math.min(24, Math.max(2, Math.ceil(media.duration || 2)));
    const fast = await TMS.source.thumbnails(file, n0, 104); // декодер: работает и в Safari
    if (fast) { thumbs = fast; tlDirty = true; return; }
    const v = root.document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    const url = root.URL.createObjectURL(file);
    v.src = url;
    try {
      await waitMeta(v);
      const n = Math.min(24, Math.max(2, Math.ceil(v.duration)));
      const c = root.document.createElement('canvas');
      const hgt = 52 * 2; c.height = hgt; c.width = Math.round(hgt * v.videoWidth / Math.max(1, v.videoHeight));
      const g = c.getContext('2d');
      for (let i = 0; i < n; i++) {
        const t = Math.min(v.duration - 0.05, (i + 0.5) * v.duration / n);
        await new Promise((res) => { const to = setTimeout(res, 1500); v.addEventListener('seeked', () => { clearTimeout(to); res(); }, { once: true }); v.currentTime = t; });
        g.drawImage(v, 0, 0, c.width, c.height);
        thumbs.push({ t, url: c.toDataURL('image/jpeg', 0.6), w: c.width / 2 });
        tlDirty = true;
      }
    } catch (e) { /* без раскадровки */ }
    root.URL.revokeObjectURL(url);
    v.removeAttribute('src');
  }

  // перемотка: за раз один запрос, промежуточные отбрасываются — видео успевает за пальцем
  // во время свайпа — быстрая перемотка к ближайшему ключевому кадру (Safari), после — точная
  let seekBusy = false, seekWant = null, seekFast = false, seekTarget = 0;
  function seekVideo(t, fast) {
    if (!media.file) return;
    seekWant = Math.min(t, Math.max(0, media.duration - 0.001));
    seekFast = !!fast && typeof video.fastSeek === 'function';
    if (seekBusy) return;
    startSeek();
  }
  function startSeek() {
    seekBusy = true; seekTarget = seekWant;
    if (seekFast) video.fastSeek(seekWant); else video.currentTime = seekWant;
    seekWant = null;
  }
  video.addEventListener('seeked', () => {
    seekBusy = false;
    if (seekWant != null && !playing) startSeek(); else seekWant = null;
    dirty = true;
  });
  video.addEventListener('ended', () => { if (playing) { clock = dur(); pause(); placeTrack(); } });

  // часы воспроизведения: опорная точка + прошедшее время; видео подтягивает их, если разошлись
  let anchorT = 0, anchorNow = 0;
  const nowMs = () => root.performance.now();
  function reanchor(t) { anchorT = t; anchorNow = nowMs(); }
  let vtLast = -1;
  function playClock() {
    if (!media.file) return Math.max(clock, anchorT + (nowMs() - anchorNow) / 1000);
    // истина — время видео; между его обновлениями считаем сами, но не убегаем вперёд больше чем на 0.1 с
    if (video.seeking || video.paused || video.readyState < 3) return clock;
    const vt = video.currentTime, n = nowMs();
    if (vtLast < 0) { vtLast = vt; return clock; } // ждём, пока видео реально тронется
    if (vt !== vtLast) { vtLast = vt; reanchor(vt); }
    else if (vt === clock) return clock;
    return Math.max(clock, Math.min(vt + 0.1, anchorT + (n - anchorNow) / 1000));
  }
  function seekTo(t, fast) {
    previewing = false; shift = 0; glide = false;
    const fp = fpsOf();
    clock = clamp(Math.round(t * fp + 1e-6) / fp, 0, dur());
    if (!playing) seekVideo(clock, fast);
    dirty = true;
    placeTrack();
  }
  function play() {
    if (sheetOpen) closeSheet();
    stopFling();
    previewing = false;
    if (clock >= dur() - 0.03) clock = 0;
    playing = true;
    btnPlay.dataset.ic = 'pause'; btnPlay.setAttribute('aria-label', 'Пауза'); I.apply(btnPlay); M.pop(btnPlay);
    reanchor(clock); clock0 = clock; shift = 0; glide = false; vtLast = -1;
    if (media.file) {
      // видео уже стоит (или уже едет) на этой точке — не перематываем заново
      const at = seekBusy && seekWant == null && !seekFast ? seekTarget : video.currentTime;
      if (seekWant != null || seekFast || Math.abs(at - clock) > 0.04) { seekBusy = true; seekTarget = clock; video.currentTime = clock; }
      seekWant = null;
      video.muted = false;
      video.play().catch(() => { video.muted = true; video.play().catch(() => { pause(); toast('Браузер не дал запустить видео. Нажми ещё раз.'); }); });
    }
    dirty = true; placeTrack(); refreshSel();
  }
  function pause() {
    if (!playing) return;
    playing = false;
    btnPlay.dataset.ic = 'play'; btnPlay.setAttribute('aria-label', 'Воспроизвести'); I.apply(btnPlay); M.pop(btnPlay);
    if (media.file) { video.pause(); seekVideo(clock); } // кадр видео ровно там же, где текст
    glide = true; // лента плавно встаёт так, чтобы курсор был по центру
    dirty = true; refreshSel();
  }

  // ---------- превью ----------
  let cssW = 0, cssH = 0, offX = 0, offY = 0;
  function layout() {
    const r = stage.getBoundingClientRect();
    const aspect = env.logicalH / LW;
    let w = r.width - 52, hh = w * aspect; // поля как в CapCut
    if (hh > r.height - 8) { hh = r.height - 8; w = hh / aspect; }
    w = Math.max(10, Math.floor(w)); hh = Math.max(10, Math.floor(hh));
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    cssW = w; cssH = hh; offX = Math.round((r.width - w) / 2); offY = Math.round((r.height - hh) / 2);
    Object.assign(canvas.style, { width: w + 'px', height: hh + 'px', left: offX + 'px', top: offY + 'px' });
    Object.assign(video.style, { width: w + 'px', height: hh + 'px', left: offX + 'px', top: offY + 'px' });
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(hh * dpr);
    env.pixelScale = canvas.width / LW;
    dirty = true; tlDirty = true;
  }
  function draw() {
    const useVideo = media.file && video.readyState >= 2;
    env.video = useVideo ? video : null;
    env.videoReady = !!useVideo;
    let layers = S.layers;
    // во время правки выбранный текст виден целиком, без анимации появления (как в CapCut)
    const l = sel();
    if (l && !playing && !previewing && (sheetOpen || (gesture && gesture.type !== 'none'))) {
      layers = S.layers.map((q) => (q.id === l.id ? Object.assign({}, q, { start: clock - 30, end: Math.max(q.end, clock + 1), fadeOut: 0 }) : q));
    }
    TMS.renderFrame(env, layers, clock, { clear: !!media.file });
  }
  // точка экрана -> логические координаты кадра
  function toLogical(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return { x: (cx - r.left) / r.width * LW, y: (cy - r.top) / r.height * env.logicalH };
  }
  // рамка выделения поверх текста
  function refreshSel() {
    const l = sel();
    if (!l || playing || previewing || !(isActive(l, clock) || sheetOpen)) { selBox.hidden = true; return; }
    const lay = TMS.layout(env, l);
    const box = TMS.boxOf(l, lay);
    const k = cssW / LW;
    const w = Math.max(36, box.w * l.scaleX / 100 * k), hh = Math.max(28, box.h * l.scaleY / 100 * k);
    const cx = offX + l.x / 100 * cssW, cy = offY + l.y / 100 * cssH;
    selBox.hidden = false;
    selBox.style.width = w + 'px'; selBox.style.height = hh + 'px';
    selBox.style.transform = `translate(${cx}px, ${cy}px) rotate(${l.rotation}deg) translate(${-w / 2}px, ${-hh / 2}px)`;
  }

  // жесты на превью: тап — выбор, перетаскивание — сдвиг, два пальца — масштаб и поворот
  const pts = new Map();
  function layerById(id) { return S.layers.find((q) => q.id === id); }
  function setLive(id, patch) {
    st.mutate((s) => { const q = s.layers.find((z) => z.id === id); if (q) Object.assign(q, patch); }, { kind: 'live' });
    dirty = true; tlDirty = true;
  }
  function centerClient(l) {
    const r = canvas.getBoundingClientRect();
    return { x: r.left + l.x / 100 * r.width, y: r.top + l.y / 100 * r.height };
  }
  function snapAngle(a) {
    for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(a - s) < 4) return s;
    return a;
  }
  stage.addEventListener('pointerdown', (e) => {
    if (sheetOpen) return;
    const btn = e.target.closest('.hBtn');
    if (btn && btn.id !== 'hRotate') return; // кнопки обрабатывают клик сами
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* касание уже завершено */ }
    stopFling();
    if (playing) pause();
    const l = sel();
    if (pts.size === 2 && l) {
      const [a, b] = [...pts.values()];
      if (gesture && gesture.moved) st.endEdit();
      st.beginEdit();
      gesture = { type: 'pinch', id: l.id, d0: Math.hypot(b.x - a.x, b.y - a.y), a0: Math.atan2(b.y - a.y, b.x - a.x), size0: l.size, rot0: l.rotation, moved: true };
      return;
    }
    if (pts.size > 1) return;
    if (btn && btn.id === 'hRotate' && l) {
      const c = centerClient(l);
      st.beginEdit();
      gesture = { type: 'rotate', id: l.id, c, d0: Math.max(8, Math.hypot(e.clientX - c.x, e.clientY - c.y)), a0: Math.atan2(e.clientY - c.y, e.clientX - c.x), size0: l.size, rot0: l.rotation, moved: true };
      return;
    }
    const p = toLogical(e.clientX, e.clientY);
    const hitId = TMS.hitTest(env, S.layers, clock, p.x, p.y, S.selectedId);
    const onBox = e.target === selBox;
    const id = onBox && l ? l.id : hitId;
    if (!id) { gesture = { type: 'none', x: e.clientX, y: e.clientY }; return; }
    const q = layerById(id);
    gesture = { type: 'move', id, x: e.clientX, y: e.clientY, lx: q.x, ly: q.y, moved: false, wasSel: S.selectedId === id };
    if (S.selectedId !== id) st.select(id);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !gesture) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      setLive(gesture.id, { size: clamp(gesture.size0 * d / gesture.d0, 8, 320), rotation: snapAngle(gesture.rot0 + (ang - gesture.a0) * 180 / Math.PI) });
    } else if (gesture.type === 'rotate') {
      const c = gesture.c;
      const d = Math.hypot(e.clientX - c.x, e.clientY - c.y), ang = Math.atan2(e.clientY - c.y, e.clientX - c.x);
      let rot = gesture.rot0 + (ang - gesture.a0) * 180 / Math.PI;
      rot = ((rot + 540) % 360) - 180;
      setLive(gesture.id, { size: clamp(gesture.size0 * d / gesture.d0, 8, 320), rotation: snapAngle(rot) });
    } else if (gesture.type === 'move') {
      const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
      if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
      if (!gesture.moved) { gesture.moved = true; st.beginEdit(); }
      let nx = gesture.lx + dx / cssW * 100, ny = gesture.ly + dy / cssH * 100;
      if (Math.abs(nx - 50) < 1.2) nx = 50; // притяжение к центру
      if (Math.abs(ny - 50) < 1.2) ny = 50;
      setLive(gesture.id, { x: clamp(nx, -25, 125), y: clamp(ny, -25, 125) });
    }
  });
  function endStage(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (!gesture) return;
    if (gesture.type === 'pinch') {
      if (pts.size === 0) { st.endEdit(); gesture = null; }
      return;
    }
    if (gesture.type === 'rotate') { st.endEdit(); }
    else if (gesture.type === 'move') {
      if (gesture.moved) st.endEdit();
      else if (gesture.wasSel) openSheet('templates', true); // повторный тап по выбранному — правка текста
    } else if (gesture.type === 'none') {
      st.select(null);
    }
    gesture = null;
    dirty = true;
  }
  stage.addEventListener('pointerup', endStage);
  stage.addEventListener('pointercancel', endStage);
  $('hDelete').onclick = () => st.removeSelected();
  $('hEdit').onclick = () => openSheet('templates', true);
  $('hCopy').onclick = () => st.duplicateSelected();

  // ---------- таймлайн ----------
  const LANE = 48;
  function fitTimeline() {
    const w = timeline.clientWidth || 360;
    pps = clamp((w * 0.85) / dur(), minPps(), maxPps());
    tlDirty = true;
  }
  // shift: во время воспроизведения лента стоит на месте, а линия курсора едет по ней
  let shift = 0, clock0 = 0, glide = false;
  const playheadEl = timeline.querySelector('.playhead');
  function trackX() { return timeline.clientWidth / 2 - clock * pps + shift; }
  function lanesOf(layers) {
    const sorted = [...layers].sort((a, b) => a.start - b.start || a.end - b.end);
    const ends = [], map = new Map();
    for (const l of sorted) {
      let k = ends.findIndex((e) => e <= l.start + 1e-6);
      if (k < 0) { k = ends.length; ends.push(0); }
      ends[k] = l.end; map.set(l.id, k);
    }
    return { map, count: ends.length };
  }
  // ---- полоса линейки и кадров рисуется на одном холсте только для видимой части ----
  const tlCanvas = $('tlCanvas'), tlCtx = tlCanvas.getContext('2d');
  let thumbImgs = [], thumbKey = null, colors = null;
  const minPps = () => clamp(((timeline.clientWidth || 360) - 48) / dur(), 4, 60);
  const maxPps = () => 28 * (S.fps || 30); // 1 кадр = 28 px
  const fpsOf = () => S.fps || 30;
  function tc(t) { // 00:02.87 — минуты, секунды, сотые
    const c = Math.round(Math.max(0, t) * 100), sec = Math.floor(c / 100);
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0');
  }
  function syncThumbImgs() {
    if (thumbKey === thumbs) return;
    thumbKey = thumbs;
    thumbImgs = thumbs.map((th) => { const im = new root.Image(); im.onload = () => { tlDirty = true; stripDirty = true; }; im.src = th.url; return { t: th.t, w: th.w, im }; });
  }
  let stripDirty = true;
  function drawStrip() {
    const w = timeline.clientWidth, H = 28 + 8 + 52;
    if (!w) return;
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    if (tlCanvas.width !== Math.round(w * dpr) || tlCanvas.height !== Math.round(H * dpr)) { tlCanvas.width = Math.round(w * dpr); tlCanvas.height = Math.round(H * dpr); }
    if (!colors) { const cs = root.getComputedStyle(root.document.documentElement); colors = { muted: cs.getPropertyValue('--text-2').trim() || '#b8b8be', dim: cs.getPropertyValue('--text-3').trim() || '#8a8a90', bg: cs.getPropertyValue('--handle-bg').trim() || '#0f0f10' }; }
    syncThumbImgs();
    const g = tlCtx, x0 = trackX(), total = dur() * pps;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, H);
    // линейка: подписи на «круглых» шагах, засечки между ними
    const NICE = [1 / 30, 1 / 15, 1 / 6, 0.25, 0.5, 1, 2, 5, 10, 30, 60, 120, 300];
    const step = NICE.find((q) => q * pps >= 64) || 300;
    const minor = step >= 5 ? 5 : step >= 1 ? (step === 1 ? 4 : step === 2 ? 4 : 5) : 5;
    const tA = Math.max(0, -x0 / pps - step), tB = Math.min(dur(), (w - x0) / pps + step);
    g.font = '600 11px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let k = Math.floor(tA / step); k * step <= tB + 1e-9; k++) {
      const t = k * step, x = Math.round(x0 + t * pps) + 0.5;
      g.fillStyle = colors.muted; g.fillRect(x - 0.5, 18, 1, 6);
      g.fillText(step < 1 ? tc(t) : mmss(t), x, 13);
      for (let m = 1; m < minor; m++) {
        const tm = t + step * m / minor; if (tm > dur()) break;
        const xm = Math.round(x0 + tm * pps) + 0.5;
        g.fillStyle = colors.dim; g.fillRect(xm - 0.5, 21, 1, 3);
      }
    }
    // видео: плитки кадров только в видимой области
    const vy = 36, vh = 52, r = 8;
    g.save();
    g.beginPath(); g.roundRect ? g.roundRect(x0, vy, total, vh, r) : g.rect(x0, vy, total, vh);
    g.clip();
    g.fillStyle = media.file ? '#26262a' : '#2a2a2e'; g.fillRect(x0, vy, total, vh);
    if (thumbImgs.length) {
      const tw = thumbImgs[0].w || 30, first = Math.max(0, Math.floor(-x0 / tw)), last = Math.ceil((w - x0) / tw);
      for (let k = first; k <= last; k++) {
        const tt = (k * tw + tw / 2) / pps;
        let best = thumbImgs[0];
        for (const q of thumbImgs) if (Math.abs(q.t - tt) < Math.abs(best.t - tt)) best = q;
        if (best.im.complete && best.im.naturalWidth) g.drawImage(best.im, x0 + k * tw, vy, tw + 0.5, vh);
      }
    }
    g.restore();
  }
  const textEls = new Map();
  function renderTimeline() {
    const width = dur() * pps;
    tlTrack.style.width = width + 'px';
    tlTrack.style.transform = `translateX(${trackX()}px)`;
    drawStrip();
    // текст: элементы переиспользуются, лишнее не пересоздаётся
    const { map, count } = lanesOf(S.layers);
    textRows.style.height = (count ? count * LANE - 4 : 0) + 'px';
    const alive = new Set();
    for (const l of S.layers) {
      alive.add(l.id);
      let c = textEls.get(l.id);
      const selected = l.id === S.selectedId;
      if (!c) {
        c = h('div', 'textClip'); c.dataset.id = l.id;
        c.append(h('span', 'clipLabel', ''));
        textEls.set(l.id, c); textRows.append(c);
      }
      c.classList.toggle('sel', selected);
      c.style.left = l.start * pps + 'px';
      c.style.width = Math.max(20, (l.end - l.start) * pps) + 'px';
      c.style.top = map.get(l.id) * LANE + 'px';
      const lab = c.firstChild, txt = l.text || ' ';
      if (lab.textContent !== txt) lab.textContent = txt;
      const hasTrim = !!c.querySelector('.trim');
      if (selected && !hasTrim) {
        const tl = h('div', 'trim l'); tl.dataset.edge = 'start';
        const tr = h('div', 'trim r'); tr.dataset.edge = 'end';
        c.append(tl, tr);
      } else if (!selected && hasTrim) for (const t of c.querySelectorAll('.trim')) t.remove();
    }
    for (const [id, el] of textEls) if (!alive.has(id)) { el.remove(); textEls.delete(id); }
    $('btnAddTextRow').hidden = S.layers.length > 0;
    clockEl.textContent = tc(clock);
    clockTotal.textContent = tc(dur());
  }
  function placeTrack() {
    if (playing) {
      shift = (clock - clock0) * pps;
      if (timeline.clientWidth / 2 + shift > timeline.clientWidth - 24) { clock0 = clock; shift = 0; } // дошла до края — лента перелистывается
    }
    playheadEl.style.transform = shift ? `translateX(${shift}px)` : '';
    tlTrack.classList.toggle('moving', playing || glide);
    tlTrack.style.transform = `translateX(${trackX()}px)`;
    drawStrip();
    clockEl.textContent = tc(clock);
  }

  // инерция после свайпа, как в iOS: скорость гаснет плавно, касание останавливает
  let fling = null;
  const DECEL = 0.998; // за миллисекунду (UIScrollView, обычная прокрутка)
  function stopFling() { if (fling) { fling = null; seekVideo(clock); } }
  function stepFling(now) {
    if (!fling) return;
    const ms = Math.min(50, now - fling.last); fling.last = now;
    const k = Math.pow(DECEL, ms);
    const dx = fling.v * (1 - k) / (1 - DECEL) ; // путь за интервал с учётом затухания
    fling.v *= k;
    const t = clamp(clock - dx / pps, 0, dur());
    const hitEdge = t <= 0 || t >= dur();
    seekTo(t, true);
    if (hitEdge || Math.abs(fling.v) < 0.02) { fling = null; seekVideo(clock); }
  }
  // притяжение к краям: курсор, начало/конец, края других клипов (10 px)
  const snapLine = $('snapLine');
  function snapTime(t, ignoreId) {
    const lim = 10 / pps;
    let best = null, bd = lim;
    const cands = [0, dur(), clock];
    for (const q of S.layers) if (q.id !== ignoreId) cands.push(q.start, q.end);
    for (const c of cands) { const d = Math.abs(c - t); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function showSnap(t) {
    if (t == null) { snapLine.hidden = true; return; }
    snapLine.hidden = false; snapLine.style.left = t * pps + 'px';
  }

  // жесты таймлайна: свайп — перемотка, тап по клипу — выбор, клип выделен — перенос, края — обрезка, два пальца — масштаб
  const tpts = new Map();
  let tg = null;
  timeline.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#btnAddTextRow')) return;
    tpts.set(e.pointerId, e.clientX);
    try { timeline.setPointerCapture(e.pointerId); } catch (err) { /* касание уже завершено */ }
    const wasFling = !!fling; glide = false; shift = 0; placeTrack();
    stopFling();
    if (playing) pause();
    if (tpts.size === 2) {
      const [a, b] = [...tpts.values()];
      if (tg && tg.moved && tg.type !== 'scrub') st.endEdit();
      tg = { type: 'zoom', d0: Math.max(10, Math.abs(b - a)), pps0: pps, moved: true };
      return;
    }
    const trim = e.target.closest('.trim'), clip = e.target.closest('.textClip');
    if (trim && clip) {
      const l = layerById(clip.dataset.id);
      tg = { type: 'trim', id: l.id, edge: trim.dataset.edge, x: e.clientX, lx: e.clientX, c0: clock, s0: l.start, e0: l.end, moved: false };
      return;
    }
    if (clip && clip.dataset.id === S.selectedId) {
      const l = layerById(clip.dataset.id);
      tg = { type: 'move', id: l.id, x: e.clientX, lx: e.clientX, c0: clock, s0: l.start, e0: l.end, moved: false };
      return;
    }
    tg = { type: 'scrub', x: e.clientX, t0: clock, clipId: clip ? clip.dataset.id : null, moved: wasFling, hist: [[e.timeStamp, e.clientX]] };
  });
  timeline.addEventListener('pointermove', (e) => {
    if (!tpts.has(e.pointerId) || !tg) return;
    tpts.set(e.pointerId, e.clientX);
    if (tg.type === 'zoom') {
      if (tpts.size < 2) return;
      const [a, b] = [...tpts.values()];
      pps = clamp(tg.pps0 * Math.max(10, Math.abs(b - a)) / tg.d0, minPps(), maxPps());
      tlDirty = true;
      return;
    }
    const dx = e.clientX - tg.x;
    if (!tg.moved && Math.abs(dx) < 5) return;
    if (!tg.moved) { tg.moved = true; if (tg.type !== 'scrub') st.beginEdit(); }
    const dt = dx / pps;
    if (tg.type !== 'scrub') { tg.lx = e.clientX; dragClip(); return; }
    if (tg.type === 'scrub') {
      tg.hist.push([e.timeStamp, e.clientX]);
      if (tg.hist.length > 6) tg.hist.shift();
      seekTo(tg.t0 - dt, true); return;
    }
  });
  // перенос и обрезка клипа; учитывает автопрокрутку таймлайна
  function dragClip() {
    const dt = (tg.lx - tg.x) / pps + (clock - tg.c0);
    const minLen = 0.2;
    if (tg.type === 'move') {
      const len = tg.e0 - tg.s0;
      let s = clamp(tg.s0 + dt, 0, Math.max(0, dur() - len));
      const a = snapTime(s, tg.id), b = snapTime(s + len, tg.id);
      let snap = null;
      if (a != null && (b == null || Math.abs(a - s) <= Math.abs(b - s - len))) { s = a; snap = a; }
      else if (b != null) { s = b - len; snap = b; }
      s = clamp(s, 0, Math.max(0, dur() - len));
      showSnap(snap);
      setLive(tg.id, { start: s, end: s + len });
    } else if (tg.type === 'trim') {
      if (tg.edge === 'start') {
        let v = clamp(tg.s0 + dt, 0, tg.e0 - minLen); const sn = snapTime(v, tg.id);
        if (sn != null && sn < tg.e0 - minLen) v = sn; showSnap(sn != null && v === sn ? sn : null);
        setLive(tg.id, { start: v });
      } else {
        let v = clamp(tg.e0 + dt, tg.s0 + minLen, dur()); const sn = snapTime(v, tg.id);
        if (sn != null && sn > tg.s0 + minLen) v = sn; showSnap(sn != null && v === sn ? sn : null);
        setLive(tg.id, { end: v });
      }
    }
  }
  // палец у края таймлайна — лента сама едет, клип за ней
  function autoScroll(dts) {
    if (!tg || !tg.moved || (tg.type !== 'move' && tg.type !== 'trim')) return;
    const r = timeline.getBoundingClientRect(), edge = 48;
    const k = tg.lx < r.left + edge ? -(r.left + edge - tg.lx) / edge : tg.lx > r.right - edge ? (tg.lx - (r.right - edge)) / edge : 0;
    if (!k) return;
    const t = clamp(clock + Math.max(-1, Math.min(1, k)) * 400 / pps * dts, 0, dur()); // до 400 px/с
    if (t === clock) return;
    seekTo(t, true);
    dragClip();
  }
  function endTimeline(e) {
    if (!tpts.has(e.pointerId)) return;
    tpts.delete(e.pointerId);
    if (!tg) return;
    if (tg.type === 'zoom') { if (tpts.size === 0) tg = null; return; }
    showSnap(null);
    if (tg.type === 'scrub' && !tg.moved) st.select(tg.clipId || null);
    else if (tg.type === 'scrub') {
      // скорость по последним ~100 мс движения пальца
      const hist = tg.hist, last = hist[hist.length - 1];
      let first = last;
      for (let i = hist.length - 1; i >= 0 && e.timeStamp - hist[i][0] <= 100; i--) first = hist[i];
      const span = last[0] - first[0];
      const v = span > 8 && e.timeStamp - last[0] < 60 ? (last[1] - first[1]) / span : 0; // px/мс
      if (e.type === 'pointerup' && Math.abs(v) > 0.25) fling = { v: clamp(v, -8, 8), last: root.performance.now() };
      else seekVideo(clock);
    }
    else if (tg.moved) { st.endEdit(); seekVideo(clock); }
    tg = null;
    tlDirty = true; dirty = true;
  }
  timeline.addEventListener('pointerup', endTimeline);
  timeline.addEventListener('pointercancel', endTimeline);
  $('btnAddTextRow').onclick = () => addText();

  // ---------- нижняя панель ----------
  function tool(icon, label, fn, cls) {
    const b = h('button', 'tool' + (cls ? ' ' + cls : ''));
    const ic = h('span'); ic.dataset.ic = icon;
    b.append(ic, h('span', '', label));
    if (!label) b.setAttribute('aria-label', 'Назад');
    b.onclick = fn;
    return b;
  }
  let toolMode = '';
  function buildToolbar() {
    const items = [];
    if (sel()) {
      items.push(tool('back', '', () => st.select(null), 'backTool'));
      items.push(tool('pencil', 'Изменить', () => openSheet('templates', true)));
      items.push(tool('split', 'Разделить', splitSelected));
      items.push(tool('style', 'Стиль', () => openSheet('styles')));
      items.push(tool('font', 'Шрифты', () => openSheet('fonts')));
      items.push(tool('anim', 'Анимации', () => openSheet('anim')));
      items.push(tool('copy', 'Копия', () => st.duplicateSelected()));
      items.push(tool('trash', 'Удалить', () => st.removeSelected()));
    } else {
      items.push(tool('textPlus', 'Добавить текст', () => addText()));
      items.push(tool('video', 'Заменить видео', () => { replacing = true; $('fileVideo').click(); }));
    }
    toolBar.replaceChildren(...items);
    I.apply(toolBar);
    const mode = sel() ? 'sel' : 'none';
    if (mode !== toolMode) { if (toolMode) M.stagger(toolBar.children); toolMode = mode; }
  }
  function addText() {
    const start = clamp(clock, 0, Math.max(0, dur() - 0.5));
    const end = Math.min(dur(), start + 3);
    const data = st.inheritedLayerData('', start, Math.max(start + 0.5, end));
    if (!sel() && !S.layers.length) Object.assign(data, { x: 50, y: 50 });
    st.addLayer(data);
    openSheet('templates', true);
  }
  function splitSelected() {
    const l = sel();
    if (!l) return;
    const t = clock;
    if (t <= l.start + 0.1 || t >= l.end - 0.1) { toast('Поставь линию внутри выбранного текста'); return; }
    const copy = JSON.parse(JSON.stringify(l));
    copy.id = 'L' + newId();
    copy.start = t;
    st.mutate((s) => {
      const q = s.layers.find((z) => z.id === l.id);
      q.end = t;
      s.layers.push(copy);
      s.selectedId = copy.id;
    });
  }

  // ---------- шторка ----------
  let sheetEdit = false, wasEmptyText = false;
  function openSheet(tab, focusInput) {
    const l = sel();
    if (!l) return;
    if (playing) pause();
    sheetOpen = true;
    if (!sheetEdit) { st.beginEdit(); sheetEdit = true; }
    sheetTab = tab || sheetTab;
    textInput.value = l.text || '';
    wasEmptyText = !l.text;
    const wasHidden = sheet.hidden;
    sheet.hidden = false; $('sheetBackdrop').hidden = false;
    if (wasHidden) { M.resetInk($('sheetTabs')); M.sheetIn(sheet); }
    renderSheet();
    refreshSel();
    if (focusInput) setTimeout(() => { textInput.focus(); textInput.select(); }, 30);
  }
  function closeSheet() {
    if (!sheetOpen) return;
    const l = sel();
    textInput.blur();
    sheetOpen = false;
    $('sheetBackdrop').hidden = true;
    M.sheetOut(sheet, () => { if (!sheetOpen) sheet.hidden = true; });
    stopTilePreview();
    // пустой текст после правки не оставляем
    if (l && !String(l.text || '').trim()) {
      st.mutate((s) => { s.layers = s.layers.filter((z) => z.id !== l.id); s.selectedId = null; }, { kind: 'data' });
    }
    if (sheetEdit) { st.endEdit(); sheetEdit = false; }
    dirty = true; tlDirty = true;
    buildToolbar(); refreshSel();
  }
  $('btnSheetDone').onclick = closeSheet;
  M.bindSheetDrag($('sheetGrab'), sheet, closeSheet);
  $('sheetBackdrop').onclick = closeSheet;
  textInput.addEventListener('input', () => {
    const l = sel(); if (!l) return;
    setLive(l.id, { text: textInput.value });
  });
  textInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); textInput.blur(); } });
  $('sheetTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    sheetTab = b.dataset.tab;
    textInput.blur();
    renderSheet();
  });
  // клавиатура iOS: поднимаем шторку над ней
  if (root.visualViewport) {
    const vv = root.visualViewport;
    const onVV = () => {
      const kb = Math.max(0, root.innerHeight - vv.height - vv.offsetTop);
      sheet.style.bottom = kb + 'px';
      sheet.style.height = kb > 80 ? Math.min(vv.height * 0.55, 330) + 'px' : '';
    };
    vv.addEventListener('resize', onVV); vv.addEventListener('scroll', onVV);
  }

  // контролы
  function set(patch) { const l = sel(); if (l) setLive(l.id, patch); }
  let sliderN = 0;
  function slider(parent, label, key, min, max, step, unit) {
    const l = sel();
    const row = h('div', 'sl');
    const inp = h('input'); inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step; inp.value = l[key];
    const fmt = (v) => (step < 1 ? Number(v).toFixed(step < 0.1 ? 2 : 1) : Math.round(v)) + (unit || '');
    const out = h('output', '', fmt(l[key]));
    inp.addEventListener('input', () => { out.textContent = fmt(inp.value); set({ [key]: Number(inp.value) }); });
    const id = 'sl-' + key + '-' + sliderN++;
    inp.id = id;
    const lab = h('label', '', label); lab.htmlFor = id;
    inp.setAttribute('aria-label', label);
    row.append(lab, inp, out);
    parent.append(row);
    return inp;
  }
  function chips(parent, items, cur, pick) {
    const row = h('div', 'chipRow');
    for (const [v, label] of items) {
      const b = h('button', 'chip' + (String(v) === String(cur) ? ' on' : ''), label);
      b.onclick = () => { pick(v); renderSheet(); };
      row.append(b);
    }
    parent.append(row);
  }
  const COLORS = ['#ffffff', '#000000', '#ffda29', '#ff8a1f', '#ff4d4d', '#ff5fa2', '#a78bfa', '#4f7dff', '#17c3d6', '#b9f66b', '#2ecc71', '#8e8e93'];
  function swatches(parent, key) {
    const l = sel();
    const row = h('div', 'swatches');
    for (const c of COLORS) {
      const b = h('button', 'swatch' + (String(l[key]).toLowerCase() === c ? ' on' : ''));
      b.style.background = c; b.setAttribute('aria-label', c);
      b.onclick = () => { set({ [key]: c }); renderSheet(); };
      row.append(b);
    }
    const custom = h('label', 'swatch custom' + (COLORS.includes(String(l[key]).toLowerCase()) ? '' : ' on'));
    const inp = h('input'); inp.type = 'color'; inp.setAttribute('aria-label', 'Свой цвет'); inp.value = /^#[0-9a-f]{6}$/i.test(l[key]) ? l[key] : '#ffffff';
    inp.addEventListener('input', () => set({ [key]: inp.value }));
    custom.append(inp);
    row.append(custom);
    parent.append(row);
  }
  function label(parent, text) { parent.append(h('div', 'label', text)); }
  function subTabs(parent, items, cur, pick) {
    const row = h('div', 'subTabs');
    for (const [v, t] of items) { const b = h('button', v === cur ? 'on' : '', t); b.onclick = () => { pick(v); renderSheet(); }; row.append(b); }
    parent.append(row);
  }

  // встроенные шаблоны: стиль + анимация (только наши параметры)
  const BASE_LOOK = { glow: 0, shadow: 0, stroke: 0, rx: 0, ry: 0, path: 'line', skewX: 0, skewY: 0 };
  const TEMPLATES = [
    ['Классика', { color: '#ffffff', weight: '700', shadow: 45, sx: 5, sy: 8, shadowBlur: 12, preset: 'fly', dir: 'right' }],
    ['Золото', { color: '#ffda29', glowColor: '#ffda29', glow: 65, glowBlur: 18, shadow: 45, preset: 'fly', dir: 'right' }],
    ['Topic', { color: '#ffda29', weight: '800', shadow: 40, preset: 'fly', dir: 'topic' }],
    ['Неон', { color: '#ffffff', glowColor: '#17c3d6', glow: 80, glowBlur: 24, preset: 'zoom' }],
    ['Отскок', { color: '#ffffff', stroke: 3, strokeColor: '#000000', preset: 'bounce', dir: 'bottom' }],
    ['Волна', { color: '#ffffff', shadow: 35, preset: 'wave' }],
    ['Мягко', { color: '#ffffff', shadow: 30, preset: 'fade' }],
    ['Стена', { color: '#ffffff', rx: 12, ry: -35, perspective: 540, rotation: -5, shadow: 65, sx: 9, sy: 12, preset: 'fly' }],
    ['Дуга', { color: '#ffffff', path: 'up', arc: 130, radius: 100, spacing: 1, shadow: 40, preset: 'fade' }]
  ];
  const FONTS = [['Arial', 'Arial'], ['Helvetica Neue', 'Helvetica'], ['system-ui', 'Системный'], ['Georgia', 'Georgia'], ['Times New Roman', 'Times'],
    ['Verdana', 'Verdana'], ['Trebuchet MS', 'Trebuchet'], ['Impact', 'Impact'], ['Avenir Next', 'Avenir'], ['Futura', 'Futura'],
    ['Courier New', 'Courier'], ['American Typewriter', 'Typewriter'], ['Marker Felt', 'Marker'], ['Chalkboard SE', 'Chalkboard'], ['Didot', 'Didot']];
  const customFonts = []; // [family, подпись] — свои шрифты из файлов, хранятся в черновиках
  const probe = root.document.createElement('canvas').getContext('2d');
  function fontAvailable(f) {
    if (['system-ui', 'serif', 'sans-serif', 'monospace'].includes(f)) return true;
    const txt = 'mmmmmmmmmmlliWWW@#ЖщЯ';
    for (const base of ['monospace', 'serif', 'sans-serif']) {
      probe.font = '72px ' + base; const a = probe.measureText(txt).width;
      probe.font = '72px ' + JSON.stringify(f) + ', ' + base; const b = probe.measureText(txt).width;
      if (Math.abs(a - b) > 0.5) return true;
    }
    return false;
  }
  let fontList = null;
  function availableFonts() {
    if (!fontList) fontList = FONTS.filter(([f]) => fontAvailable(f));
    return customFonts.concat(fontList);
  }
  function safeFamily(label) { return 'TMS ' + (label.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Font'); }
  async function registerFont(family, label, data) {
    const face = new root.FontFace(family, data);
    await face.load();
    root.document.fonts.add(face);
    const i = customFonts.findIndex(([f]) => f === family);
    if (i >= 0) customFonts.splice(i, 1);
    customFonts.unshift([family, label]);
    TMS.resetFontCaches();
    dirty = true; tlDirty = true;
  }
  // свои шрифты из памяти телефона — до открытия черновиков
  const fontsReady = (async () => {
    if (!D || !root.FontFace) return;
    let list = [];
    try { list = await D.fonts(); } catch (e) { return; }
    for (const r of list) { try { await registerFont(r.family, r.label, await r.blob.arrayBuffer()); } catch (e) { /* повреждённый файл пропускаем */ } }
  })();
  const IN_ANIMS = [['none', 'Нет'], ['fly', 'Прилёт'], ['bounce', 'Отскок'], ['wave', 'Волна'], ['fade', 'Появление'], ['zoom', 'Рост из центра']];
  const DIR_LABELS = [['right', 'Справа'], ['left', 'Слева'], ['top', 'Сверху'], ['bottom', 'Снизу'], ['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘'], ['topic', 'Topic'], ['good', 'Good'], ['was', 'Was']];
  const EFFECTS = [
    ['Нет', { glow: 0, shadow: 0, stroke: 0 }],
    ['Тень', { shadow: 55, sx: 5, sy: 8, shadowBlur: 12, shadowColor: '#000000' }],
    ['Мягкая тень', { shadow: 45, sx: 0, sy: 4, shadowBlur: 26, shadowColor: '#000000' }],
    ['Жёсткая тень', { shadow: 90, sx: 6, sy: 6, shadowBlur: 0, shadowColor: '#000000' }],
    ['Обводка', { stroke: 3, strokeColor: '#000000' }],
    ['Свечение', { glow: 70, glowBlur: 22 }],
    ['Неон', { glow: 90, glowBlur: 30, glowColor: '#17c3d6' }],
    ['Золото', { color: '#ffda29', glowColor: '#ffda29', glow: 65, glowBlur: 18, shadow: 45 }],
    ['Стена 3D', { rx: 12, ry: -35, perspective: 540, shadow: 65, sx: 9, sy: 12 }]
  ];

  function renderSheet() {
    const l = sel();
    stopTilePreview();
    sheetBody.replaceChildren();
    for (const b of $('sheetTabs').querySelectorAll('button')) b.classList.toggle('on', b.dataset.tab === sheetTab);
    M.moveInk($('sheetTabs'));
    if (!l) return;
    const p = sheetBody;

    if (sheetTab === 'templates') {
      const g = h('div', 'grid3');
      for (const [name, patch] of TEMPLATES) {
        const t = h('button', 'tile big', name);
        t.style.fontFamily = l.font;
        t.onclick = () => { set(Object.assign({}, BASE_LOOK, patch)); replayLayer(); renderSheet(); };
        g.append(t);
      }
      for (const name of Object.keys(st.templates || {})) {
        const t = h('button', 'tile big', name);
        t.onclick = () => { st.applyTemplate(name); replayLayer(); renderSheet(); };
        t.oncontextmenu = (e) => { e.preventDefault(); if (root.confirm('Удалить шаблон «' + name + '»?')) { st.deleteTemplate(name); renderSheet(); } };
        g.append(t);
      }
      p.append(g);
      const save = h('button', 'wide', 'Сохранить текущий стиль как шаблон');
      save.onclick = () => { const n = root.prompt('Название шаблона'); if (n && st.saveTemplate(n.trim())) { toast('Шаблон сохранён'); renderSheet(); } };
      p.append(save);
    }

    if (sheetTab === 'fonts') {
      const g = h('div', 'grid3');
      for (const [f, name] of availableFonts()) {
        const t = h('button', 'tile' + (l.font === f ? ' on' : ''), name);
        t.style.fontFamily = TMS.fontFamily(f);
        if (customFonts.some(([c]) => c === f)) t.oncontextmenu = (e) => { e.preventDefault(); removeFont(f); };
        t.onclick = () => { set({ font: f }); renderSheet(); };
        g.append(t);
      }
      p.append(g);
      label(p, 'Толщина');
      chips(p, [['400', 'Обычный'], ['600', 'Полужирный'], ['700', 'Жирный'], ['900', 'Чёрный']], l.weight, (v) => set({ weight: v }));
      if (customFonts.length) p.append(h('div', 'hint', 'Свои шрифты сохраняются в приложении. Удалить — удержи плитку.'));
      const add = h('button', 'wide', '+ Свой шрифт из файла (.ttf, .otf)');
      add.onclick = () => $('fileFont').click();
      p.append(add);
    }

    if (sheetTab === 'styles') {
      subTabs(p, [['text', 'Текст'], ['stroke', 'Обводка'], ['shadow', 'Тень'], ['glow', 'Свечение']], styleSub, (v) => { styleSub = v; });
      if (styleSub === 'text') {
        swatches(p, 'color');
        slider(p, 'Размер', 'size', 10, 170, 1, '');
        slider(p, 'Непрозрачность', 'opacity', 0, 100, 1, '%');
        slider(p, 'Интервал букв', 'spacing', -8, 24, 0.5, '');
      } else if (styleSub === 'stroke') {
        swatches(p, 'strokeColor');
        slider(p, 'Толщина', 'stroke', 0, 8, 0.1, '');
      } else if (styleSub === 'shadow') {
        swatches(p, 'shadowColor');
        slider(p, 'Сила', 'shadow', 0, 100, 1, '%');
        slider(p, 'Размытие', 'shadowBlur', 0, 50, 1, '');
        slider(p, 'Сдвиг X', 'sx', -40, 40, 1, '');
        slider(p, 'Сдвиг Y', 'sy', -40, 40, 1, '');
      } else {
        swatches(p, 'glowColor');
        slider(p, 'Сила', 'glow', 0, 100, 1, '%');
        slider(p, 'Радиус', 'glowBlur', 0, 60, 1, '');
      }
    }

    if (sheetTab === 'fx') {
      const g = h('div', 'grid3');
      for (const [name, patch] of EFFECTS) {
        const t = h('button', 'tile big', name);
        t.onclick = () => { set(name === 'Нет' ? Object.assign({}, patch, { rx: 0, ry: 0 }) : patch); renderSheet(); };
        g.append(t);
      }
      p.append(g);
    }

    if (sheetTab === 'anim') {
      subTabs(p, [['in', 'Ввод'], ['out', 'Вывод'], ['letters', 'Буквы']], animSub, (v) => { animSub = v; });
      if (animSub === 'in') {
        const g = h('div', 'grid4');
        for (const [preset, name] of IN_ANIMS) g.append(animTile(name, l.preset === preset, preset === 'none' ? null : { preset }, () => { set({ preset }); replayLayer(); renderSheet(); }));
        p.append(g);
        if (l.preset === 'fly' || l.preset === 'bounce') {
          label(p, 'Откуда');
          chips(p, DIR_LABELS, l.dir, (v) => { set({ dir: v }); replayLayer(); });
        }
        if (l.preset !== 'none' && l.preset !== 'fade') slider(p, 'Скорость', 'speed', 0.3, 3, 0.05, '×');
        if (l.preset === 'fly') slider(p, 'Расстояние', 'distance', 0, 200, 5, '%');
        slider(p, 'Размытие появления', 'entryBlur', 0, 20, 0.5, '');
        if (l.preset === 'fly') slider(p, 'Motion blur', 'motionBlur', 0, 12, 0.5, '');
      } else if (animSub === 'out') {
        const g = h('div', 'grid4');
        g.append(animTile('Нет', !(l.fadeOut > 0), null, () => { set({ fadeOut: 0 }); renderSheet(); }));
        g.append(animTile('Затухание', l.fadeOut > 0, { preset: 'none', fadeOut: 0.6, out: true }, () => { set({ fadeOut: l.fadeOut > 0 ? l.fadeOut : 0.4 }); renderSheet(); }));
        p.append(g);
        if (l.fadeOut > 0) slider(p, 'Длительность', 'fadeOut', 0.05, 1.5, 0.05, ' с');
      } else {
        slider(p, 'Задержка между буквами', 'letterDelay', 0, 0.15, 0.005, ' с');
        slider(p, 'Сила отскока', 'letterAmp', 0, 100, 1, '');
        slider(p, 'Частота отскока', 'letterFreq', 0.5, 3, 0.1, '');
        slider(p, 'Затухание отскока', 'letterDecay', 2, 15, 0.1, '');
        slider(p, 'Скорость букв', 'letterSpeed', 0.5, 3, 0.05, '×');
        const row = h('div', 'chipRow');
        const b = h('button', 'chip' + (l.autoLetters ? ' on' : ''), 'Длинный текст: сжать появление');
        b.onclick = () => { set({ autoLetters: !l.autoLetters }); renderSheet(); };
        row.append(b); p.append(row);
        p.append(h('div', 'hint', 'Задержка 0 — все буквы появляются вместе.'));
      }
      startTilePreview();
    }

    if (sheetTab === 'shape') {
      label(p, 'Форма строки');
      chips(p, [['line', 'Прямая'], ['up', 'Дуга вверх'], ['down', 'Дуга вниз'], ['circle', 'Круг'], ['oval', 'Овал']], l.path, (v) => set({ path: v }));
      if (l.path !== 'line') {
        slider(p, 'Радиус', 'radius', 25, 200, 1, '');
        if (l.path === 'up' || l.path === 'down') slider(p, 'Угол дуги', 'arc', 15, 360, 1, '°');
        slider(p, 'Сдвиг по контуру', 'offset', -180, 180, 1, '°');
        if (l.path === 'oval') slider(p, 'Высота овала', 'oval', 30, 150, 1, '%');
      }
      slider(p, 'Поворот', 'rotation', -180, 180, 1, '°');
      slider(p, 'Наклон', 'skewX', -45, 45, 1, '°');
      label(p, 'Стена (3D)');
      slider(p, 'Поворот X', 'rx', -70, 70, 1, '°');
      slider(p, 'Поворот Y', 'ry', -70, 70, 1, '°');
    }
  }
  // проиграть появление текущего текста, чтобы сразу увидеть выбранную анимацию
  function replayLayer() {
    const l = sel(); if (!l) return;
    seekTo(l.start);
    selBox.hidden = true;
    previewUntil = l.start + Math.min(1.4, l.end - l.start);
    previewing = true;
  }

  // плитки анимаций с живым превью
  const tileCache = new TMS.SpriteCache(24 * 1024 * 1024);
  let tiles = [], tileRaf = 0;
  function animTile(name, on, spec, onPick) {
    const wrap = h('button', 'aTile' + (on ? ' on' : ''));
    const box = h('div', 'aBox');
    if (spec) {
      const c = h('canvas');
      box.append(c);
      tiles.push({ c, spec });
    } else {
      const none = h('span', 'aNone'); none.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>';
      box.append(none);
    }
    wrap.append(box, h('span', 'aLabel', name));
    wrap.onclick = onPick;
    return wrap;
  }
  function startTilePreview() {
    const l = sel(); if (!l || !tiles.length) return;
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const envs = tiles.map(({ c, spec }) => {
      const size = Math.max(40, c.parentElement.clientWidth || 72);
      c.width = Math.round(size * dpr); c.height = Math.round(size * dpr);
      const e = TMS.makeEnv(c, null, LW);
      e.cache = tileCache;
      const layer = Object.assign({}, l, BASE_LOOK, { id: 'tile', text: 'Abc', x: 50, y: 52, size: 112, rotation: 0, scaleX: 100, scaleY: 100,
        color: '#ffffff', font: l.font, weight: l.weight, start: 0, end: spec.out ? 1.1 : 60, fadeOut: spec.out ? spec.fadeOut : 0, preset: spec.preset });
      return { e, layer, out: !!spec.out };
    });
    const t0 = root.performance.now();
    const loop = (now) => {
      const t = ((now - t0) / 1000) % 1.8;
      for (const { e, layer, out } of envs) TMS.renderFrame(e, [layer], out ? Math.min(t * 0.75 + 0.3, 1.1) : t, {});
      tileRaf = root.requestAnimationFrame(loop);
    };
    tileRaf = root.requestAnimationFrame(loop);
  }
  function stopTilePreview() { root.cancelAnimationFrame(tileRaf); tileRaf = 0; tiles = []; }

  // ---------- верхняя панель, транспорт ----------
  const QUALITY = [['720', '720p'], ['1080', '1080p'], ['2160', '4K']];
  let qIdx = 1;
  $('btnQuality').onclick = () => {
    qIdx = (qIdx + 1) % QUALITY.length;
    const [v, t] = QUALITY[qIdx];
    $('btnQuality').firstChild.textContent = t + ' ';
    const r = $('expRes'); if (r) r.value = v;
    toast('Качество экспорта: ' + t);
  };
  $('btnExport').onclick = () => { closeSheet(); pause(); TMS.exporter.open(); const r = $('expRes'); if (r) r.value = QUALITY[qIdx][0]; };
  $('expClose').onclick = () => TMS.exporter.close();
  $('expStart').onclick = async () => { await fontsReady; if (root.document.fonts) await root.document.fonts.ready; TMS.exporter.start(); };
  $('expCancel').onclick = () => TMS.exporter.cancel();
  $('expModal').addEventListener('click', (e) => { if (e.target.id === 'expModal') TMS.exporter.close(); });
  $('btnHome').onclick = async () => { closeSheet(); pause(); await saveDraft(); show('home'); };
  btnPlay.onclick = () => (playing ? pause() : play());
  const stepFrame = (n) => { if (playing) pause(); seekTo(clock + n / fpsOf()); };
  $('btnPrev').onclick = () => stepFrame(-1);
  $('btnNext').onclick = () => stepFrame(1);
  for (const b of [$('btnPrev'), $('btnNext')]) { // удержание — повтор
    let to = 0, iv = 0;
    const n = b.id === 'btnNext' ? 1 : -1;
    b.addEventListener('pointerdown', () => { to = setTimeout(() => { iv = setInterval(() => stepFrame(n), 45); }, 350); });
    const stop = () => { clearTimeout(to); clearInterval(iv); };
    b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop); b.addEventListener('pointercancel', stop);
  }
  $('btnUndo').onclick = () => { if (sheetOpen) closeSheet(); st.undo(); };
  $('btnRedo').onclick = () => { if (sheetOpen) closeSheet(); st.redo(); };
  $('btnFull').onclick = () => {
    editorEl.classList.toggle('fs');
    const fs = editorEl.classList.contains('fs');
    $('btnFull').dataset.ic = fs ? 'minimize' : 'maximize'; I.apply($('btnFull'));
    layout();
  };

  // ---------- файлы ----------
  let replacing = false;
  $('btnNewVideo').onclick = () => { replacing = false; $('fileVideo').click(); };
  $('fileVideo').onchange = (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (replacing && project) { thumbs = []; loadVideo(f, { keepProject: true }); }
    else loadVideo(f);
    replacing = false;
  };
  $('fileFont').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const label = f.name.replace(/\.[^.]+$/, '');
    const family = safeFamily(label);
    try {
      const data = await f.arrayBuffer();
      await registerFont(family, label, data);
      try { await D.putFont({ family, label, blob: new Blob([data], { type: f.type || 'font/ttf' }) }); }
      catch (err) { toast('Шрифт работает, но не сохранился в памяти телефона'); }
      set({ font: family });
      // есть ли в шрифте русские и латинские буквы (иначе браузер молча подставит другой)
      const has = (txt) => { probe.font = '60px ' + JSON.stringify(family) + ', monospace'; const a = probe.measureText(txt).width; probe.font = '60px monospace'; return Math.abs(a - probe.measureText(txt).width) > 0.5; };
      const ru = has('АБВГДЖЩЯабвгджщя'), en = has('ABCDEFGHabcdefgh');
      toast(ru ? 'Шрифт «' + label + '» добавлен' : en ? 'Шрифт добавлен, но в нём нет русских букв — они будут другим шрифтом' : 'Шрифт добавлен, но в нём нет ни русских, ни латинских букв');
      renderSheet();
    } catch (err) { toast('Это не файл шрифта. Нужен .ttf, .otf или .woff'); }
  };
  async function removeFont(family) {
    if (!root.confirm('Удалить свой шрифт из приложения?')) return;
    const i = customFonts.findIndex(([c]) => c === family);
    if (i >= 0) customFonts.splice(i, 1);
    try { await D.removeFont(family); } catch (err) { /* нет хранилища */ }
    renderSheet();
  }

  // ---------- обновление ----------
  function refresh() {
    buildToolbar();
    refreshSel();
    $('btnUndo').disabled = !st.canUndo(); $('btnRedo').disabled = !st.canRedo();
    dirty = true; tlDirty = true;
  }
  st.on((kind) => {
    if (kind === 'data' || kind === 'select') { refresh(); if (sheetOpen && kind === 'select' && !sel()) closeSheet(); }
    else { dirty = true; tlDirty = true; }
    if (kind !== 'select') scheduleSave();
  });

  function tick(now) {
    const dt = lastTs ? Math.min(0.1, (now - lastTs) / 1000) : 0;
    lastTs = now;
    if (playing) {
      clock = Math.min(dur(), playClock());
      if (clock >= dur()) pause();
      dirty = true;
      placeTrack();
    } else if (glide) {
      shift *= Math.pow(0.992, dt * 1000); // ~250 мс до центра
      if (Math.abs(shift) < 0.5) { shift = 0; glide = false; }
      placeTrack();
    } else if (fling) {
      stepFling(now);
    } else if (tg) {
      autoScroll(dt);
    } else if (previewing) {
      clock += dt;
      if (clock >= previewUntil) { clock = previewUntil; previewing = false; seekVideo(clock); }
      dirty = true;
      placeTrack();
    }
    if (editorEl.classList.contains('active')) {
      if (tlDirty) { tlDirty = false; renderTimeline(); }
      if (dirty) { dirty = false; draw(); refreshSel(); $('btnUndo').disabled = !st.canUndo(); $('btnRedo').disabled = !st.canRedo(); }
    }
    root.requestAnimationFrame(tick);
  }
  root.addEventListener('resize', () => { layout(); });
  root.document.addEventListener('visibilitychange', () => { if (root.document.hidden) { pause(); saveDraft(); } });

  // ---------- старт ----------
  I.apply(root.document);
  show('home');
  root.requestAnimationFrame(tick);
  root.TMSMobile = { loadVideo, show, seekTo, play, pause, addText, openSheet, closeSheet, saveDraft, openDraft, splitSelected, get clock() { return clock; }, get pps() { return pps; }, get thumbCount() { return thumbs.length; } };
})(window);
