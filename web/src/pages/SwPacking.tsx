import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, PackageCheck, Printer, Undo2, Upload, X } from 'lucide-react';
import { post, upload, useApi, when, type Row } from '../lib/api';
import { beep, ScanField } from '../scanner/ScanField';
import { BigQr, Button, Modal, Problem, QrButton, ResultPanel, type OnQr, type Result } from '../ui';

/** Scan-to-pack for solid wood: scan the JO, scan its piece stickers, box complete. */
export function SwPacking() {
  const [params, setParams] = useSearchParams(); const job = params.get('jo');
  const open = useCallback((j: string | null) => setParams(j ? { jo: j } : {}, { replace: true }), [setParams]);
  const { data: box, error } = useApi<Row>(job ? `/sw/box?job=${encodeURIComponent(job)}` : null);
  const [result, setResult] = useState<Result | null>(null); const [last, setLast] = useState<number | null>(null); const [short, setShort] = useState(false);
  const [practice, setPractice] = useState(() => localStorage.getItem('practice') === '1');
  const [big, setBig] = useState<{ code: string; caption: string } | null>(null); const closeBig = useCallback(() => setBig(null), []);
  const onQr = practice ? setBig : undefined;
  useEffect(() => { if (error) open(null); }, [error, open]);

  const act = async (path: string, body: Row) => {
    try {
      const r = await post(path, body); setResult({ ok: r.ok, warn: r.warn, title: r.title, text: r.message, fix: r.fix }); beep(r.ok);
      setLast(r.scan ?? null); if (r.ok && r.box !== job) open(r.box);
    } catch (e) { setResult({ ok: false, title: 'Stop', text: (e as Error).message }); beep(false); }
  };
  const left = box ? box.total - box.done : 0;
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
      <section className="space-y-4 lg:sticky lg:top-5">
        <h1 className="sr-only">SW Packing</h1>
        <ScanField label={job ? 'Now scan the pieces' : 'Scan the JO'} onScan={(code) => act('/sw/scan', { code, box: job })} />
        <ResultPanel result={result} />
        {last !== null && <Button className="w-full" onClick={() => act('/sw/undo', { scan: last })}><Undo2 size={18} />Undo last scan</Button>}
        {box && <>
          <div className="flex items-baseline justify-between gap-3"><span className="text-lg font-semibold">Pieces scanned</span><span className="nums text-4xl font-bold" data-testid="count">{box.done} / {box.total}</span></div>
          {!box.packedAt && <Button kind="outlineBad" big className="w-full" onClick={() => setShort(true)}><PackageCheck />Pack without the rest</Button>}
          <Button className="w-full" onClick={() => { open(null); setResult(null); setLast(null); }}><X size={18} />Close, finish later</Button>
        </>}
        <label className="flex cursor-pointer items-center gap-2 text-muted"><input type="checkbox" className="size-4 accent-[#49345f]" checked={practice} onChange={(e) => { setPractice(e.target.checked); localStorage.setItem('practice', e.target.checked ? '1' : '0'); }} />Practice: show QR codes on this screen</label>
      </section>
      {job ? (box ? <Pieces box={box} onQr={onQr} /> : <p className="text-muted">Loading</p>) : <Orders onOpen={(j) => act('/sw/scan', { code: j })} onQr={onQr} />}
      {short && box && <Modal title={`Pack JO ${box.job} without ${left} piece(s)?`} onClose={() => setShort(false)} footer={<><Button onClick={() => setShort(false)}>Cancel</Button><Button kind="bad" onClick={() => { setShort(false); void act('/sw/pack', { job: box.job }); }}>Pack without them</Button></>}>
        <p className="mb-2 text-base">These pieces were not scanned:</p><ul>{box.items.filter((i: Row) => !i.at).map((i: Row) => <li key={i.id} className="flex justify-between gap-3 border-t border-line py-1.5"><b>{i.name}</b><span className="nums whitespace-nowrap">{i.part} · {i.piece}/{i.pieces}</span></li>)}</ul></Modal>}
      {big && <BigQr code={big.code} caption={big.caption} onClose={closeBig} />}
    </div>);
}

function Pieces({ box, onQr }: { box: Row; onQr: OnQr }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-line bg-white">
      <header className="bg-lavender px-4 py-3"><h2 className="text-lg font-bold">{box.sku}</h2><p className="text-[15px]"><b>JO {box.job}</b>{box.description && ` · ${box.description}`}</p></header>
      <div className="overflow-x-auto"><table className="w-full text-left">
        <thead className="text-[13px] text-muted"><tr>{['', 'Piece', 'Part', 'Part code', 'Size (mm)', 'Board', 'Scanned'].map((h, i) => <th key={i} className="px-3 py-1.5 font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{box.items.map((p: Row) => (
          <tr key={p.id} data-piece={p.raw} data-state={p.at ? 'OK' : 'TODO'} className={`h-[29px] border-t border-line ${p.at ? 'bg-[#eaf6ef]' : ''}`}>
            <td className="w-9 pl-3">{p.at ? <CheckCircle2 size={20} className="text-ok" aria-label="OK" /> : <span className="block size-[18px] rounded-full border-2 border-[#c9bdd1]" aria-label="Not scanned" />}</td>
            <td className="nums px-3 whitespace-nowrap">{p.piece} / {p.pieces}</td><td className="px-3 font-semibold whitespace-nowrap">{p.name}</td><td className="px-3 whitespace-nowrap">{p.part}</td><td className="nums px-3 whitespace-nowrap">{p.size.replaceAll('*', ' × ')}</td><td className="px-3">{p.board}</td>
            <td className="nums px-3 text-[13px] whitespace-nowrap"><span className="flex items-center justify-between gap-2">{p.at ? when(p.at) : <span className="text-muted">Not scanned</span>}{onQr && !p.at && <QrButton code={p.raw} caption={`${p.name}, piece ${p.piece} of ${p.pieces}`} onQr={onQr} />}</span></td>
          </tr>))}</tbody>
      </table></div>
    </section>);
}

