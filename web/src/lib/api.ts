import { useCallback, useEffect, useRef, useState } from 'react';

export type Row = Record<string, any>;

class Refused extends Error { status: number; constructor(m: string, status: number) { super(m); this.status = status; } }
async function send(method: string, path: string, headers: Record<string, string>, body: BodyInit | undefined, broken: string) {
  let r: Response; try { r = await fetch(`/api${path}`, { method, headers, body }); } catch { throw new Error(broken); }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Refused(data?.error ?? `Request failed (${r.status})`, r.status);
  if (method !== 'GET') void check(); // show the result of one's own action at once
  return data;
}
export const api = <T = any>(method: string, path: string, body?: unknown): Promise<T> => send(method, path, body === undefined ? {} : { 'Content-Type': 'application/json' }, body === undefined ? undefined : JSON.stringify(body), 'The app is not running. Start it again.');
export const upload = <T = any>(path: string, file: File): Promise<T> => send('POST', path, { 'Content-Type': 'application/octet-stream' }, file, 'The file could not be sent. Close it in Excel and choose it again.');
export const post = <T = any>(path: string, body: unknown = {}) => api<T>('POST', path, body);

/** Live updates: the server's version number moves on every change, and each screen then re-reads its data. */
export const live = new EventTarget();
let timer: ReturnType<typeof setTimeout> | undefined;
let seen: number | null = null;
export async function check() {
  clearTimeout(timer);
  try {
    const v = await api<number>('GET', '/version');
    if (seen !== null && v !== seen) live.dispatchEvent(new Event('change'));
    seen = v;
  } catch (e) { if (e instanceof Refused && e.status === 401) { clearTimeout(timer); live.dispatchEvent(new Event('signed-out')); return; } }
  clearTimeout(timer);
  timer = setTimeout(check, document.hidden ? 5000 : 1000);
}

export function useApi<T = any>(path: string | null) {
  const [state, set] = useState<{ path: string | null; data: T | null; error: string | null }>({ path: null, data: null, error: null });
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const n = ++seq.current;
    if (!path) { set({ path, data: null, error: null }); return; }
    try { const data = await api<T>('GET', path); if (n === seq.current) set({ path, data, error: null }); }
    catch (e) { if (n === seq.current) set((s) => ({ path, data: s.path === path ? s.data : null, error: (e as Error).message })); }
  }, [path]);
  useEffect(() => {
    void reload(); live.addEventListener('change', reload);
    return () => { seq.current++; live.removeEventListener('change', reload); };
  }, [reload]);
  const current = state.path === path;
  return { data: current ? state.data : null, error: current ? state.error : null };
}

export const qrUrl = (text: string) => `/api/qr?text=${encodeURIComponent(text)}`;
export const when = (s: string) => new Date(s).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const clock = (s: string) => new Date(s).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
/** How long a piece has not moved. */
export function since(s: string) { const m = Math.max(0, Math.floor((Date.now() - Date.parse(s)) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} days`; }
/** Waits for every picture, or the paper would have empty labels. */
export async function printPage() { await Promise.all([...document.querySelectorAll<HTMLImageElement>('[data-label] img')].map((i) => i.decode().catch(() => undefined))); window.print(); }
