/* Черновики: проект + исходное видео в IndexedDB (видео пишется один раз, проект — часто). */
(function (root) {
  'use strict';
  const DB_NAME = 'tms-mobile', VER = 2;
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!root.indexedDB) return rej(new Error('нет IndexedDB'));
      const r = root.indexedDB.open(DB_NAME, VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos');
        if (!db.objectStoreNames.contains('fonts')) db.createObjectStore('fonts', { keyPath: 'family' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }
  async function tx(store, mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      const req = fn(s);
      if (req) req.onsuccess = () => { out = req.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('запись отменена'));
    });
  }

  const Drafts = {
    list: () => tx('projects', 'readonly', (s) => s.getAll()).then((a) => (a || []).sort((x, y) => y.updated - x.updated)),
    get: (id) => tx('projects', 'readonly', (s) => s.get(id)),
    put: (rec) => tx('projects', 'readwrite', (s) => s.put(rec)),
    fonts: () => tx('fonts', 'readonly', (s) => s.getAll()).then((a) => a || []),
    putFont: (rec) => tx('fonts', 'readwrite', (s) => s.put(rec)),
    removeFont: (family) => tx('fonts', 'readwrite', (s) => s.delete(family)),
    putVideo: (id, blob) => tx('videos', 'readwrite', (s) => s.put(blob, id)),
    getVideo: (id) => tx('videos', 'readonly', (s) => s.get(id)),
    async remove(id) {
      await tx('projects', 'readwrite', (s) => s.delete(id));
      await tx('videos', 'readwrite', (s) => s.delete(id));
    }
  };
  root.TMSDrafts = Drafts;
})(window);
