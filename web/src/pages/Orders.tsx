import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Play, Trash2 } from 'lucide-react';
import { post, useApi, when, type Row } from '../lib/api';
import { Picture, Thumb } from '../Pictures';
import { Bar, Button, Demo, Empty, Panel, Problem } from '../ui';

/** Product and quantity in, the cutlist with its machine sequence out: like the Order Screen of the Excel. */
export function Orders() {
  const { data: products } = useApi<Row[]>('/products'); const { data: orders, error } = useApi<Row[]>('/orders'); const [sku, setSku] = useState(''); const [qty, setQty] = useState('1'); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false); const go = useNavigate();
  const p = products?.find((x) => x.sku === sku); const n = /^\d+$/.test(qty) ? Number(qty) : 0; const total = p ? n * p.parts.reduce((a: number, x: Row) => a + x.qty, 0) : 0;
  const start = async () => { setBusy(true); setProblem(''); try { const r = await post('/orders', { sku, qty: n }); go(`/orders/${r.id}`); } catch (e) { setProblem((e as Error).message); setBusy(false); } };
  return (
    <div className="space-y-5">
      <h1 className="sr-only">Orders</h1>
      <Panel title="New order">
        <div className="flex flex-wrap items-end gap-4 px-4 py-4">
          <label className="min-w-0 flex-1 basis-72 font-semibold">Product<select value={sku} onChange={(e) => setSku(e.target.value)} className="mt-1 block h-11 w-full rounded-lg border border-line bg-white px-3 text-base"><option value="">Choose one of the {products?.length ?? 0} example products</option>{products?.map((x) => <option key={x.sku}>{x.sku}</option>)}</select></label>
          <label className="font-semibold">Quantity<input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} className="nums mt-1 block h-11 w-28 rounded-lg border border-line px-3 text-base" /></label>
          <Button kind="primary" className="h-11" disabled={!p || !n || busy} onClick={start}><Play size={16} />Start order{total ? ` (${total} pieces)` : ''}</Button>
        </div>
        {products && products.length <= 24 && <ul className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-3 xl:grid-cols-6">{products.map((x) => <li key={x.sku}><button type="button" data-product={x.sku} aria-pressed={sku === x.sku} onClick={() => setSku(sku === x.sku ? '' : x.sku)} className={`flex h-full w-full flex-col overflow-hidden rounded-xl border bg-white text-left ${sku === x.sku ? 'border-dusk ring-2 ring-dusk' : 'border-line hover:border-dusk'}`}><Picture t={{ sku: x.sku, name: x.sku }} className="aspect-4/3" tag={false} /><span className="block px-3 py-2 leading-snug font-semibold">{x.sku}</span></button></li>)}</ul>}
        {problem && <div className="px-4 pb-4"><Problem>{problem}</Problem></div>}
        {p && <div className="overflow-x-auto border-t border-line"><div className="flex items-center gap-4 px-4 py-3"><Thumb t={{ sku: p.sku, name: p.sku }} className="h-15 w-20" /><div><b className="text-lg">{p.sku}</b><p className="text-muted">{p.parts.length} components, {p.parts.reduce((a: number, x: Row) => a + x.qty, 0)} pieces in one set. Click a picture to see it large, with its drawing.</p></div></div><table className="w-full text-left" data-testid="cutlist"><thead className="text-[13px] text-muted"><tr>{['Component', 'Code', 'Size (mm)', 'Material', 'Pieces', 'Machines, in order'].map((h) => <th key={h} className="px-4 py-2 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{p.parts.map((x: Row) => <tr key={x.code + x.name} className="border-t border-line"><td className="px-4 py-1.5 font-semibold"><span className="flex items-center gap-3"><Thumb t={{ sku: p.sku, code: x.code, name: x.name, size: x.size }} />{x.name}</span></td><td className="px-4 whitespace-nowrap">{x.code}</td><td className="nums px-4 whitespace-nowrap">{x.size}</td><td className="px-4">{x.material}</td><td className="nums px-4 text-lg font-bold">{x.qty * n}</td><td className="px-4 py-1.5"><span className="flex flex-wrap items-center gap-1">{x.route.map((r: Row, i: number) => <span key={i} className="flex items-center gap-1"><span title={r.work} className="rounded-md bg-lavender px-2 py-0.5 font-semibold whitespace-nowrap">{r.name}</span><ChevronRight size={14} className="text-muted" /></span>)}<span className="whitespace-nowrap text-muted">Packing Line</span></span></td></tr>)}</tbody></table></div>}
      </Panel>
      <Panel title="All orders">{!orders ? (error ? <Problem>{error}</Problem> : <Empty>Loading</Empty>) : orders.length === 0 ? <Empty>No orders yet.</Empty> : <ul>{orders.map((o) => (
        <li key={o.id}><Link to={`/orders/${o.id}`} data-order-row={o.no} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 border-t border-line px-4 py-3 hover:bg-lavender md:grid-cols-[200px_minmax(0,1fr)_260px_110px_130px]"><b className="flex items-center gap-3 text-base"><Thumb plain t={{ sku: o.sku, name: o.sku }} />{o.no}{!!o.demo && <Demo />}</b><span className="truncate">{o.qty} × {o.sku}</span><Bar done={o.done} total={o.total} /><span className="nums"><b>{o.done}</b> of {o.total} packed</span><span className="nums text-[13px] text-muted">{when(o.at)}</span></Link></li>))}</ul>}</Panel>
    </div>);
}

/** Where every component of an order is: one box per machine of its route. */
export function OrderDetail() {
  const { id } = useParams(); const { data: o, error } = useApi<Row>(`/orders/${id}`); const [ask, setAsk] = useState(false); const go = useNavigate();
  if (!o) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  return (
    <div className="space-y-4">
      <Link to="/orders" className="inline-flex items-center gap-2 font-semibold text-dusk"><ArrowLeft size={18} />All orders</Link>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-line bg-white px-5 py-4">
        <Thumb t={{ sku: o.sku, name: o.sku }} className="h-20 w-28" /><div className="min-w-0 flex-1 basis-60"><h1 className="flex items-center gap-2 text-2xl font-bold">{o.no}{!!o.demo && <Demo />}</h1><p className="text-base">{o.qty} × {o.sku}</p></div>
        {[['Pieces packed', `${o.done} / ${o.total}`], ['Complete sets', `${o.sets} / ${o.qty}`], ['Made again', o.remade]].map(([t, v]) => <div key={t}><p className="text-muted">{t}</p><p className="nums text-2xl font-bold" data-testid={String(t)}>{v}</p></div>)}
        {ask ? <span className="flex items-center gap-2">Delete this order and its labels?<Button kind="bad" onClick={async () => { await post(`/orders/${o.id}/delete`); go('/orders'); }}>Delete</Button><Button onClick={() => setAsk(false)}>Cancel</Button></span> : <Button onClick={() => setAsk(true)}><Trash2 size={16} />Delete</Button>}
      </div>
      <Panel title="Where every component is" note={<span className="flex flex-wrap gap-x-4 gap-y-1"><span><b className="text-busy">blue</b> on the machine</span><span><b className="text-warn">amber</b> waiting</span><span><b className="text-ok">green</b> passed</span></span>}>
        <ul>{o.parts.map((t: Row) => (
          <li key={t.id} data-part={t.code} className="grid items-center gap-x-5 gap-y-2 border-t border-line px-4 py-3 lg:grid-cols-[300px_minmax(0,1fr)]">
            <div className="flex min-w-0 items-center gap-3"><Thumb t={{ sku: o.sku, code: t.code, name: t.name, size: t.size }} className="h-13 w-17" /><div className="min-w-0"><b className="block truncate text-base">{t.name}</b><span className="text-muted">{t.code} · <b className="nums text-ink">{t.total}</b> pieces</span></div></div>
            <ol className="flex flex-wrap items-stretch gap-1.5">{t.route.map((r: Row, i: number) => { const full = r.passed === t.total; return (
              <li key={i} className="flex items-center gap-1.5">{i > 0 && <ChevronRight size={16} className="text-muted" />}
                <Link to={`/track?part=${t.id}${r.station === 'PACK' ? '' : `&station=${r.station}`}`} title={`${r.work || r.name}: show the pieces`} className={`block w-39 rounded-lg border px-2.5 py-1.5 hover:border-dusk ${full ? 'border-[#a9d3bd] bg-[#eaf6ef]' : r.working || r.waiting ? 'border-dusk bg-white' : 'border-line bg-paper'}`}>
                  <span className="flex items-baseline justify-between gap-1"><b className="truncate text-[13px]">{r.name}</b><span className={`nums text-[13px] ${full ? 'font-bold text-ok' : 'text-muted'}`}>{r.passed}/{t.total}</span></span><Bar done={r.passed} total={t.total} />
                  <span className="nums mt-1 block h-4 text-[12px] leading-4 whitespace-nowrap">{r.working > 0 && <b className="mr-2 text-busy">{r.working} on it</b>}{r.waiting > 0 && <b className="text-warn">{r.waiting} {i ? 'waiting' : 'to make'}</b>}</span></Link></li>); })}</ol>
          </li>))}</ul>
      </Panel>
    </div>);
}
