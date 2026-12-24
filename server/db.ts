import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export type Row = Record<string, any>;
export const DB_PATH = process.env.DB_PATH || join(import.meta.dirname, '..', 'data', 'packing.db');
if (DB_PATH !== ':memory:') mkdirSync(dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');
export const exec = (sql: string) => db.exec(sql);

const cache = new Map<string, StatementSync>();
const prep = (sql: string) => { let s = cache.get(sql); if (!s) cache.set(sql, (s = db.prepare(sql))); return s; };
export const all = (sql: string, ...p: any[]) => prep(sql).all(...p) as Row[];
export const get = (sql: string, ...p: any[]) => prep(sql).get(...p) as Row | undefined;
export const run = (sql: string, ...p: any[]) => prep(sql).run(...p);
let depth = 0;
/** Safe to nest: any error undoes everything done inside. */
export function tx<T>(fn: () => T): T {
  const p = `p${depth}`;
  db.exec(depth ? `SAVEPOINT ${p}` : 'BEGIN IMMEDIATE'); depth++;
  try { const r = fn(); depth--; db.exec(depth ? `RELEASE ${p}` : 'COMMIT'); return r; }
  catch (e) { depth--; db.exec(depth ? `ROLLBACK TO ${p}; RELEASE ${p}` : 'ROLLBACK'); throw e; }
}

/** Data written before the Beam Saw got its right name: orders, scans and its PIN stay, only the name changes. */
const has = (t: string) => !!get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", t);
tx(() => {
  if (has('fl_parts')) {
    for (const p of all(`SELECT id, route FROM fl_parts WHERE route LIKE '%"BAND"%'`)) run('UPDATE fl_parts SET route = ? WHERE id = ?', JSON.stringify(JSON.parse(p.route).map((s: Row) => (s.station === 'BAND' ? { station: 'BEAM', work: s.work.replace(/band/gi, 'Beam') } : s))), p.id);
    run("UPDATE fl_pieces SET here = 'BEAM' WHERE here = 'BAND'"); run("UPDATE fl_log SET station = 'BEAM' WHERE station = 'BAND'"); run("UPDATE fl_log SET text = replace(text, 'Band Saw', 'Beam Saw'), fix = replace(fix, 'Band Saw', 'Beam Saw') WHERE text LIKE '%Band Saw%' OR fix LIKE '%Band Saw%'");
  }
  if (has('fl_pins')) { run("UPDATE OR IGNORE fl_pins SET station = 'BEAM' WHERE station = 'BAND'"); run("DELETE FROM fl_pins WHERE station = 'BAND'"); run("UPDATE fl_sessions SET area = 'BEAM' WHERE area = 'BAND'"); }
});
export const now = () => new Date().toISOString();
export class AppError extends Error { status: number; constructor(m: string, status = 400) { super(m); this.status = status; } }
