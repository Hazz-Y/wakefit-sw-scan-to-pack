import express, { type NextFunction, type Request, type Response } from 'express';
import QRCode from 'qrcode';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as Auth from './auth.ts';
import { AppError, DB_PATH } from './db.ts';
import * as Demo from './demo.ts';
import * as Floor from './floor.ts';
import { station, STATIONS } from './stations.ts';
import * as Sw from './sw.ts';

if (process.argv.includes('--reset-admin-pin')) { Auth.resetAdminPin(); console.log('Admin PIN removed. Open the app and choose a new one.'); process.exit(0); }

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));
app.use((_q, s, next) => { s.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' }); next(); });

let version = Date.now(); // moves on every change; screens watch it to stay live
const changed = () => { version++; };
Demo.onChange(changed);

// ---------------------------------------------------------------- signing in
const port = Number(process.env.PORT || 4200);
const COOKIE = `sw_${port}`;
const token = (q: Request) => q.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
const signIn = (s: Response, r: { token: string; area: string; seconds: number }) => { s.set('Set-Cookie', `${COOKIE}=${r.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${r.seconds}`).json({ area: r.area }); };
// A page of another site cannot send JSON or a raw file here, and the cookie is not sent for it either.
app.use('/api', (q, _s, next) => { if (q.method !== 'GET' && !q.is(['application/json', 'application/octet-stream'])) throw new AppError('Bad request.'); next(); });
app.get('/api/me', (q, s) => { const area = Auth.who(token(q)); s.json({ area, name: area && (station(area)?.name ?? 'Master Admin'), setup: Auth.needsSetup(), stations: STATIONS.map((x) => ({ id: x.id, name: x.name })) }); });
app.post('/api/setup', (q, s) => { signIn(s, Auth.setup(q.body?.pin)); });
app.post('/api/login', (q, s) => { signIn(s, Auth.login(q.body?.area, q.body?.pin)); });
app.post('/api/logout', (q, s) => { Auth.logout(token(q)); s.set('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`).json(true); });

app.use('/api', (q, s, next) => { const area = Auth.who(token(q)); if (!area) throw new AppError('Please sign in.', 401); s.locals.area = area; next(); });
const admin = (_q: Request, s: Response, next: NextFunction) => { if (s.locals.area !== Auth.ADMIN) throw new AppError('Only the master admin can open this.', 403); next(); };
/** The machine in the address. A machine login can only be itself. */
const machine = (q: Request, s: Response, next: NextFunction) => {
  const id = String(q.params.machine); if (s.locals.area !== Auth.ADMIN && s.locals.area !== id) throw new AppError('This is not your machine.', 403);
  if (!station(id)) throw new AppError('Machine not found.', 404); next();
};
const at = (q: Request) => String(q.params.machine);

app.get('/api/version', (_q, s) => { if (s.locals.area === Auth.ADMIN) Demo.watched(); s.json(version); });
app.get('/api/qr', async (q, s) => {
  const text = String(q.query.text ?? ''); if (!text || text.length > 400) throw new AppError('Bad QR text.');
  s.set('Cache-Control', 'private, max-age=86400').type('svg').send(await QRCode.toString(text, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' }));
});

// ---------------------------------------------------------------- a machine
app.get('/api/m/:machine', machine, (q, s) => { s.json(Floor.machine(at(q), s.locals.area === Auth.ADMIN)); });
app.post('/api/m/:machine/scan', machine, (q, s) => { const r = Floor.scan(at(q), q.body?.code); changed(); s.json(r); });
app.post('/api/m/:machine/make', machine, (q, s) => { const r = Floor.makeLabels(at(q), q.body?.part, q.body?.count); changed(); s.json(r); });
app.post('/api/m/:machine/reprint', machine, (q, s) => { const r = Floor.reprint(at(q), q.body?.piece); changed(); s.json(r); });
app.post('/api/m/:machine/damaged', machine, (q, s) => { const r = Floor.remake(at(q), q.body?.piece, 'damaged'); changed(); s.json(r); });

// ---------------------------------------------------------------- the master admin
app.use('/api', admin);
app.get('/api/live', (_q, s) => { s.json({ ...Floor.live(), demo: Demo.state() }); });
app.post('/api/demo', (q, s) => { Demo.control(q.body ?? {}); changed(); s.json(Demo.state()); });
app.get('/api/products', (_q, s) => { s.json(Floor.PRODUCTS.map((p) => ({ ...p, parts: p.parts.map((x) => ({ ...x, route: x.route.map((r) => ({ ...r, name: station(r.station)!.name })) })) }))); });
app.get('/api/orders', (_q, s) => { s.json(Floor.orders()); });
app.post('/api/orders', (q, s) => { const r = Floor.createOrder(q.body?.sku, q.body?.qty); changed(); s.json(r); });
app.get('/api/orders/:id', (q, s) => { s.json(Floor.order(Number(q.params.id))); });
app.post('/api/orders/:id/delete', (q, s) => { Floor.deleteOrder(Number(q.params.id)); changed(); s.json(true); });
app.get('/api/pieces', (q, s) => { s.json(Floor.find(q.query)); });
app.get('/api/pieces/:id', (q, s) => { s.json(Floor.history(q.params.id)); });
app.post('/api/pieces/:id/reprint', (q, s) => { const r = Floor.reprint(null, q.params.id); changed(); s.json(r); });
app.post('/api/pieces/:id/remake', (q, s) => { const r = Floor.remake(null, q.params.id, q.body?.why); changed(); s.json(r); });
app.get('/api/losses', (_q, s) => { s.json(Floor.losses()); });
app.get('/api/machines', (_q, s) => { const pins = Auth.pins(), live = Floor.counts(), d = Demo.state(); s.json(STATIONS.map((x, i) => ({ ...x, ...live[i], pin: pins.get(x.id), byHand: d.byHand.includes(x.id) }))); });
app.post('/api/machines/:id/pin', (q, s) => { Auth.changePin(String(q.params.id)); changed(); s.json(true); });
app.post('/api/admin-pin', (q, s) => { signIn(s, Auth.changeAdminPin(q.body?.old, q.body?.pin)); });
// Packing of batch 503, with the stickers of the Google Sheet.
app.get('/api/sw', (q, s) => { s.json(Sw.overview(q.query.batch)); });
app.get('/api/sw/box', (q, s) => { s.json(Sw.showBox(q.query.job)); });
app.post('/api/sw/scan', (q, s) => { const r = Sw.scan(q.body ?? {}); changed(); s.json(r); });
app.post('/api/sw/pack', (q, s) => { const r = Sw.packShort(q.body?.job); changed(); s.json(r); });
app.post('/api/sw/undo', (q, s) => { const r = Sw.undo(q.body?.scan); changed(); s.json(r); });
app.post('/api/sw/import', express.raw({ type: 'application/octet-stream', limit: '25mb' }), (q, s) => {
  if (!Buffer.isBuffer(q.body) || !q.body.length) throw new AppError('Choose the .xlsx file.');
  const r = Sw.importFile(q.body, String(q.query.name ?? 'upload.xlsx')); changed(); s.json(r);
});

app.use('/api', (_q, s) => { s.status(404).json({ error: 'Not found.' }); });
app.use('/api', (err: any, _q: Request, s: Response, next: NextFunction) => {
  if (s.headersSent) return next(err);
  if (err instanceof AppError) return void s.status(err.status).json({ error: err.message });
  if (err?.type === 'entity.too.large') return void s.status(413).json({ error: 'The file is too large.' });
  if (err?.type?.startsWith?.('entity.')) return void s.status(400).json({ error: 'The request could not be read.' });
  console.error(err); s.status(500).json({ error: 'Something went wrong on the server.' });
});

const web = process.env.WEB_DIR || join(import.meta.dirname, '..', 'build');
if (existsSync(web)) { app.use(express.static(web)); app.get('/{*path}', (_q, s) => { s.sendFile(join(web, 'index.html')); }); }

const host = process.env.HOST || '127.0.0.1'; // this computer only, unless HOST is set
const server = app.listen(port, host, (err?: Error) => {
  if (err) { console.error(`Cannot start on port ${port}: ${err.message}`); process.exit(1); }
  console.log(`\n  WAKEFIT | SW Shop Floor\n  Open  http://localhost:${port}\n  Data  ${DB_PATH}\n`);
});
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { server.closeAllConnections(); server.close(() => process.exit(0)); });
