/** Who may see what: the master admin sees everything, a machine login sees and scans only its own machine. */
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { all, AppError, exec, get, run, tx } from './db.ts';
import { station, STATIONS } from './stations.ts';

exec(`
CREATE TABLE IF NOT EXISTS fl_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fl_pins(station TEXT PRIMARY KEY, pin TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fl_sessions(id TEXT PRIMARY KEY, area TEXT NOT NULL, until INTEGER NOT NULL);`);
// Machine PINs are shown to the admin, who hands them out, so they are kept readable. The admin PIN is only kept as a hash.
for (const s of STATIONS) run('INSERT OR IGNORE INTO fl_pins(station, pin) VALUES(?, ?)', s.id, newPin());
function newPin() { return String(randomInt(1000, 10000)); }

export const ADMIN = 'ADMIN';
const HOURS = { admin: 16, machine: 24 * 30 };
const hash = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString('hex');
const same = (a: string, b: string) => { const [x, y] = [a, b].map((t) => createHash('sha256').update(t).digest()); return timingSafeEqual(x, y); };
const adminPin = () => get("SELECT value FROM fl_settings WHERE key = 'admin_pin'")?.value as string | undefined;
export const needsSetup = () => !adminPin();

const check = (pin: unknown) => { const p = String(pin ?? ''); if (!/^\d{4,12}$/.test(p)) throw new AppError('The PIN must be 4 to 12 digits.'); return p; };
function saveAdminPin(pin: string) { const salt = randomBytes(16).toString('hex'); run("INSERT OR REPLACE INTO fl_settings(key, value) VALUES('admin_pin', ?)", `${salt}:${hash(pin, salt)}`); }
export function setup(pin: unknown) {
  if (!needsSetup()) throw new AppError('The admin PIN is already set.', 409);
  saveAdminPin(check(pin)); return open(ADMIN);
}
export function changeAdminPin(old: unknown, pin: unknown) { login(ADMIN, old); saveAdminPin(check(pin)); run('DELETE FROM fl_sessions WHERE area = ?', ADMIN); return open(ADMIN); }
export function resetAdminPin() { run("DELETE FROM fl_settings WHERE key = 'admin_pin'"); run('DELETE FROM fl_sessions WHERE area = ?', ADMIN); }

const wrong = new Map<string, { n: number; until: number }>();
export function login(area: unknown, pin: unknown) {
  const a = String(area ?? ''), p = String(pin ?? ''); if (a !== ADMIN && !station(a)) throw new AppError('Choose your machine.');
  const w = wrong.get(a); if (w && w.until > Date.now()) throw new AppError(`Too many wrong PINs. Wait ${Math.ceil((w.until - Date.now()) / 1000)} seconds.`, 429);
  let ok = false;
  if (a === ADMIN) { const [salt, h] = (adminPin() ?? ':').split(':'); ok = !!h && same(hash(p, salt), h); }
  else ok = same(p, get('SELECT pin FROM fl_pins WHERE station = ?', a)!.pin);
  if (!ok) { const n = (w?.n ?? 0) + 1; wrong.set(a, { n, until: n % 5 === 0 ? Date.now() + 30_000 : 0 }); throw new AppError('Wrong PIN.', 401); }
  wrong.delete(a); return open(a);
}
const key = (token: string) => createHash('sha256').update(token).digest('hex');
function open(area: string) {
  const token = randomBytes(24).toString('hex'), hours = area === ADMIN ? HOURS.admin : HOURS.machine;
  run('DELETE FROM fl_sessions WHERE until < ?', Date.now()); run('INSERT INTO fl_sessions VALUES(?,?,?)', key(token), area, Date.now() + hours * 3600_000);
  return { token, area, seconds: hours * 3600 };
}
export const who = (token?: string) => (token ? get('SELECT area FROM fl_sessions WHERE id = ? AND until > ?', key(token), Date.now())?.area as string | undefined : undefined) ?? null;
export const logout = (token?: string) => { if (token) run('DELETE FROM fl_sessions WHERE id = ?', key(token)); };
export const pins = () => new Map(all('SELECT station, pin FROM fl_pins').map((r) => [r.station as string, r.pin as string]));
/** A new PIN also signs that machine out everywhere. */
export const changePin = (id: string) => tx(() => { if (!station(id)) throw new AppError('Machine not found.', 404); run('UPDATE fl_pins SET pin = ? WHERE station = ?', newPin(), id); run('DELETE FROM fl_sessions WHERE area = ?', id); });
