// Tiny IndexedDB wrapper: the content editor keeps its unsaved draft here (images and models can be large).
const open = () => new Promise((ok, no) => { const r = indexedDB.open('sankofa-hall', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function run(mode, fn) { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => { db.close(); ok(r.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }); }
export const dbGet = key => run('readonly', s => s.get(key));
export const dbSet = (key, value) => run('readwrite', s => s.put(value, key));
export const dbDelete = key => run('readwrite', s => s.delete(key));
