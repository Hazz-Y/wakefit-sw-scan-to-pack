/** node:sqlite in the browser. The data is one SQLite file, kept in this browser (IndexedDB). */
import init from '@sqlite.org/sqlite-wasm';
import wasm from '@sqlite.org/sqlite-wasm/sqlite3.wasm?url';

let lib: any, db: any, saved = 0, timer: ReturnType<typeof setTimeout> | undefined;
const store = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((yes, no) => {
  const o = indexedDB.open('sw-shop-floor', 1); o.onupgradeneeded = () => { o.result.createObjectStore('files'); }; o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('files', mode), r = fn(t.objectStore('files')); t.oncomplete = () => { o.result.close(); yes(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});
export async function open() {
  lib = await (init as any)({ locateFile: () => wasm }); db = new lib.oo1.DB(':memory:', 'c');
  const old = await store<Uint8Array | undefined>('readonly', (s) => s.get('packing.db')).catch(() => undefined);
  if (old?.length) { const c = lib.capi, p = lib.wasm.allocFromTypedArray(old); db.checkRc(c.sqlite3_deserialize(db.pointer, 'main', p, old.length, old.length, c.SQLITE_DESERIALIZE_FREEONCLOSE | c.SQLITE_DESERIALIZE_RESIZEABLE)); }
  setInterval(() => saveSoon(0), 2000); // what the simulation does
}
export function saveSoon(ms: number) {
  if (timer) return; timer = setTimeout(async () => {
    const n = lib.capi.sqlite3_total_changes(db.pointer);
    try { if (n !== saved) { const file = lib.capi.sqlite3_js_db_export(db.pointer); await store('readwrite', (s) => s.put(file, 'packing.db')); saved = n; } } catch (e) { console.error('Not saved', e); } finally { timer = undefined; }
  }, ms);
}
export class StatementSync {
  s: any; constructor(s: any) { this.s = s; }
  private start(p: any[]) { this.s.reset(true); if (p.length) this.s.bind(p.map((v) => { if (v === undefined) throw new TypeError('undefined cannot be saved'); return v; })); }
  all(...p: any[]) { this.start(p); try { const r = []; while (this.s.step()) r.push(this.s.get({})); return r; } finally { this.s.reset(); } }
  get(...p: any[]) { this.start(p); try { return this.s.step() ? this.s.get({}) : undefined; } finally { this.s.reset(); } }
  run(...p: any[]) { this.start(p); try { while (this.s.step()); return { changes: lib.capi.sqlite3_changes(db.pointer), lastInsertRowid: Number(lib.capi.sqlite3_last_insert_rowid(db.pointer)) }; } finally { this.s.reset(); } }
}
export class DatabaseSync { exec(sql: string) { db.exec(sql); } prepare(sql: string) { return new StatementSync(db.prepare(sql)); } }