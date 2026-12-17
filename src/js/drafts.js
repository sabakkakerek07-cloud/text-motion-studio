/* Черновики: проект + исходное видео + свои шрифты в IndexedDB (обёртка — idb, ISC).
 * Видео пишется один раз, проект — часто. */
import { openDB } from 'idb';

let dbp = null;
function open() {
  if (!dbp) {
    dbp = openDB('tms-mobile', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('videos')) db.createObjectStore('videos');
        if (!db.objectStoreNames.contains('fonts')) db.createObjectStore('fonts', { keyPath: 'family' });
      }
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}
const db = async (fn) => fn(await open());

// Просим систему не вытеснять данные сайта при нехватке места (Safari выдаёт для приложений с экрана «Домой»)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

window.TMSDrafts = {
  list: () => db((d) => d.getAll('projects')).then((a) => (a || []).sort((x, y) => y.updated - x.updated)),
  get: (id) => db((d) => d.get('projects', id)),
  put: (rec) => db((d) => d.put('projects', rec)),
  fonts: () => db((d) => d.getAll('fonts')).then((a) => a || []),
  putFont: (rec) => db((d) => d.put('fonts', rec)),
  removeFont: (family) => db((d) => d.delete('fonts', family)),
  putVideo: (id, blob) => db((d) => d.put('videos', blob, id)),
  getVideo: (id) => db((d) => d.get('videos', id)),
  async remove(id) {
    await db((d) => d.delete('projects', id));
    await db((d) => d.delete('videos', id));
  }
};
