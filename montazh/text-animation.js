/*!
 * Text Motion — текстовые анимации (кинетическая типографика) на Canvas 2D.
 * Один файл, без зависимостей. Подключение: <script src="text-animation.js"></script>
 * Глобальный объект: TextMotion. Справка: README.md
 */
/* Text Motion Studio — движок отрисовки.
 * Не знает про интерфейс: получает контекст canvas, список слоёв и время.
 * Все координаты слоя — в логических единицах (ширина кадра = LOGICAL_W). */
(function (root) {
  'use strict';
  const TMS = (root.TMS = root.TMS || {});

  const LOGICAL_W = 360;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

  // Направление прилёта: [dx, dy, поворот букв в градусах]
  const DIRS = {
    right: [1, 0, 0], left: [-1, 0, 0], top: [0, -1, 0], bottom: [0, 1, 0],
    tl: [-0.707, -0.707, 0], tr: [0.707, -0.707, 0], bl: [-0.707, 0.707, 0], br: [0.707, 0.707, 0],
    topic: [-0.42, 0.91, 35], good: [-0.42, 0.91, 18], was: [-0.32, 0.32, 0]
  };
  const FINAL_CURVE = [[0, 0], [0.005, 0.5], [0.15, 0.72], [0.35, 1], [0.995, 1], [1, 1]];

  // ---------- кривая прилёта слова (кубическая по de Casteljau) ----------
  function bez(a, u) {
    const p = a.slice();
    for (let n = p.length - 1; n > 0; n--) for (let i = 0; i < n; i++) p[i] = p[i] * (1 - u) + p[i + 1] * u;
    return p[0];
  }
  function curveExact(pts, x) {
    x = clamp(x);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    let a = 0, b = 1;
    for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (bez(xs, m) < x) a = m; else b = m; }
    const u = x === 0 ? 0 : x === 1 ? 1 : (a + b) / 2;
    const dxs = pts.slice(1).map((q, i) => 5 * (q[0] - pts[i][0]));
    const dys = pts.slice(1).map((q, i) => 5 * (q[1] - pts[i][1]));
    return [bez(ys, u), bez(dys, u) / Math.max(1e-4, bez(dxs, u))];
  }
  const curveCache = new Map();
  function curveTable(pts) {
    const key = pts.map((q) => q[0].toFixed(4) + ',' + q[1].toFixed(4)).join(';');
    let t = curveCache.get(key);
    if (!t) {
      t = new Array(513);
      for (let i = 0; i <= 512; i++) t[i] = curveExact(pts, i / 512);
      if (curveCache.size > 40) curveCache.clear();
      curveCache.set(key, t);
    }
    return t;
  }
  // возвращает [прогресс 0..1, наклон]
  function curveAt(pts, x) {
    const t = curveTable(pts);
    const z = clamp(x) * 512, i = Math.floor(z), f = z - i;
    const a = t[i], b = t[Math.min(512, i + 1)];
    return [a[0] * (1 - f) + b[0] * f, a[1] * (1 - f) + b[1] * f];
  }

  // ---------- графемы и раскладка текста ----------
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  function graphemes(s) {
    return segmenter ? Array.from(segmenter.segment(s), (x) => x.segment) : Array.from(s);
  }

  // семейство шрифта для canvas: общие имена без кавычек, у остальных — запасной шрифт
  const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui']);
  function fontFamily(f) {
    f = String(f || 'Arial');
    return (GENERIC.has(f) ? f : JSON.stringify(f)) + ', -apple-system, system-ui, sans-serif';
  }
  // после загрузки шрифта старые замеры и спрайты нарисованы запасным шрифтом — сбрасываем
  const allCaches = new Set();
  function resetFontCaches() {
    layoutCache.clear();
    for (const c of allCaches) c.clear();
  }
  if (root.document && root.document.fonts && root.document.fonts.addEventListener) {
    root.document.fonts.addEventListener('loadingdone', resetFontCaches);
  }

  // env.measure(font, ch) -> ширина; возвращает {data:[{ch,x,y,rot,i}], size, font, width, nonSpace}
  const layoutCache = new Map();
  function layout(env, l) {
    const key = [l.text, l.size, l.weight, l.font, l.spacing, l.path, l.radius, l.arc, l.offset, l.oval, l.fit].join('\u0001');
    const hit = layoutCache.get(key);
    if (hit) return hit;

    const chars = graphemes(String(l.text).replace(/\n/g, ' ')).slice(0, 250);
    let size = l.size;
    const fontOf = (s) => `${l.weight} ${s}px ${fontFamily(l.font)}`;
    const widthsFor = (s) => chars.map((ch) => env.measure(fontOf(s), ch));
    const sumW = (ws) => ws.reduce((a, b) => a + b, 0) + l.spacing * Math.max(0, chars.length - 1);
    let widths = widthsFor(size);
    let W = Math.max(1, sumW(widths));

    const full = l.path === 'circle' || l.path === 'oval';
    const curve = l.path !== 'line';
    const angle = (full ? 360 : l.arc) * Math.PI / 180;
    const r = l.radius;
    const ry = l.path === 'oval' ? r * l.oval / 100 : r;
    let pathLength = r * angle;
    if (l.path === 'oval') pathLength = Math.PI * (3 * (r + ry) - Math.sqrt((3 * r + ry) * (r + 3 * ry)));
    const max = curve ? pathLength * 0.985 : LOGICAL_W * 0.9;
    if (l.fit && W > max) {
      size *= max / W;
      widths = widthsFor(size);
      W = Math.max(1, sumW(widths));
    }

    const down = l.path === 'down';
    const theta0 = -Math.PI / 2 + l.offset * Math.PI / 180;
    const mid = down ? Math.PI / 2 + l.offset * Math.PI / 180 : theta0;
    let L = pathLength;
    const samples = [];
    if (curve) {
      const n = 720;
      let a0 = theta0 - angle / 2, sign = 1;
      if (down) { sign = -1; a0 = Math.PI / 2 + l.offset * Math.PI / 180 + angle / 2; }
      let sum = 0, prev = null;
      for (let i = 0; i <= n; i++) {
        const a = a0 + sign * angle * i / n;
        const x = r * Math.cos(a), y = ry * Math.sin(a);
        if (prev) sum += Math.hypot(x - prev.x, y - prev.y);
        samples.push({ x, y, a, s: sum, sign });
        prev = { x, y };
      }
      L = sum;
    }

    const data = [];
    let pos = -W / 2, nonSpace = 0;
    for (let i = 0; i < chars.length; i++) {
      const cw = widths[i], c = pos + cw / 2;
      pos += cw + l.spacing;
      let x = c, y = 0, rot = 0;
      if (curve) {
        const target = L / 2 + c;
        if (target < 0 || target > L) continue;
        let a = 0, b = samples.length - 1;
        while (b - a > 1) { const m = (a + b) >> 1; if (samples[m].s < target) a = m; else b = m; }
        const p = samples[a], q = samples[b];
        const u = (target - p.s) / Math.max(1e-4, q.s - p.s);
        const th = p.a + (q.a - p.a) * u;
        x = r * Math.cos(th);
        y = ry * Math.sin(th);
        if (!full) { x -= r * Math.cos(mid); y -= ry * Math.sin(mid); }
        rot = Math.atan2(p.sign * ry * Math.cos(th), -p.sign * r * Math.sin(th));
      }
      if (chars[i].trim()) nonSpace++;
      data.push({ ch: chars[i], x, y, rot, i });
    }
    const res = { data, size, font: fontOf(size), width: W, nonSpace };
    if (layoutCache.size > 400) layoutCache.clear();
    layoutCache.set(key, res);
    return res;
  }

  // Рамка слоя в логических единицах (для выделения и попадания мышью)
  function boxOf(l, lay) {
    if (l.path === 'line') return { w: lay.width + 12, h: lay.size * 1.3 };
    const ry = l.path === 'oval' ? l.radius * l.oval / 100 : l.radius;
    return { w: l.radius * 2 + lay.size, h: ry * 2 + lay.size };
  }

  // локальная точка слоя -> координаты кадра (порядок: масштаб, поворот, сдвиг)
  function localToWorld(env, l, lx, ly) {
    const sx = lx * l.scaleX / 100, sy = ly * l.scaleY / 100;
    const a = l.rotation * Math.PI / 180;
    return {
      x: l.x / 100 * env.logicalW + sx * Math.cos(a) - sy * Math.sin(a),
      y: l.y / 100 * env.logicalH + sx * Math.sin(a) + sy * Math.cos(a)
    };
  }

  // ---------- перспектива «стены» (имитация, не трекинг) ----------
  function projected(l, x, y) {
    const rx = l.rx * Math.PI / 180, ry = l.ry * Math.PI / 180;
    const xx = x * Math.cos(ry);
    const yy = y * Math.cos(rx) + x * Math.sin(ry) * Math.sin(rx);
    const z = y * Math.sin(rx) - x * Math.sin(ry) * Math.cos(rx);
    const p = l.perspective / Math.max(l.perspective * 0.35, l.perspective - z);
    return [xx * p, yy * p, p * Math.cos(ry), p * Math.cos(rx)];
  }

  // ---------- кэш спрайтов букв (с ограничением по памяти) ----------
  class SpriteCache {
    constructor(maxBytes) { this.map = new Map(); this.bytes = 0; this.max = maxBytes; this.hits = 0; this.misses = 0; allCaches.add(this); }
    get(k) {
      const v = this.map.get(k);
      if (v) { this.map.delete(k); this.map.set(k, v); this.hits++; } else this.misses++;
      return v;
    }
    set(k, v) {
      this.map.set(k, v);
      this.bytes += v.bytes;
      while (this.bytes > this.max && this.map.size > 1) {
        const first = this.map.keys().next().value;
        const old = this.map.get(first);
        this.map.delete(first);
        this.bytes -= old.bytes;
      }
    }
    clear() { this.map.clear(); this.bytes = 0; }
  }

  function rgba(h, a) {
    return `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${clamp(a, 0, 1)})`;
  }

  // спрайт одной буквы: тень, свечение, обводка и размытие уже нарисованы
  function sprite(env, styleKey, l, ch, font, size, blur) {
    const ratio = env.pixelScale;
    const b = Math.round(blur * 2) / 2;
    const key = styleKey + '|' + ch + '|' + (b * 2) + '|' + (Math.round(ratio * 100) / 100);
    const cached = env.cache.get(key);
    if (cached) return cached;

    const w = env.measure(font, ch);
    const pad = Math.ceil(Math.max(
      5, b * 3, l.stroke * 2,
      l.glow ? l.glowBlur * 2 : 0,
      l.shadow ? l.shadowBlur * 2 + Math.max(Math.abs(l.sx), Math.abs(l.sy)) : 0
    ));
    const ww = Math.max(2, Math.ceil((w + pad * 2 + size * 0.5) * ratio));
    const hh = Math.max(2, Math.ceil((size * 1.6 + pad * 2) * ratio));
    const c = root.document.createElement('canvas');
    c.width = ww; c.height = hh;
    const g = c.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, ww / 2, hh / 2);
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.fillStyle = l.color;
    if (b > 0) g.filter = `blur(${b * ratio}px)`;
    if (l.glow) {
      g.shadowColor = rgba(l.glowColor, l.glow / 100);
      g.shadowBlur = l.glowBlur * ratio;
      g.fillText(ch, 0, 0);
    }
    g.shadowColor = rgba(l.shadowColor, l.shadow / 100);
    g.shadowBlur = l.shadowBlur * ratio;
    g.shadowOffsetX = l.sx * ratio;
    g.shadowOffsetY = l.sy * ratio;
    if (l.stroke) {
      g.strokeStyle = l.strokeColor;
      g.lineWidth = l.stroke * 2;
      g.strokeText(ch, 0, 0);
    }
    g.fillText(ch, 0, 0);
    const s = { c, w: ww / ratio, h: hh / ratio, bytes: ww * hh * 4 };
    env.cache.set(key, s);
    return s;
  }

  // ---------- рисование одного слоя ----------
  // ghost=true: слой не активен в этот момент, рисуем его финальный вид полупрозрачным
  function drawLayer(env, l, t, ghost) {
    const ctx = env.ctx;
    const age = t - l.start;
    const active = age >= 0 && t <= l.end;
    const still = !active;
    const lay = layout(env, l);
    const [dx, dy, rot] = DIRS[l.dir] || DIRS.right;

    let alpha = 1;
    if (!still && l.fadeOut > 0) alpha = 1 - smooth((t - (l.end - l.fadeOut)) / l.fadeOut);

    let flight = 0, mb = 0;
    if (!still && l.preset === 'fly') {
      const d = (0.46 / Math.pow(2.75, 0.35) + 0.04) / l.speed;
      const z = clamp((age - 0.06) / d);
      const [p, v] = curveAt(l.curve, z);
      const dist = 110 * l.distance / 100;
      flight = (1 - p) * dist;
      mb = z >= 1 ? 0 : l.motionBlur * Math.tanh(v * dist / d / 700);
    }

    let amp = l.letterAmp, delay = l.letterDelay;
    if (l.autoLetters) {
      const n = lay.nonSpace;
      amp *= Math.min(1, Math.sqrt(3 / Math.max(3, n)));
      delay = Math.min(delay, 0.18 / Math.max(1, n - 1));
    }

    const cx = l.x / 100 * env.logicalW, cy = l.y / 100 * env.logicalH;
    const baseAlpha = l.opacity / 100 * alpha * (ghost ? 0.35 : 1);
    const styleKey = [lay.font, l.color, l.glow, l.glowColor, l.glowBlur, l.shadow, l.shadowColor,
      l.sx, l.sy, l.shadowBlur, l.stroke, l.strokeColor].join('|');

    ctx.save();
    ctx.translate(cx + dx * flight, cy + dy * flight);
    ctx.rotate(l.rotation * Math.PI / 180);
    ctx.transform(l.scaleX / 100, Math.tan(l.skewY * Math.PI / 180), Math.tan(l.skewX * Math.PI / 180), l.scaleY / 100, 0, 0);

    const n = lay.data.length;
    for (const g of lay.data) {
      let r = 0, op = 1, blur = 0, sc = 1, ddx = dx, ddy = dy, a = amp, zs = 1;
      if (!still) {
        if (l.preset === 'fly' || l.preset === 'bounce') {
          // движение буквы не зависит от скорости прилёта слова
          const u = Math.max(0, age - (g.i + 1) * delay) * l.letterSpeed;
          r = Math.exp(-l.letterDecay * u) * Math.cos(2 * Math.PI * l.letterFreq * u);
          op = 1 - Math.pow(1 - clamp(u / 0.18), 3);
          blur = (l.entryBlur ?? 7) * (1 - smooth(u / 0.22));
          if (l.dir === 'was') sc = 1 - 0.45 * r;
        } else if (l.preset === 'wave') {
          const u = clamp((age - g.i / Math.max(1, n - 1) * 0.42) / 0.44);
          const m = 1 - Math.pow(1 - u, 3);
          a = lay.size * 0.42;
          r = 1 - m;
          op = smooth(clamp(u * 1.5));
          blur = (1 - smooth(u)) * lay.size * 0.09 * ((l.entryBlur ?? 7) / 7);
          ddx = 0; ddy = 1;
        } else if (l.preset === 'zoom') {
          // буквы появляются из центра: маленькие и растут, ближние к центру — первыми
          const k = Math.hypot(g.x, g.y) / Math.max(1, lay.size) * 0.5;
          const u = Math.max(0, age - k * delay) * l.letterSpeed * 2.5;
          const c = clamp(u / 0.35);
          const e = 1 - Math.pow(1 - c, 3);
          zs = Math.max(0.001, e) ;
          op = smooth(clamp(u / 0.18));
          blur = (l.entryBlur ?? 7) * (1 - smooth(u / 0.22));
        } else if (l.preset === 'fade') {
          op = smooth(age / 0.25);
        }
        if (op <= 0.001) continue;
      }
      const [px, py, sx, sy] = projected(l, g.x, g.y);
      const sp = sprite(env, styleKey, l, g.ch, lay.font, lay.size, blur + mb);
      ctx.save();
      ctx.translate(px * zs + ddx * a * r, py * zs + ddy * a * r);
      ctx.rotate(g.rot + rot * r * Math.PI / 180);
      ctx.scale(sx * sc * zs, sy * sc * zs);
      ctx.globalAlpha = baseAlpha * op;
      ctx.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
      ctx.restore();
    }
    ctx.restore();
  }

  // рамка выделения (без полёта, в координатах слоя)
  function drawSelection(env, l) {
    const ctx = env.ctx;
    const lay = layout(env, l);
    const { w, h } = boxOf(l, lay);
    ctx.save();
    ctx.translate(l.x / 100 * env.logicalW, l.y / 100 * env.logicalH);
    ctx.rotate(l.rotation * Math.PI / 180);
    ctx.transform(l.scaleX / 100, Math.tan(l.skewY * Math.PI / 180), Math.tan(l.skewX * Math.PI / 180), l.scaleY / 100, 0, 0);
    const lw = 1.5 / (env.pixelScale || 1);
    ctx.lineWidth = lw;
    ctx.strokeStyle = '#b9f66b';
    ctx.setLineDash([5 * lw, 4 * lw]);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#b9f66b';
    const hs = 5 * lw;
    ctx.fillRect(w / 2 - hs / 2, h / 2 - hs / 2, hs, hs);
    ctx.restore();
  }

  // ---------- кадр целиком ----------
  // env: {ctx, canvas, logicalW, logicalH, pixelScale, measure, measureCtx, cache, video, videoReady}
  // opts: {selectedId, ghost, guides}
  function renderFrame(env, layers, t, opts) {
    const ctx = env.ctx, cv = env.canvas;
    const sx = cv.width / env.logicalW, sy = cv.height / env.logicalH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (opts && opts.clear) {
      ctx.clearRect(0, 0, cv.width, cv.height); // видео показывает сам <video> под холстом
    } else if (env.video && env.videoReady) {
      ctx.drawImage(env.video, 0, 0, cv.width, cv.height);
    } else {
      ctx.fillStyle = '#202127';
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    ctx.setTransform(sx, 0, 0, sy, 0, 0);
    const sel = opts && opts.selectedId;
    for (const l of layers) {
      const active = t >= l.start && t <= l.end;
      if (active) drawLayer(env, l, t, false);
      else if (opts && opts.ghost && l.id === sel) drawLayer(env, l, t, true);
    }
    if (opts && opts.guides && sel) {
      const l = layers.find((x) => x.id === sel);
      if (l) drawSelection(env, l);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- попадание мышью: вернуть id верхнего слоя под точкой ----------
  function hitTest(env, layers, t, px, py, selectedId) {
    for (let k = layers.length - 1; k >= 0; k--) {
      const l = layers[k];
      const active = t >= l.start && t <= l.end;
      if (!active && l.id !== selectedId) continue;
      const lay = layout(env, l);
      const { w, h } = boxOf(l, lay);
      const dx = px - l.x / 100 * env.logicalW, dy = py - l.y / 100 * env.logicalH;
      const a = l.rotation * Math.PI / 180;
      const vx = dx * Math.cos(a) + dy * Math.sin(a);
      const vy = -dx * Math.sin(a) + dy * Math.cos(a);
      const lx = vx / (l.scaleX / 100 || 1), ly = vy / (l.scaleY / 100 || 1);
      const pad = 6 / (env.pixelScale || 1);
      if (Math.abs(lx) <= w / 2 + pad && Math.abs(ly) <= h / 2 + pad) return l.id;
    }
    return null;
  }

  Object.assign(TMS, {
    LOGICAL_W, DIRS, FINAL_CURVE, clamp, smooth, curveAt, layout, boxOf, localToWorld,
    SpriteCache, renderFrame, hitTest, graphemes, fontFamily, resetFontCaches,
    drawLayer // [монтаж] отдаём наружу, чтобы рисовать слой внутри общего кадра редактора
  });
})(window);

/* ====================== Публичный API: TextMotion ====================== */
(function (root) {
  'use strict';
  const TMS = root.TMS;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // Все настройки слоя и значения по умолчанию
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

  // Диапазоны числовых настроек: ключ → [мин, макс, шаг, подпись]
  const RANGES = {
    size: [10, 170, 1, 'Размер, px'], spacing: [-8, 24, 0.1, 'Интервал букв, px'], opacity: [0, 100, 1, 'Непрозрачность, %'],
    speed: [0.3, 3, 0.05, 'Скорость прилёта слова, ×'], distance: [0, 200, 5, 'Расстояние прилёта, %'],
    motionBlur: [0, 12, 0.5, 'Motion Blur, px'], entryBlur: [0, 20, 0.5, 'Размытие появления, px'], fadeOut: [0, 1.5, 0.01, 'Исчезновение в конце, с'],
    letterAmp: [0, 100, 1, 'Сила отскока букв, px'], letterDelay: [0, 0.15, 0.005, 'Задержка между буквами, с'],
    letterFreq: [0.5, 3, 0.1, 'Частота отскока, Гц'], letterDecay: [2, 15, 0.1, 'Затухание отскока'], letterSpeed: [0.5, 3, 0.05, 'Скорость букв, ×'],
    x: [-25, 125, 0.1, 'Позиция X, %'], y: [-25, 125, 0.1, 'Позиция Y, %'], rotation: [-180, 180, 1, 'Поворот, °'],
    skewX: [-45, 45, 1, 'Наклон X, °'], skewY: [-45, 45, 1, 'Наклон Y, °'], scaleX: [20, 200, 1, 'Ширина, %'], scaleY: [20, 200, 1, 'Высота, %'],
    rx: [-70, 70, 1, 'Стена: поворот X, °'], ry: [-70, 70, 1, 'Стена: поворот Y, °'], perspective: [160, 1500, 10, 'Перспектива, px'],
    radius: [25, 200, 1, 'Радиус контура, px'], arc: [15, 360, 1, 'Угол дуги, °'], offset: [-180, 180, 1, 'Положение по контуру, °'], oval: [30, 150, 1, 'Высота овала, %'],
    glow: [0, 100, 1, 'Сила свечения, %'], glowBlur: [0, 60, 1, 'Радиус свечения, px'],
    shadow: [0, 100, 1, 'Сила тени, %'], sx: [-40, 40, 1, 'Тень X, px'], sy: [-40, 40, 1, 'Тень Y, px'], shadowBlur: [0, 50, 1, 'Размытие тени, px'],
    stroke: [0, 8, 0.1, 'Толщина обводки, px']
  };
  const COLORS = ['color', 'glowColor', 'shadowColor', 'strokeColor'];
  const PRESETS = ['fly', 'bounce', 'wave', 'fade', 'zoom', 'none'];
  const PATHS = ['line', 'up', 'down', 'circle', 'oval'];
  const DIRECTIONS = Object.keys(TMS.DIRS);

  // Готовые шаблоны стиля
  const TEMPLATES = {
    'Классика': { color: '#ffffff', weight: '700', shadow: 45, sx: 5, sy: 8, shadowBlur: 12, preset: 'fly', dir: 'right' },
    'Золото': { color: '#ffda29', glowColor: '#ffda29', glow: 65, glowBlur: 18, shadow: 45, preset: 'fly', dir: 'right' },
    'Topic': { color: '#ffda29', weight: '800', shadow: 40, preset: 'fly', dir: 'topic' },
    'Неон': { color: '#ffffff', glowColor: '#17c3d6', glow: 80, glowBlur: 24, preset: 'zoom' },
    'Отскок': { color: '#ffffff', stroke: 3, strokeColor: '#000000', preset: 'bounce', dir: 'bottom' },
    'Волна': { color: '#ffffff', shadow: 35, preset: 'wave' },
    'Мягко': { color: '#ffffff', shadow: 30, preset: 'fade' },
    'Стена': { color: '#ffffff', rx: 12, ry: -35, perspective: 540, rotation: -5, shadow: 65, sx: 9, sy: 12, preset: 'fly' },
    'Дуга': { color: '#ffffff', path: 'up', arc: 130, radius: 100, spacing: 1, shadow: 40, preset: 'fade' }
  };

  let seq = 0;
  // Создать слой: настройки по умолчанию + ваши значения. Значения приводятся к допустимым.
  function layer(opts) {
    const l = Object.assign(clone(DEFAULTS), { id: 'l' + (++seq) });
    const o = opts || {};
    for (const [k, v] of Object.entries(DEFAULTS)) {
      if (k === 'curve') { if (Array.isArray(o.curve) && o.curve.length === 6) l.curve = clone(o.curve); continue; }
      if (typeof v === 'number' && Number.isFinite(o[k])) l[k] = o[k];
      else if (typeof v === 'string' && typeof o[k] === 'string') l[k] = o[k];
      else if (typeof v === 'boolean' && typeof o[k] === 'boolean') l[k] = o[k];
    }
    if (typeof o.id === 'string') l.id = o.id;
    for (const [k, r] of Object.entries(RANGES)) l[k] = clamp(l[k], r[0], r[1]);
    for (const k of COLORS) if (!/^#[0-9a-f]{6}$/i.test(l[k])) l[k] = DEFAULTS[k];
    if (!PRESETS.includes(l.preset)) l.preset = 'fly';
    if (!PATHS.includes(l.path)) l.path = 'line';
    if (!TMS.DIRS[l.dir]) l.dir = 'right';
    l.start = Math.max(0, l.start);
    l.end = Math.max(l.start + 0.05, l.end);
    return l;
  }
  // Слой по шаблону: TextMotion.fromTemplate('Золото', { text: 'Привет', start: 1, end: 4 })
  function fromTemplate(name, opts) {
    if (!TEMPLATES[name]) throw new Error('Нет шаблона: ' + name);
    return layer(Object.assign({}, TEMPLATES[name], opts));
  }

  // Рендерер: привязывается к <canvas>. logicalWidth — ширина кадра в «логических px» (360); все размеры слоёв заданы в них.
  function createRenderer(canvas, options) {
    const o = options || {};
    const LW = TMS.LOGICAL_W;
    const mctx = root.document.createElement('canvas').getContext('2d');
    const env = {
      ctx: canvas.getContext('2d'), canvas, logicalW: LW,
      logicalH: LW * canvas.height / canvas.width,
      pixelScale: canvas.width / LW,
      measure(font, ch) { if (mctx.font !== font) mctx.font = font; return mctx.measureText(ch).width; },
      cache: new TMS.SpriteCache((o.cacheMB || 160) * 1024 * 1024),
      video: o.video || null, videoReady: !!o.video
    };
    return {
      env,
      // Нарисовать кадр в момент t (секунды). transparent:true — прозрачный фон (видео под холстом).
      render(layers, t, opts) {
        env.logicalH = LW * canvas.height / canvas.width;
        env.pixelScale = canvas.width / LW;
        TMS.renderFrame(env, layers, t, Object.assign({ clear: !!(opts && opts.transparent) }, opts));
      },
      // Сменить размер холста (px) — вызвать после canvas.width/height = ...
      resize() { env.logicalH = LW * canvas.height / canvas.width; env.pixelScale = canvas.width / LW; env.cache.clear(); },
      hitTest(layers, t, px, py, selectedId) { return TMS.hitTest(env, layers, t, px, py, selectedId); },
      setVideo(video, ready) { env.video = video; env.videoReady = ready !== false; }
    };
  }

  // Воспроизведение по часам: возвращает {stop()}. onTime(t) — на каждом кадре.
  function play(renderer, layers, o) {
    const opts = o || {};
    const dur = opts.duration || Math.max(...layers.map((l) => l.end), 0.1);
    let raf = 0, t0 = performance.now() - (opts.from || 0) * 1000, alive = true;
    (function tick(now) {
      if (!alive) return;
      let t = (now - t0) / 1000;
      if (t > dur) { if (opts.loop) { t0 = now; t = 0; } else { t = dur; alive = false; } }
      renderer.render(layers, t, opts);
      if (opts.onTime) opts.onTime(t);
      if (alive) raf = requestAnimationFrame(tick);
      else if (opts.onEnd) opts.onEnd();
    })(performance.now());
    return { stop() { alive = false; cancelAnimationFrame(raf); } };
  }

  root.TextMotion = {
    version: '1.0.0', DEFAULTS, RANGES, COLORS, PRESETS, PATHS, DIRECTIONS, TEMPLATES, LOGICAL_W: TMS.LOGICAL_W,
    layer, fromTemplate, createRenderer, play,
    resetFontCaches: TMS.resetFontCaches
  };
})(window);
