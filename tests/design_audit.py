"""Замер дизайна: зоны нажатия, мелкий текст, контраст (WCAG + APCA), значения вне шкалы, axe.
Запуск: сервер на dist (порт 8765) → python3 design_audit.py out.json"""
import json, re, sys
from playwright.sync_api import sync_playwright
APP = 'http://localhost:8765/index.html'
CSS = '/home/claude/text-motion-studio/src/css/mobile.css'
AXE = '/home/claude/text-motion-studio/node_modules/axe-core/axe.min.js'

JS = r"""
() => {
  const out = {targets: [], small: [], text: []};
  const SEL = 'button, input, select, textarea, [role=button], .tile, .aTile, .swatch, .chip, .textClip, .trim, .draft, .hBtn, .tool, label.check';
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.right > 0 && r.left < innerWidth && r.top < innerHeight; };
  const name = (e) => (e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + (e.id ? '#' + e.id : ''));
  const seen = new Set();
  for (const el of document.querySelectorAll(SEL)) {
    if (!vis(el) || el.type === 'hidden' || el.closest('[hidden]') || (el.matches('input') && el.closest('label.check'))) continue;
    const r = el.getBoundingClientRect(), cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    const hit = (x, y) => { const t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t)); };
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) continue; // частично за краем (прокрутка) — размер не показателен
    if (!hit(cx, cy)) continue; // перекрыт или не нажимается в центре
    const ext = (dx, dy) => { let n = 0; while (n < 70 && hit(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
    const w = ext(-1, 0) + ext(1, 0) + 1, h = ext(0, -1) + ext(0, 1) + 1;
    const key = name(el) + '|' + Math.round(w) + 'x' + Math.round(h);
    if (seen.has(key)) continue; seen.add(key);
    out.targets.push({ n: name(el), label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 18), w, h, vw: Math.round(r.width), vh: Math.round(r.height) });
  }
  // текст: размер и контраст
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const bgOf = (e) => { let layers = []; for (let n = e; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; } }
    let base = [20, 20, 20]; for (let i = layers.length - 1; i >= 0; i--) { const c = layers[i], a = c[3]; base = [0, 1, 2].map((k) => c[k] * a + base[k] * (1 - a)); } return base; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seenT = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode; const s = t.nodeValue.trim(); if (!s) continue;
    const e = t.parentElement; if (!e || e.closest('.newCard') || !vis(e) || e.closest('[hidden]') || e.closest('script,style,canvas')) continue;
    const cs = getComputedStyle(e); const fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight) || 400;
    let fg = parse(cs.color); if (!fg) continue; const bg = bgOf(e);
    fg = [0, 1, 2].map((k) => fg[k] * fg[3] + bg[k] * (1 - fg[3]));
    const key = name(e) + s.slice(0, 12); if (seenT.has(key)) continue; seenT.add(key);
    out.text.push({ n: name(e), s: s.slice(0, 20), fs, fw, fg, bg });
  }
  return out;
}
"""

def lin(c): c /= 255; return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
def lum(rgb): r, g, b = rgb; return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
def wcag(a, b):
    la, lb = lum(a), lum(b); hi, lo = max(la, lb), min(la, lb); return (hi + 0.05) / (lo + 0.05)
def apca(fg, bg):
    f = lambda c: (c / 255) ** 2.4
    Y = lambda rgb: 0.2126729 * f(rgb[0]) + 0.7151522 * f(rgb[1]) + 0.0721750 * f(rgb[2])
    clamp = lambda y: y if y >= 0.022 else y + (0.022 - y) ** 1.414
    yt, yb = clamp(Y(fg)), clamp(Y(bg))
    if yb > yt: s = (yb ** 0.56 - yt ** 0.57) * 1.14; return 0 if s < 0.1 else (s - 0.027) * 100
    s = (yb ** 0.65 - yt ** 0.62) * 1.14; return 0 if s > -0.1 else (s + 0.027) * 100