const LOOK: Record<string, [string, string]> = { WAITING: ['Not started', 'bg-lavender text-ink'], PACKING: ['Packing', 'bg-[#e3eefa] text-busy'], PACKED: ['Packed', 'bg-ok text-white'], SHORT: ['Packed, pieces missing', 'bg-warn text-white'] };
const FILTERS = [['', 'All'], ['WAITING', 'Not started'], ['PACKING', 'Packing'], ['PACKED', 'Packed']];
function Orders({ onOpen, onQr }: { onOpen: (job: string) => void; onQr: OnQr }) {
  const [batch, setBatch] = useState(''); const { data, error } = useApi<Row>(batch ? `/sw?batch=${batch}` : '/sw'); const [filter, setFilter] = useState('');
  const file = useRef<HTMLInputElement>(null); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false);
  const load = async (f: File) => {
    setBusy(true); setNote(null);
    try { const r = await upload(`/sw/import?name=${encodeURIComponent(f.name)}`, f); setBatch(r.batch); setNote({ ok: true, text: `Batch ${r.batch} loaded: ${r.jos} JOs, ${r.stickers} stickers. Earlier scans are kept.` }); }
    catch (e) { setNote({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  };
  if (!data) return error ? <Problem>{error}</Problem> : <p className="text-muted">Loading</p>;
  const rows = data.orders.filter((o: Row) => !filter || o.status === filter);
  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">{data.batch ? `SW Batch ${data.batch}` : 'SW Packing'}</h2>
        {data.batches.length > 1 && <select aria-label="Batch" value={data.batch} onChange={(e) => setBatch(e.target.value)} className="h-10 rounded-lg border border-line bg-white px-3">{data.batches.map((b: Row) => <option key={b.batch} value={b.batch}>Batch {b.batch}</option>)}</select>}
        {data.batch && <Link to="/sw/labels" className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 font-semibold hover:bg-lavender"><Printer size={16} />Print stickers</Link>}
        <Button className={data.batch ? '' : 'ml-auto'} disabled={busy} onClick={() => file.current?.click()}><Upload size={16} />{busy ? 'Reading' : 'Upload Excel'}</Button>
        <input ref={file} type="file" accept=".xlsx" className="hidden" aria-label="SW Auto Expander Excel" onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f).finally(() => { if (file.current) file.current.value = ''; }); }} />
      </div>
      {note && (note.ok ? <p role="status" className="flex items-center gap-2 rounded-lg bg-[#e3f3ea] px-4 py-3 font-medium"><Check size={18} className="text-ok" />{note.text}</p> : <Problem>{note.text}</Problem>)}
      {!data.batch ? <p className="rounded-xl border border-line bg-white p-6 text-lg text-muted">Upload the SW Auto Expander Excel. Its JOs and stickers will be listed here.</p> : <>
        <div className="flex flex-wrap gap-2">{FILTERS.map(([v, l]) => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className={`h-10 rounded-lg px-4 font-semibold ${filter === v ? 'bg-dusk text-white' : 'border border-line bg-white hover:bg-lavender'}`}>{l} <span className="nums">({data.orders.filter((o: Row) => !v || o.status === v).length})</span></button>)}</div>
        {rows.length === 0 ? <p className="rounded-xl border border-line bg-white p-6 text-lg text-muted">No JOs here.</p> : <div className="overflow-x-auto rounded-xl border border-line bg-white"><table className="w-full text-left">
          <thead className="bg-lavender text-[13px]"><tr>{['JO', 'Product', 'Status', 'Pieces', ''].map((h, i) => <th key={i} className="px-4 py-2 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody>{rows.map((o: Row) => { const [text, look] = LOOK[o.status === 'PACKED' && o.done < o.total ? 'SHORT' : o.status]; return (
            <tr key={o.job} data-jo={o.job} className="border-t border-line hover:bg-paper"><td className="px-4 py-2"><button type="button" onClick={() => onOpen(o.job)} className="font-bold whitespace-nowrap text-dusk underline underline-offset-2">{o.job}</button></td><td className="px-4">{o.description || o.sku}</td><td className="px-4"><span className={`rounded-md px-2.5 py-1 text-[13px] font-bold whitespace-nowrap ${look}`}>{text}</span></td><td className="nums px-4 whitespace-nowrap">{o.done} / {o.total}</td><td className="w-12 px-4">{onQr && <QrButton code={o.job} caption={`JO ${o.job}`} onQr={onQr} />}</td></tr>); })}</tbody>
        </table></div>}
        {data.issues.length > 0 && <details className="rounded-xl border border-line bg-white px-4 py-3"><summary className="cursor-pointer font-bold text-warn">{data.issues.length} thing(s) to check in the Excel</summary><ul className="mt-2">{data.issues.map((m: string, i: number) => <li key={i} className="border-t border-line py-2">{m}</li>)}</ul></details>}
        {data.noStickers.length > 0 && <details className="rounded-xl border border-line bg-white px-4 py-3"><summary className="cursor-pointer font-bold">{data.noStickers.length} JOs have no stickers in this Excel</summary><ul className="mt-2">{data.noStickers.map((o: Row) => <li key={o.job} className="border-t border-line py-1.5"><b>{o.job}</b> {o.description}</li>)}</ul></details>}
        <p className="text-[13px] text-muted">Only pieces that have a sticker in the Excel are checked. Other parts of the product are not on this list.</p>
      </>}
    </section>);
}
