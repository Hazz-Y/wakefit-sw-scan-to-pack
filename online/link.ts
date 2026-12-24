/** Online version: the app's server runs in this browser. This file replaces web/src/lib/link.ts there. */
import QRCode from 'qrcode';

export const ONLINE = true;
const KEY = 'sw_cookie'; // the sign-in, shared by all tabs like a cookie
type Answer = { id: number; status: number; body: string; cookie?: string };
const waiting = new Map<number, (a: Answer) => void>(); let next = 1;

// One server for all tabs, so an admin tab and a machine tab see the same pieces. Some phones only have the plain worker: one per tab.
const port: { postMessage(m: unknown): void } = (() => {
  const hear = (e: MessageEvent<Answer>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); };
  if (typeof SharedWorker !== 'undefined') { const w = new SharedWorker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'sw-server' }); w.port.onmessage = hear; w.port.start(); return w.port; }
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); w.onmessage = hear; return w;
})();

export async function call(path: string, init: { method: string; headers: Record<string, string>; body?: BodyInit }): Promise<Response> {
  const body = init.body instanceof Blob ? await init.body.arrayBuffer() : init.body; const id = next++;
  const a = await new Promise<Answer>((r) => { waiting.set(id, r); port.postMessage({ id, method: init.method, url: `/api${path}`, headers: { ...init.headers, cookie: localStorage.getItem(KEY) ?? '' }, body }); });
  if (a.cookie !== undefined) { if (/Max-Age=0\b/.test(a.cookie)) localStorage.removeItem(KEY); else localStorage.setItem(KEY, a.cookie.split(';')[0]); }
  return new Response(a.body, { status: a.status });
}
export function qrUrl(text: string) {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules; let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y * size + x]) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  const n = size + 4; return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${d}"/></svg>`)}`;
}