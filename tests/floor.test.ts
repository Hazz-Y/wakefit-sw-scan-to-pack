import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, test } from 'node:test';
import { pictureName } from '../web/src/lib/pictures.ts';
import { ADMIN_PIN, TestServer } from './harness.ts';

process.env.DB_PATH = ':memory:'; // the simulation is tested in this process, with a clock that runs ahead
const { PRODUCTS, ...Floor } = await import('../server/floor.ts');
const Demo = await import('../server/demo.ts');
const { all } = await import('../server/db.ts');
const { readRoute, STATIONS } = await import('../server/stations.ts');
const s = new TestServer(4333); before(() => s.startAsAdmin()); after(() => s.dispose());

const scan = async (at: string, code: string, cookie?: string) => (await s.req('POST', `/m/${at}/scan`, { code }, cookie)).data;
const make = async (at: string, part: number, count = 1) => (await s.req('POST', `/m/${at}/make`, { part, count })).data;
const order = (id: number) => s.get(`/orders/${id}`);
const start = async (sku: string, qty: number) => order((await s.req('POST', '/orders', { sku, qty })).data.id);
const UNIS = PRODUCTS[0].sku;

test('the first open asks for an admin PIN; after that every screen needs a sign-in', async () => {
  const me = await s.req('GET', '/me', undefined, ''); assert.deepEqual([me.data.area, me.data.setup, me.data.stations.length], [null, false, STATIONS.length]);
  assert.equal((await s.req('POST', '/setup', { pin: '9999' }, '')).status, 409);
  for (const p of ['/live', '/orders', '/machines', '/pieces', '/m/KDT', '/sw', '/version', '/losses', '/products']) assert.equal((await s.req('GET', p, undefined, '')).status, 401, p);
  assert.equal((await s.req('POST', '/m/KDT/scan', { code: 'x' }, 'sw_4333=made-up')).status, 401);
  const form = await fetch(`${s.url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'area=ADMIN' }); assert.equal(form.status, 400);
});

test('a machine login sees and scans only its own machine, and nothing of the admin', async () => {
  const pins = new Map((await s.get('/machines')).map((m: any) => [m.id, m.pin])); const o = await start(UNIS, 1);
  const kdt = (await s.req('POST', '/login', { area: 'KDT', pin: pins.get('KDT') }, '')).cookie; assert.ok(kdt);
  const own = await s.req('GET', '/m/KDT', undefined, kdt); assert.equal(own.status, 200); assert.ok(own.data.make.some((m: any) => m.no === o.no));
  for (const p of ['/live', '/orders', `/orders/${o.id}`, '/products', '/machines', '/pieces', '/pieces/1', '/losses', '/sw', '/m/HR', '/m/NOPE']) assert.equal((await s.req('GET', p, undefined, kdt)).status, 403, p);
  for (const p of ['/m/HR/scan', '/m/HR/make', '/orders', `/orders/${o.id}/delete`, '/demo', '/machines/KDT/pin', '/pieces/1/remake', '/sw/scan', '/admin-pin']) assert.equal((await s.req('POST', p, {}, kdt)).status, 403, p);
  // It cannot touch a piece that is at another machine, and is not given the codes of labels it has not received.
  const other = (await s.get(`/pieces?part=${o.parts[1].id}`))[0].id; for (const p of ['reprint', 'damaged']) assert.equal((await s.req('POST', `/m/KDT/${p}`, { piece: other }, kdt)).status, 403);
  // A new PIN signs the machine out at once.
  await s.req('POST', '/machines/KDT/pin', {}); assert.equal((await s.req('GET', '/m/KDT', undefined, kdt)).status, 401); assert.equal((await s.req('POST', '/login', { area: 'KDT', pin: pins.get('KDT') }, '')).status, 401);
  // Guessing is slowed down, also for the right PIN.
  const now = (await s.get('/machines')).find((m: any) => m.id === 'PS').pin; const bad = now === '0000' ? '0001' : '0000';
  for (let i = 0; i < 5; i++) assert.equal((await s.req('POST', '/login', { area: 'PS', pin: bad }, '')).status, 401); assert.equal((await s.req('POST', '/login', { area: 'PS', pin: now }, '')).status, 429);
  const again = await s.req('POST', '/login', { area: 'ADMIN', pin: ADMIN_PIN }, ''); assert.equal(again.status, 200); await s.req('POST', '/logout', {}, again.cookie); assert.equal((await s.req('GET', '/live', undefined, again.cookie)).status, 401);
});

test('all 6 products go from raw wood to the packing line, one label per step', { timeout: 120000 }, async () => {
  const names = new Map(STATIONS.map((x) => [x.id, x.name]));
  await Promise.all(PRODUCTS.map(async (p) => {
    const o = await start(p.sku, 2); assert.equal(o.total, 2 * p.parts.reduce((a, x) => a + x.qty, 0)); assert.deepEqual([o.done, o.started, o.sets], [0, 0, 0]);
    for (const [i, part] of p.parts.entries()) {
      const t = o.parts[i], route = [...part.route.map((r) => r.station), 'PACK']; assert.equal(t.total, part.qty * 2);
      const first = await make(route[0], t.id, t.total); assert.equal(first.labels.length, t.total); assert.equal(new Set(first.labels.map((l: any) => l.code)).size, t.total);
      assert.equal((await s.req('POST', `/m/${route[0]}/make`, { part: t.id, count: 1 })).status, 409, 'never more than ordered');
      for (const [k, l] of first.labels.entries()) {
        let label = l;
        for (let step = 1; step < route.length; step++) {
          // The label says what is done and only the next machine.
          assert.deepEqual(label.done.map((d: any) => d.name), route.slice(0, step).map((r) => names.get(r))); assert.equal(label.next.name, names.get(route[step]));
          assert.ok(label.qr.endsWith(`|DONE ${route.slice(0, step).map((r) => names.get(r)).join(', ')}|NEXT ${names.get(route[step])}`), label.qr); assert.ok(label.qr.length < 300);
          const out = await scan(route[step - 1], label.qr); assert.equal(out.title, 'Done', out.message);
          const into = await scan(route[step], step % 2 ? label.qr : label.code.toLowerCase()); assert.equal(into.ok, true, into.message);
          if (route[step] === 'PACK') assert.equal(into.title === 'ORDER COMPLETE', i === p.parts.length - 1 && k === t.total - 1); else { assert.equal(into.title, 'IN'); assert.equal(into.labels.length, 1); assert.notEqual(into.labels[0].code, label.code); label = into.labels[0]; }
        }
      }
      const row = (await order(o.id)).parts[i]; assert.equal(row.done, t.total); assert.ok(row.route.every((r: any) => r.passed === t.total && !r.waiting && !r.working));
    }
    const end = await order(o.id); assert.deepEqual([end.done, end.sets], [o.total, 2]);
  }));
});

test('every wrong scan is stopped with a reason and a solution, and changes nothing', async () => {
  const o = await start(UNIS, 1); const top = o.parts[0]; const [l1] = (await make('KDT', top.id)).labels; const at = async () => (({ step, state, here }) => [step, state, here])(await s.get(`/pieces/${l1.piece}`));
  const refused = async (where: string, code: string, want: RegExp) => { const was = await at(), r = await scan(where, code); assert.equal(r.ok, false); assert.match(`${r.title}. ${r.message}`, want); assert.ok(r.fix); assert.deepEqual(await at(), was); };
  await refused('SA', l1.qr, /Wrong machine.*still on KDT.*Hand Router/); // not finished yet, and not the next machine
  assert.equal((await scan('KDT', l1.qr)).title, 'Done'); assert.equal((await scan('KDT', l1.qr)).title, 'Already done here');
  await refused('SA', l1.qr, /must go to Hand Router, not Sub Assembly/);
  const [l2] = (await scan('HR', l1.qr)).labels; assert.match(l2.qr, /DONE KDT, Hand Router\|NEXT Sub Assembly$/);
  await refused('HR', l1.qr, /Already in/); await refused('SA', l1.qr, /Old label/);
  await scan('HR', l2.qr); await refused('SA', l1.qr, /Old label.*already has label 2/);
  for (const x of ['HELLO', '503-18', l2.qr.replace(l2.code.slice(-5), 'AAAAA'), 'SW|999999|1|AAAAA|x', '']) { const r = await scan('SA', x); assert.equal(r.ok, false); assert.ok(r.fix); }
  // Another keyboard layout, or a scanner that sends lower case, reads the same.
  assert.equal((await scan('SA', l2.qr.toLowerCase().replaceAll('|', '~'))).title, 'IN');
  const log = (await s.get(`/pieces/${l1.piece}`)).log; assert.equal(log.filter((x: any) => !x.ok).length, 5); assert.ok(log.filter((x: any) => !x.ok).every((x: any) => x.fix));
});

test('a missed OUT scan is closed by the next machine, a lost label is printed again, a damaged piece is made again', async () => {
  const o = await start(UNIS, 1); const top = o.parts[0]; const [l1] = (await make('KDT', top.id)).labels; const id = l1.piece;
  const missed = await scan('HR', l1.qr); assert.deepEqual([missed.ok, missed.warn, missed.title], [true, true, 'IN']); assert.match(missed.message, /missed on KDT/); const l2 = missed.labels[0];
  // The old label was destroyed by the machine: nothing is lost, the new one takes over. The same label can be printed again.
  const again = (await s.req('POST', '/m/HR/reprint', { piece: id })).data; assert.equal(again.code, l2.code);
  await scan('HR', l2.qr); assert.equal((await s.req('POST', '/m/HR/reprint', { piece: id })).status, 403); assert.equal((await s.req('POST', '/m/SA/reprint', { piece: id })).data.code, l2.code);
  await scan('SA', l2.qr); const lost = (await s.req('POST', '/m/SA/damaged', { piece: id })).data; assert.match(lost.message, /damaged on Sub Assembly.*list of KDT/);
  assert.match((await scan('SA', l2.qr)).message, /cancelled/); const now = await order(o.id); assert.deepEqual([now.parts[0].route[0].waiting, now.remade, now.total], [1, 1, o.total]);
  const loss = (await s.get('/losses'))[0]; assert.deepEqual([loss.station, loss.piece], ['SA', id]); assert.equal((await s.get('/machines')).find((m: any) => m.id === 'SA').loss, 1);
  // The new one gets new labels, and the cancelled ones stay cancelled.
  const [n1] = (await make('KDT', top.id)).labels; assert.equal(n1.piece, id); assert.notEqual(n1.code, l1.code); await scan('KDT', n1.qr); assert.match((await scan('HR', l1.qr)).message, /cancelled/); assert.equal((await scan('HR', n1.qr)).title, 'IN');
  await scan('HR', (await s.get(`/pieces/${id}`)).label.qr); const between = (await s.req('POST', `/pieces/${id}/remake`, { why: 'lost' })).data; assert.match(between.message, /lost between Hand Router and Sub Assembly/);
  assert.equal((await s.req('POST', `/pieces/${id}/remake`, { why: 'lost' })).status, 409); // it is raw wood again
});

test('every scan of a known piece says which component it is, so that the right picture is shown', async () => {
  const o = await start(UNIS, 1); const leg = PRODUCTS[0].parts[4], t = o.parts[4]; const made = await make('BACCI', t.id, 2), [l] = made.labels; const want = { sku: UNIS, code: leg.code, name: leg.name, size: leg.size, material: leg.material, total: 4, no: o.no, nr: l.nr };
  assert.deepEqual(made.part, want); assert.deepEqual((await scan('SA', l.qr)).part, want, 'also when it is stopped'); assert.deepEqual((await scan('BACCI', l.qr)).part, want); assert.equal((await s.get('/m/PACK')).coming.find((p: any) => p.id === l.piece).sku, UNIS); assert.deepEqual((await scan('PACK', l.code)).part, want);
  assert.equal('part' in (await scan('SA', 'HELLO')), false, 'an unknown code shows no picture'); assert.equal((await s.req('POST', '/m/BACCI/damaged', { piece: made.labels[1].piece })).data.ok, true);
});

test('every component and product has a realistic picture and a drawing with its own sizes', () => {
  const at = (sku: string, code: string | null, kind: string) => join(import.meta.dirname, '..', 'web', 'public', 'parts', `${pictureName(sku, code)}.${kind}`); const names = new Set<string>();
  for (const p of PRODUCTS) for (const x of [null, ...p.parts]) {
    const jpg = at(p.sku, x?.code ?? null, 'jpg'), svg = at(p.sku, x?.code ?? null, 'svg'); assert.ok(!names.has(jpg), `${jpg} is used twice`); names.add(jpg); assert.ok(existsSync(jpg), jpg); assert.deepEqual([...readFileSync(jpg).subarray(0, 3)], [0xff, 0xd8, 0xff]);
    const text = readFileSync(svg, 'utf8'); assert.doesNotMatch(text, /NaN|undefined|Infinity/); if (x) { const numbers = [...text.matchAll(/>([\d.]+)<\/text>/g)].map((m) => m[1]); for (const n of x.size.split(' × ')) assert.ok(numbers.includes(n), `${p.sku} ${x.code}: ${n} is not in the drawing`); }
  }
});

test('orders: bad input is refused, deleting removes everything of that order, search finds pieces', async () => {
  for (const b of [{}, { sku: 'x', qty: 1 }, { sku: UNIS, qty: 0 }, { sku: UNIS, qty: 1.5 }, { sku: UNIS, qty: 'many' }, { sku: UNIS, qty: 501 }]) assert.equal((await s.req('POST', '/orders', b)).status, 400, JSON.stringify(b));
  const o = await start(UNIS, 3); const [l] = (await make('ROVER', o.parts[1].id)).labels;
  assert.deepEqual((await s.get(`/pieces?text=${encodeURIComponent(l.qr)}`)).map((p: any) => p.id), [l.piece]); assert.equal((await s.get(`/pieces?text=${o.no}`)).length, 30); assert.equal((await s.get(`/pieces?text=${o.no}%20leg`)).length, 12); assert.equal((await s.get('/pieces?text=%25')).length, 0);
  assert.equal((await s.get(`/pieces?part=${o.parts[1].id}&station=SA`)).length, 0); assert.equal((await s.get(`/pieces?part=${o.parts[1].id}&station=ROVER`)).length, 6);
  for (const b of [{ part: o.parts[1].id, count: 0 }, { part: o.parts[1].id, count: 201 }]) assert.equal((await s.req('POST', '/m/ROVER/make', b)).status, 400); assert.equal((await s.req('POST', '/m/KDT/make', { part: o.parts[1].id, count: 1 })).status, 409, 'not the first machine of this part');
  await s.req('POST', `/orders/${o.id}/delete`, {}); assert.equal((await s.req('GET', `/orders/${o.id}`)).status, 404); assert.match((await scan('ROVER', l.qr)).message, /not a piece label/);
});

test('data stays after a restart', async () => {
  const was = await s.get('/orders'); await s.stop(); await s.start(); assert.deepEqual(await s.get('/orders'), was);
});

test('the Beam Saw: data that still has its old wrong name is kept and renamed', async () => {
  const t = new TestServer(4334); try {
    await t.startAsAdmin(); const sku = PRODUCTS.find((p) => p.parts.some((x) => x.route.some((r) => r.station === 'BEAM')))!.sku; const id = (await t.req('POST', '/orders', { sku, qty: 1 })).data.id, was = await t.get(`/orders/${id}`), pin = (await t.get('/machines')).find((m: any) => m.id === 'BEAM').pin;
    const part = was.parts.find((p: any) => p.route[0].station === 'BEAM'); const [label] = (await t.req('POST', '/m/BEAM/make', { part: part.id, count: 1 })).data.labels; assert.match((await t.req('POST', '/m/SA/scan', { code: label.qr })).data.message, /Beam Saw/); // written in the log of another machine
    const before = await t.get(`/orders/${id}`), log = (await t.get(`/pieces/${label.piece}`)).log; await t.stop();
    const db = new DatabaseSync(join(t.dir, 'test.db')); db.exec("UPDATE fl_parts SET route = replace(replace(route, 'BEAM', 'BAND'), 'Beam Saw', 'Band Saw'); UPDATE fl_pieces SET here = 'BAND' WHERE here = 'BEAM'; UPDATE fl_log SET station = 'BAND' WHERE station = 'BEAM'; UPDATE fl_log SET text = replace(text, 'Beam Saw', 'Band Saw'), fix = replace(fix, 'Beam Saw', 'Band Saw'); UPDATE fl_pins SET station = 'BAND' WHERE station = 'BEAM'"); assert.ok(db.prepare("SELECT 1 FROM fl_pieces WHERE here = 'BAND'").get()); db.close();
    await t.start(); assert.deepEqual(await t.get(`/orders/${id}`), before); assert.deepEqual((await t.get(`/pieces/${label.piece}`)).log, log); const m = await t.get('/machines'); assert.equal(m.length, STATIONS.length); assert.equal(m.find((x: any) => x.id === 'BEAM').pin, pin); assert.equal((await t.req('POST', '/m/BEAM/scan', { code: label.qr })).data.title, 'Done'); assert.doesNotMatch(JSON.stringify([await t.get('/live'), await t.get(`/pieces/${label.piece}`), await t.get('/products')]), /band.?saw|"BAND"/i);
  } finally { await t.dispose(); }
});

test('machine codes of the cutlist', () => {
  const r = (...c: string[]) => readRoute(c).steps.map((x) => x.station).join('>');
  assert.equal(r('K', 'HR R9/SA'), 'KDT>HR>SA'); assert.equal(r('RR60', 'VT-BBS', 'SA'), 'HR>VTAP>SA'); assert.equal(r('PS', 'PR', 'HS'), 'PS>PR>HS'); assert.equal(r('M.Tenon', 'M', 'R'), 'TENON>MORT>ROVER'); assert.equal(r('HR-C12/HR-EXP', 'SA'), 'HR>SA'); assert.deepEqual(readRoute(['Band Saw', 'SA']).steps[0], { station: 'BEAM', work: 'Beam Saw' }); assert.equal(r('BEAM SAW'), 'BEAM'); assert.deepEqual(readRoute(['PM30X30_S15']).unknown, ['PM30X30_S15']);
});

test('the simulation finishes orders, shows each kind of mistake, and leaves a machine worked by hand alone', () => {
  const ahead = (n: number) => { for (let i = 0; i < n; i++) { Demo.watched(); Demo.tick(Date.now() + 1e6); } };
  const total = () => { for (const o of Floor.orders()) { const d = Floor.order(o.id); for (const p of d.parts) assert.equal(p.route[0].waiting + p.route[0].working + p.route[0].passed, p.total); } };
  const seen = new Set<string>(); for (let i = 0; i < 40; i++) { ahead(25); total(); for (const l of all('SELECT DISTINCT kind, text FROM fl_log WHERE ok = 0')) seen.add(/^(Damaged|The OUT scan was missed|This is an old label|This piece is already on)/.exec(l.text)?.[1] ?? (/must go to/.test(l.text) ? 'wrong machine' : l.text)); }
  assert.deepEqual([...seen].sort(), ['Damaged', 'The OUT scan was missed', 'This piece is already on', 'wrong machine']);
  const list = Floor.orders(); assert.ok(list[0].id > 6, 'keeps starting orders'); assert.ok(list.filter((o) => o.done === o.total).length <= 4); assert.ok(list.filter((o) => o.done < o.total).length <= 3);
  Demo.control({ station: 'SA', byHand: true }); const was = Floor.machine('SA', true).counts.working; ahead(60); const sa = Floor.machine('SA', true); assert.equal(sa.counts.working, was); assert.ok(sa.counts.coming > 0);
  assert.equal(Floor.scan('SA', sa.coming[0].label!.qr).title, 'IN'); // the person scans it
  Demo.control({ action: 'reset' }); assert.equal(Floor.orders().length, 0);
});