def css_scale_report():
    s = open(CSS, encoding='utf-8').read()
    s = re.sub(r'/\*.*?\*/', '', s, flags=re.S)
    vals = []
    for decl in re.findall(r'([a-z-]+)\s*:\s*([^;{}]+)[;}]', s):
        prop, v = decl
        if prop in ('font-size', 'line-height', 'font', 'box-shadow', 'transform', 'inset', 'letter-spacing', 'margin-left', 'translate'): continue
        if prop.startswith('--'): continue
        for m in re.findall(r'(-?\d+(?:\.\d+)?)px', v):
            vals.append((prop, float(m)))
    ok = lambda x: abs(x) in (0, 1, 2, 3, 6) or abs(x) % 4 == 0  # 6 = половина разницы между 32 и зоной 44
    off = [(p, v) for p, v in vals if not ok(v)]
    raw_hex = len(re.findall(r'#[0-9a-fA-F]{3,8}\b', s.split('}', 1)[1] if '}' in s else s))
    return {'px_values': len(vals), 'off_scale': len(off), 'off_examples': sorted({f'{p}:{v:g}' for p, v in off})[:14], 'hex_literals': raw_hex}

def main(out):
    res = {'states': {}}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        pg = ctx.new_page()
        pg.goto(APP); pg.wait_for_timeout(500)
        pg.set_input_files('#fileVideo', '/home/claude/testdata/portrait8.mp4'); pg.wait_for_timeout(1800)
        axe = open(AXE).read()
        def snap(name):
            pg.wait_for_timeout(500)
            d = pg.evaluate(JS)
            pg.add_script_tag(content=axe) if not pg.evaluate("!!window.axe") else None
            ax = pg.evaluate("async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag22aa','best-practice']});return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,t:v.nodes.slice(0,2).map(x=>x.target.join(' '))}))}")
            res['states'][name] = {'targets': d['targets'], 'text': d['text'], 'axe': ax}
        pg.evaluate("TMSMobile.addText()"); pg.wait_for_timeout(500); pg.fill('#textInput', 'Привет')
        for tab in ['templates', 'fonts', 'styles', 'fx', 'anim', 'shape']:
            pg.locator(f'#sheetTabs button[data-tab={tab}]').click(); pg.wait_for_timeout(300); snap('sheet-' + tab)
        pg.evaluate("TMSMobile.closeSheet()"); pg.wait_for_timeout(500); snap('editor-selected')
        pg.evaluate("TMS.store.select(null)"); snap('editor-none')
        pg.locator('.exportBtn').click(); snap('export-modal'); pg.locator('#expClose').click(); pg.wait_for_timeout(400)
        pg.locator('#btnHome').click(); snap('home')
        b.close()
    # сводка
    tot = {'targets': 0, 'small_targets': 0, 'tiny_text': 0, 'text': 0, 'wcag_fail': 0, 'apca_fail': 0}
    uniq_small = {}; uniq_tiny = {}; uniq_contrast = {}; axe_all = {}
    for st, d in res['states'].items():
        for t in d['targets']:
            tot['targets'] += 1
            if min(t['w'], t['h']) < 43:  # допуск ±1 px на перебор точек
                tot['small_targets'] += 1; uniq_small[t['n'].split('#')[0] + ' ' + t['label']] = f"{t['w']}x{t['h']}"
        for t in d['text']:
            tot['text'] += 1
            if t['fs'] < 11: tot['tiny_text'] += 1; uniq_tiny[t['n']] = t['fs']
            w = wcag(t['fg'], t['bg']); a = abs(apca(t['fg'], t['bg']))
            small = t['fs'] < 18 and not (t['fs'] >= 14 and t['fw'] >= 700)
            if w < (4.5 if small else 3): tot['wcag_fail'] += 1; uniq_contrast[t['n'] + ' «' + t['s'] + '»'] = f'{w:.1f}:1'
            need = 60 if t['fs'] >= 12 else 75
            if a < need: tot['apca_fail'] += 1
        for v in d['axe']: axe_all[v['id']] = axe_all.get(v['id'], 0) + v['n']
    res['axe_targets'] = {}
    for st, d in res['states'].items():
        for v in d['axe']:
            if v['id'] in ('button-name', 'label', 'color-contrast'): res['axe_targets'][v['id']] = v['t']
    res['summary'] = tot; res['small_targets_unique'] = uniq_small; res['tiny_text_unique'] = uniq_tiny
    res['contrast_fail_unique'] = uniq_contrast; res['axe'] = axe_all; res['css'] = css_scale_report()
    json.dump(res, open(out, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps({k: res[k] for k in ['summary', 'axe', 'axe_targets', 'css']}, ensure_ascii=False, indent=1))
    print('мелкие зоны (<44):', json.dumps(uniq_small, ensure_ascii=False, indent=0))
    print('текст <11px:', uniq_tiny); print('контраст WCAG:', json.dumps(uniq_contrast, ensure_ascii=False))

main(sys.argv[1] if len(sys.argv) > 1 else 'design.json')
