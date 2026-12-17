import json
from playwright.sync_api import sync_playwright
JS = """
() => {
  const st = TMS.store, S = st.S, R = [];
  const ok = (n, c, d) => R.push([n, !!c, d === undefined ? '' : String(d)]);
  const ids = () => S.layers.map((l) => l.text).join('|');
  st.loadProjectData({ layers: [] }); st.resetHistory();
  ok('пустая история', !st.canUndo() && !st.canRedo());
  st.addLayer(st.inheritedLayerData('A', 0, 2)); st.addLayer(st.inheritedLayerData('B', 0, 2));
  ok('2 слоя, можно отменить', S.layers.length === 2 && st.canUndo(), ids());
  st.undo(); ok('undo убрал B', ids() === 'A', ids());
  st.undo(); ok('undo убрал A', S.layers.length === 0 && !st.canUndo());
  ok('redo доступен', st.canRedo());
  st.redo(); st.redo(); ok('redo вернул оба', ids() === 'A|B' && !st.canRedo(), ids());
  // жест: много мелких изменений = один шаг
  const l = S.layers[0], x0 = l.x;
  st.select(l.id);
  st.beginEdit();
  for (let i = 1; i <= 20; i++) st.mutate((s) => { s.layers[0].x = x0 + i; }, { history: false });
  st.endEdit();
  ok('жест изменил x', S.layers[0].x === x0 + 20, S.layers[0].x);
  st.undo(); ok('один undo откатил весь жест', S.layers[0].x === x0, S.layers[0].x);
  st.redo(); ok('redo вернул жест', S.layers[0].x === x0 + 20);
  // пустой жест не пишет историю
  const before = (st.canUndo(), 0);
  st.undo(); st.redo();
  st.beginEdit(); st.endEdit();
  st.undo(); ok('пустой жест не создал шага: undo откатил прошлое действие', S.layers[0].x === x0, S.layers[0].x);
  st.redo();
  // undo внутри жеста игнорируется
  st.beginEdit(); st.mutate((s) => { s.layers[0].x = 99; }, { history: false });
  st.undo(); ok('undo во время жеста игнорируется', S.layers[0].x === 99);
  st.endEdit(); st.undo(); ok('после жеста undo работает', S.layers[0].x === x0 + 20, S.layers[0].x);
  st.redo();
  // выбор восстанавливается
  st.select(S.layers[1].id); st.removeSelected();
  ok('removeSelected', S.layers.length === 1);
  st.undo(); ok('undo вернул слой и выбор', S.layers.length === 2 && S.selectedId === S.layers[1].id, S.selectedId);
  // новое действие после undo сбрасывает redo
  st.undo(); st.addLayer(st.inheritedLayerData('C', 0, 1));
  ok('новое действие сбросило redo', !st.canRedo());
  // загрузка проекта: история пуста, undo не уходит «до загрузки»
  st.loadProjectData({ layers: [Object.assign({}, st.inheritedLayerData('Z', 0, 1))] }); st.resetHistory();
  ok('после загрузки история пуста', !st.canUndo() && !st.canRedo());
  st.mutate((s) => { s.layers[0].text = 'Z2'; }); st.undo();
  ok('undo после загрузки возвращает загруженное', ids() === 'Z', ids());
  ok('дальше откатывать нечего', !st.canUndo());
  // предел 200
  for (let i = 0; i < 230; i++) st.mutate((s) => { s.layers[0].x = i; });
  let n = 0; while (st.canUndo()) { st.undo(); n++; }
  ok('история ограничена 200', n === 200, n);
  // независимость снимков: правка слоя после undo не портит историю
  st.mutate((s) => { s.layers[0].x = 5; }); st.mutate((s) => { s.layers[0].x = 6; });
  st.undo(); st.mutate((s) => { s.layers[0].x = 7; }); st.undo();
  ok('снимки независимы', S.layers[0].x === 5, S.layers[0].x);
  return R;
}
"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(600)
    R=pg.evaluate(JS)
    for n,c,d in R: print(('PASS' if c else 'FAIL'),n,'—',d)
    print(f"{sum(1 for r in R if r[1])}/{len(R)}", 'errors', errs); b.close()
