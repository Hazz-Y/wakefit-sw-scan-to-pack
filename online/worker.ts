/** The app's own server (server/index.ts, not changed) running in the browser. */
import { Buffer } from 'buffer';
import { open, saveSoon } from './node/sqlite.ts';
import { handle } from './node/express.ts';

Object.assign(globalThis, { Buffer, process: { argv: [], env: { DB_PATH: ':memory:' }, on() {}, exit() {} } });
// Messages that come while the database opens wait here.
const ready = (async () => { await open(); await import('../server/index.ts'); })();
ready.catch((e) => console.error('The app could not start', e));
const listen = (port: { postMessage(m: unknown): void }) => async (e: MessageEvent) => {
  const { id, ...q } = e.data;
  try { await ready; port.postMessage({ id, ...(await handle(q)) }); if (q.method !== 'GET') saveSoon(100); }
  catch (x) { port.postMessage({ id, status: 500, body: JSON.stringify({ error: `The app could not start in this browser. ${(x as Error).message}` }) }); }
};
const scope = globalThis as any;
if ('onconnect' in scope) scope.onconnect = (e: MessageEvent) => { const p = e.ports[0]; p.onmessage = listen(p); };
else scope.onmessage = listen(scope);