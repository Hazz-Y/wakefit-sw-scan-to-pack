/** The small part of Express that server/index.ts uses, for calls that come from a tab instead of the network. */
import { Buffer } from 'buffer';

type Fn = (...a: any[]) => any; type Layer = { method?: string; keys: string[]; match: RegExp; fns: Fn[] };
export interface Call { method: string; url: string; headers: Record<string, string>; body?: string | ArrayBuffer }
const layers: Layer[] = [];
const add = (method: string | undefined, path: string, fns: Fn[]) => {
  if (path.includes('{')) return; // the page itself is served by the website
  const keys: string[] = []; const p = path === '/' ? '' : path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  layers.push({ method, keys, match: new RegExp(`^${p}${method ? '/?$' : '(?:/|$)'}`), fns });
};
export default function express() {
  return { disable() {}, listen() { return {}; }, use(...a: any[]) { if (typeof a[0] === 'string') add(undefined, a[0], a.slice(1)); else add(undefined, '/', a); }, get(p: string, ...f: Fn[]) { add('GET', p, f); }, post(p: string, ...f: Fn[]) { add('POST', p, f); } };
}
express.json = () => (q: any, _s: any, next: Fn) => { if (q.is(['application/json'])) q.body = JSON.parse(q.raw || '{}'); next(); };
express.raw = () => (q: any, _s: any, next: Fn) => { if (q.raw instanceof ArrayBuffer) q.body = Buffer.from(q.raw); next(); };
express.static = () => (_q: any, _s: any, next: Fn) => next();

export function handle(c: Call): Promise<{ status: number; body: string; cookie?: string }> {
  return new Promise((done) => {
    const [path, search = ''] = c.url.split('?'); let status = 200, cookie: string | undefined;
    const q: any = { method: c.method, headers: c.headers, raw: c.body, query: Object.fromEntries(new URLSearchParams(search)), params: {}, is: (t: string[]) => t.includes(c.headers['Content-Type'] ?? '') };
    const s: any = { locals: {}, headersSent: false, status(n: number) { status = n; return s; }, type() { return s; }, set(k: any, v?: string) { if (k === 'Set-Cookie') cookie = v; return s; }, json(v: unknown) { return s.send(JSON.stringify(v)); }, send(b: string) { s.headersSent = true; done({ status, body: b, cookie }); return s; } };
    const steps = layers.filter((l) => !l.method || l.method === c.method).flatMap((l) => { const m = l.match.exec(path); return m ? l.fns.map((fn) => ({ fn, params: Object.fromEntries(l.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) })) : []; });
    let i = 0;
    const next = async (err?: unknown): Promise<void> => {
      const st = steps[i++]; if (!st) { if (!s.headersSent) s.status(err ? 500 : 404).json({ error: err ? String(err) : 'Not found.' }); return; }
      const forErrors = st.fn.length === 4; if (forErrors !== !!err) return next(err); q.params = st.params;
      try { await (forErrors ? st.fn(err, q, s, next) : st.fn(q, s, next)); } catch (e) { if (!s.headersSent) await next(e); }
    };
    void next();
  });
}